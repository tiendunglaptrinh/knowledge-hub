/**
 * The one path check.
 *
 * Every file the application touches in the vault is resolved through this
 * function. It lives on its own because it is the single
 * security-critical line in the storage layer, and a second copy of it is a
 * second place to get it wrong.
 *
 * See docs/07-security.md#path-traversal.
 */

import fs from 'node:fs/promises'
import path from 'node:path'

import { AppError, ErrorCode } from '../../shared/errors'

/**
 * Vault-relative path -> absolute path, refusing anything that would land
 * outside the vault root.
 *
 * `relPath` reaches us from the database, which is a file anyone can edit — so
 * `../../../etc/passwd` has to be impossible, not merely unlikely.
 */
export function resolveInVault(rootDir: string, relPath: string): string {
  const absolute = path.resolve(rootDir, relPath)
  const prefix = rootDir + path.sep

  if (absolute !== rootDir && !absolute.startsWith(prefix)) {
    throw new AppError(ErrorCode.VAULT_PATH_ESCAPE, `path escapes the vault: ${relPath}`, {
      relPath,
    })
  }
  return absolute
}

/**
 * `<prefix>/YYYY/MM`, always with forward slashes so the value is identical on
 * Windows and Linux.
 *
 * The month comes from the entity's own `createdAt`, never from the clock, so
 * a thing created in August stays in `2026/08` however often it is edited.
 */
export function monthDir(prefix: string, createdAt: string): string {
  const date = new Date(createdAt)
  const stamp = Number.isNaN(date.getTime()) ? new Date() : date
  const year = String(stamp.getUTCFullYear())
  const month = String(stamp.getUTCMonth() + 1).padStart(2, '0')
  return `${prefix}/${year}/${month}`
}

/**
 * Creates the vault directory and proves it can be written to, so an unusable
 * location is reported at startup rather than at the first save.
 */
export async function probeVault(rootDir: string): Promise<void> {
  const root = path.resolve(rootDir)
  try {
    await fs.mkdir(root, { recursive: true })
    const probe = path.join(root, '.write-probe')
    await fs.writeFile(probe, '')
    await fs.rm(probe, { force: true })
  } catch (cause) {
    throw new AppError(ErrorCode.VAULT_UNWRITABLE, `vault directory is not writable: ${root}`, {
      dataDir: root,
      cause: String(cause),
    })
  }
}
