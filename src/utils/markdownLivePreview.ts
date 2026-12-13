import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import { searchPanelOpen, setSearchQuery } from '@codemirror/search';
import { marked, type Token } from 'marked';
import { sanitizeMarkdownHtml } from './markdown';

export type EditorMode = 'live' | 'source';
export const setMarkdownMode = StateEffect.define<EditorMode>();
const setEditorFocus = StateEffect.define<boolean>();

class MarkdownBlock extends WidgetType {
  private html?: string;

  constructor(private from: number, private token: Token) {
    super();
  }

  private getHtml() {
    return this.html ??= marked.parser([this.token], { gfm: true, breaks: true });
  }

  eq(other: MarkdownBlock) {
    return this.from === other.from && (this.token === other.token ||
      (this.token.raw === other.token.raw && this.getHtml() === other.getHtml()));
  }

  toDOM(view: EditorView) {
    const block = document.createElement('div');
    block.className = 'markdown-rendered-view markdown-editor-block';
    block.innerHTML = sanitizeMarkdownHtml(this.getHtml());

    for (const link of block.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (!link.getAttribute('href')?.startsWith('#')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    }

    const clickedLink = (event: MouseEvent) => event.target instanceof Element && event.target.closest('a[href]');
    block.addEventListener('mousedown', event => {
      if (event.button === 0 && !clickedLink(event)) event.preventDefault();
    });
    block.addEventListener('click', event => {
      if (clickedLink(event)) return;
      view.dispatch({ selection: { anchor: this.from }, userEvent: 'select.pointer' });
      view.focus();
    });
    return block;
  }
}

function renderBlocks(source: string) {
  let from = 0;
  const ranges = marked.lexer(source, { gfm: true, breaks: true }).flatMap(token => {
    // A block replacement ends before its line break, leaving blank lines available for typing.
    const start = from;
    from += token.raw.length;
    const end = start + token.raw.replace(/\n+$/, '').length;
    if (!source.startsWith(token.raw, start) || start >= end || token.type === 'space') return [];
    if (token.type === 'def') return [];
    return [Decoration.replace({ block: true, widget: new MarkdownBlock(start, token) }).range(start, end)];
  });
  return Decoration.set(ranges);
}

interface PreviewState {
  mode: EditorMode;
  focused: boolean;
  blocks: DecorationSet;
  selectedMatch: boolean;
  rendered: DecorationSet;
}

const markdownPreview = StateField.define<PreviewState>({
  create(state) {
    const blocks = renderBlocks(state.doc.toString());
    return { mode: 'live', focused: false, blocks, selectedMatch: false, rendered: blocks };
  },
  update(value, tr) {
    let { mode, focused } = value;
    for (const effect of tr.effects) {
      if (effect.is(setMarkdownMode)) mode = effect.value;
      if (effect.is(setEditorFocus)) focused = effect.value;
    }

    const panelOpen = searchPanelOpen(tr.state);
    const queryChanged = tr.effects.some(effect => effect.is(setSearchQuery));
    const selectedMatch = panelOpen && (tr.selection ? tr.isUserEvent('select.search') : value.selectedMatch && !queryChanged);
    if (!tr.docChanged && !tr.selection && mode === value.mode && focused === value.focused &&
        panelOpen === searchPanelOpen(tr.startState) && selectedMatch === value.selectedMatch) return value;

    const blocks = tr.docChanged ? renderBlocks(tr.newDoc.toString()) : value.blocks;
    const selection = tr.newSelection.main;
    let rendered = mode === 'source' ? Decoration.none : blocks;
    if (mode === 'live' && (focused || selectedMatch)) {
      rendered = blocks.update({
        filterFrom: selection.from,
        filterTo: selection.to,
        filter: (from, to) => to < selection.from || from > selection.to,
      });
    }
    return { mode, focused, blocks, selectedMatch, rendered };
  },
  provide: field => EditorView.decorations.from(field, value => value.rendered),
});

export const markdownLivePreview = [
  markdownPreview,
  EditorView.focusChangeEffect.of((_state, focused) => setEditorFocus.of(focused)),
];
