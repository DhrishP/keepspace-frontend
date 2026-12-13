import DOMPurify, { type Config } from 'dompurify';
import { marked } from 'marked';

type MarkdownRenderOptions = Pick<Config, 'ALLOWED_TAGS' | 'ALLOWED_ATTR' | 'ALLOW_ARIA_ATTR' | 'ALLOW_DATA_ATTR'>;

export function renderMarkdown(markdown: string, options?: MarkdownRenderOptions) {
  return sanitizeMarkdownHtml(marked.parse(markdown, { gfm: true, breaks: true, async: false }), options);
}

export function sanitizeMarkdownHtml(html: string, options?: MarkdownRenderOptions) {
  return DOMPurify.sanitize(html, {
    ...(options?.ALLOWED_TAGS ? {} : { USE_PROFILES: { html: true } }),
    ...options,
    FORBID_TAGS: ['style'],
    FORBID_ATTR: ['style'],
  });
}
