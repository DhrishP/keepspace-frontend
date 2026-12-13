import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { EditorState, Transaction } from '@codemirror/state';
import { EditorView, drawSelection, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { closeSearchPanel, openSearchPanel, search, searchKeymap, searchPanelOpen } from '@codemirror/search';
import { Bold, Check, CheckSquare, Code, Copy, Eye, Heading, Italic, List, Pencil, Quote, Search } from 'lucide-react';
import { fileFindPanel } from '../utils/editorFind';
import { markdownLivePreview, setMarkdownMode, type EditorMode } from '../utils/markdownLivePreview';
import { renderMarkdown } from '../utils/markdown';

type MarkdownMode = EditorMode | 'preview';

interface TextFileEditorProps {
  initialContent: string;
  filename: string;
  markdown: boolean;
  onChange: (content: string) => void;
  onBlur: () => void;
  downloadButton: ReactNode;
}

const modes = [
  { id: 'live', label: 'Live', icon: Pencil },
  { id: 'source', label: 'Source', icon: Code },
  { id: 'preview', label: 'Preview', icon: Eye },
] as const;

const formatting = [
  { label: 'Bold', icon: Bold, prefix: '**', suffix: '**' },
  { label: 'Italic', icon: Italic, prefix: '*', suffix: '*' },
  { label: 'Heading', icon: Heading, prefix: '### ' },
  { label: 'Bullet list', icon: List, prefix: '- ' },
  { label: 'Task checkbox', icon: CheckSquare, prefix: '- [ ] ' },
  { label: 'Code block', icon: Code, prefix: '```\n', suffix: '\n```' },
  { label: 'Blockquote', icon: Quote, prefix: '> ' },
];

export default function TextFileEditor({ initialContent, filename, markdown, onChange, onBlur, downloadButton }: TextFileEditorProps) {
  const parent = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>();
  const findAfterModeChange = useRef(false);
  const callbacks = useRef({ onChange, onBlur });
  callbacks.current = { onChange, onBlur };
  const [mode, setMode] = useState<MarkdownMode>(markdown ? 'live' : 'source');
  const [previewHtml, setPreviewHtml] = useState('');
  const [copied, setCopied] = useState(false);
  const [lineSeparator] = useState(() => initialContent.match(/\r\n|\r|\n/)?.[0] ?? '\n');
  const copyTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!parent.current) return;
    const view = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: initialContent,
        extensions: [
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': markdown ? 'Markdown editor' : 'Text file editor',
            spellcheck: 'false',
            autocapitalize: 'off',
          }),
          placeholder(markdown ? 'Start writing Markdown…' : 'Start writing…'),
          history(),
          drawSelection(),
          search({ top: true, literal: true, createPanel: fileFindPanel }),
          keymap.of([...searchKeymap, ...defaultKeymap, ...historyKeymap]),
          markdown ? markdownLivePreview : [],
          EditorView.updateListener.of(update => {
            if (update.docChanged) {
              const doc = update.state.doc;
              callbacks.current.onChange(doc.sliceString(0, doc.length, lineSeparator));
            }
            if (update.focusChanged && !update.view.hasFocus) callbacks.current.onBlur();
          }),
        ],
      }),
    });
    editor.current = view;
    return () => {
      clearTimeout(copyTimer.current);
      view.destroy();
      editor.current = undefined;
    };
  }, [initialContent, markdown, lineSeparator]);

  useLayoutEffect(() => {
    const view = editor.current;
    if (!view || mode === 'preview') return;
    if (markdown) view.dispatch({ effects: setMarkdownMode.of(mode) });
    view.requestMeasure();
    if (findAfterModeChange.current) {
      findAfterModeChange.current = false;
      openSearchPanel(view);
    }
  }, [mode, markdown]);

  const changeMode = (nextMode: MarkdownMode) => {
    const view = editor.current;
    if (!view || !markdown || nextMode === mode) return;
    if (nextMode === 'preview') {
      if (searchPanelOpen(view.state)) closeSearchPanel(view);
      setPreviewHtml(renderMarkdown(view.state.doc.toString().replace(/^\uFEFF/, '')));
      callbacks.current.onBlur();
    }
    setMode(nextMode);
  };

  const openFind = () => {
    if (mode === 'preview') {
      findAfterModeChange.current = true;
      setMode('live');
    } else if (editor.current) {
      openSearchPanel(editor.current);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const view = editor.current;
      if (!view) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        event.stopPropagation();
        openFind();
      } else if (event.key === 'Escape' && searchPanelOpen(view.state)) {
        event.preventDefault();
        event.stopPropagation();
        closeSearchPanel(view);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [mode]);

  const insertMarkdown = (prefix: string, suffix = '') => {
    const view = editor.current;
    if (!view || mode === 'preview') return;
    const { from, to } = view.state.selection.main;
    const insert = prefix + view.state.sliceDoc(from, to) + suffix;
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + prefix.length, head: to + prefix.length },
      scrollIntoView: true,
      annotations: Transaction.userEvent.of('input'),
    });
    view.focus();
  };

  const copyContent = async () => {
    const doc = editor.current?.state.doc;
    const content = doc?.sliceString(0, doc.length, lineSeparator);
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.warn('Could not copy file content:', error);
    }
  };

  return (
    <div className={`preview-text-container file-editor-mode-${mode}`}>
      <div className="preview-toolbar preview-editor-toolbar">
        {markdown ? (
          <div className="preview-view-toggle" role="group" aria-label="Markdown view">
            {modes.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`preview-toggle-btn ${mode === id ? 'active' : ''}`}
                aria-pressed={mode === id}
                onClick={() => changeMode(id)}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>
        ) : (
          <span className="docx-badge">{filename.split('.').pop()?.toUpperCase() || 'TEXT'} (Editable)</span>
        )}

        <div className="file-editor-actions">
          <button type="button" className="preview-toolbar-btn" onClick={openFind} title="Find in file">
            <Search size={14} />
            <span>Find</span>
          </button>
          <button type="button" className="preview-toolbar-btn" onClick={copyContent} title="Copy file content">
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {downloadButton}
        </div>
      </div>

      {markdown && mode !== 'preview' && (
        <div className="editor-quick-toolbar" role="group" aria-label="Markdown formatting">
          {formatting.map(({ label, icon: Icon, prefix, suffix }) => (
            <button key={label} type="button" className="toolbar-icon-btn" aria-label={label} title={label}
              onMouseDown={event => event.preventDefault()}
              onClick={() => insertMarkdown(prefix, suffix)}
            >
              <Icon size={13} />
            </button>
          ))}
        </div>
      )}

      <div className="editor-content-area" hidden={mode === 'preview'} ref={parent} />
      {mode === 'preview' && (
        <div className="markdown-rendered-view markdown-file-preview" aria-label="Rendered Markdown"
          dangerouslySetInnerHTML={{ __html: previewHtml }}
        />
      )}
    </div>
  );
}
