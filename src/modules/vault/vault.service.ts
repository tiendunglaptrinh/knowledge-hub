import type { VaultInfo } from '../../shared/types'
import { currentVersion, type Db } from '../../storage/database'

/** Read-only facts about the vault, so Settings can say where the data is. */
export class VaultService {
  constructor(
    private readonly db: Db,
    readonly rootDir: string,
  ) {}

  info(): VaultInfo {
    // The table belongs to versions before 0.3; migrations still create it.
    const legacy = this.db.prepare('SELECT COUNT(*) AS n FROM assets').get() as { n: number }

    return {
      dataDir: this.rootDir,
      schemaVersion: currentVersion(this.db),
      legacyFileCount: legacy.n,
    }
  }
}
