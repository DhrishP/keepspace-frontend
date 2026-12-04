import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../config';

export type DocumentEdits = { content?: string; description?: string };
export type FlushDocumentEdits = () => Promise<boolean>;

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

export function useDocumentAutosave(
  id: string,
  onSaved?: (id: string, edits: DocumentEdits) => void,
) {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const pending = useRef<DocumentEdits | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const hasRetried = useRef(false);

  const flush: FlushDocumentEdits = useCallback(function flush() {
    clearTimeout(timer.current);
    if (inFlight.current) return inFlight.current;
    if (!pending.current) return Promise.resolve(true);

    const save = async () => {
      setStatus('saving');
      while (pending.current) {
        const edits = pending.current;
        pending.current = null;
        try {
          const response = await fetch(`${API_BASE_URL}/api/documents/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(edits),
          });
          if (!response.ok) throw new Error(`Save failed (${response.status})`);
        } catch (error) {
          console.error('Could not autosave document:', error);
          pending.current = Object.assign({}, edits, pending.current);
          setStatus('error');
          if (!hasRetried.current && navigator.onLine) {
            hasRetried.current = true;
            timer.current = setTimeout(flush, 3000);
          }
          return false;
        }
        onSaved?.(id, edits);
      }
      setStatus('saved');
      return true;
    };

    inFlight.current = save().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [id, onSaved]);

  const queue = (edits: DocumentEdits) => {
    pending.current = { ...pending.current, ...edits };
    hasRetried.current = false;
    if (inFlight.current) return;
    setStatus('unsaved');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1000);
  };

  useEffect(() => {
    const handleOnline = () => {
      hasRetried.current = false;
      void flush();
    };
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('beforeunload', warnBeforeUnload);
    };
  }, [flush]);

  return { status, queue, flush };
}
