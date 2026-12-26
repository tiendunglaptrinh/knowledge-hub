/**
 * Markdown -> sanitised HTML.
 *
 * Parsing and sanitising stay welded together — there is deliberately no
 * exported "parse without sanitising". See docs/07-security.md.
 */

import DOMPurify, { type Config as PurifyConfig } from 'dompurify'
import { marked } from 'marked'

/**
 * Sanitiser profile.
 *
 * The source is the user's own typing — or something they pasted, which is why
 * anything that can execute or phone out is dropped.
 */
const PURIFY_CONFIG: PurifyConfig = {
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'link', 'meta'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  ALLOW_DATA_ATTR: false,
}

/** Markdown source -> HTML safe to hand to `dangerouslySetInnerHTML`. */
export function renderMarkdown(source: string): string {
  // `breaks`: a line break typed in a note is meant as one.
  const raw = marked.parse(source, { async: false, gfm: true, breaks: true })
  return DOMPurify.sanitize(raw, PURIFY_CONFIG)
}
