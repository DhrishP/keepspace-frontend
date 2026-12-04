import DOMPurify from 'dompurify';
import { marked } from 'marked';

export function renderMarkdown(markdown: string) {
  return DOMPurify.sanitize(marked.parse(markdown, { gfm: true, breaks: true, async: false }), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style'],
    FORBID_ATTR: ['style'],
  });
}
