import { closeSearchPanel, findNext, findPrevious, getSearchQuery, SearchQuery, setSearchQuery } from '@codemirror/search';
import type { EditorView, Panel } from '@codemirror/view';

export function fileFindPanel(view: EditorView): Panel {
  const dom = document.createElement('form');
  dom.className = 'file-find-bar';
  dom.setAttribute('role', 'search');
  dom.setAttribute('aria-label', 'Find in file');

  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'search';
  input.placeholder = 'Find in file';
  input.setAttribute('aria-label', 'Find in file');
  input.setAttribute('main-field', 'true');
  input.value = getSearchQuery(view.state).search;

  const status = document.createElement('span');
  status.className = 'file-find-status';
  status.setAttribute('role', 'status');

  function button(text: string, label: string, action: () => void) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'preview-toolbar-btn';
    el.textContent = text;
    el.setAttribute('aria-label', label);
    el.title = label;
    el.addEventListener('click', action);
    return el;
  }

  const previous = button('↑', 'Previous match', () => findPrevious(view));
  const next = button('↓', 'Next match', () => findNext(view));
  const close = button('×', 'Close find', () => closeSearchPanel(view));

  function showMatchCount() {
    const query = getSearchQuery(view.state);
    let count = 0;
    if (query.valid) {
      const cursor = query.getCursor(view.state);
      while (!cursor.next().done) count += 1;
    }
    status.textContent = query.search ? (count ? `${count} ${count === 1 ? 'match' : 'matches'}` : 'No matches') : '';
    previous.disabled = next.disabled = count === 0;
  }

  input.addEventListener('input', () => {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: input.value, literal: true })) });
  });
  dom.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.target !== input) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey) findPrevious(view);
    else findNext(view);
  });
  dom.addEventListener('submit', event => event.preventDefault());
  dom.append(input, status, previous, next, close);
  showMatchCount();

  return {
    dom,
    top: true,
    mount() {
      input.focus();
      input.select();
    },
    update(update) {
      const query = getSearchQuery(update.state);
      if (input.value !== query.search) input.value = query.search;
      if (update.docChanged || !query.eq(getSearchQuery(update.startState))) showMatchCount();
    },
  };
}
