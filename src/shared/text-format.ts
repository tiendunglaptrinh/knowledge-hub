/** The file extension each note format is mirrored with. */

import type { TextFormat } from './types'

const EXTENSION: Record<TextFormat, string> = { markdown: 'md', text: 'txt' }

export function extensionForFormat(format: TextFormat): string {
  return EXTENSION[format]
}
