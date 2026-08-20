import { queryOne, execute } from '../../db.mjs'

async function hasColumn(table, column) {
  const row = await queryOne(
    `SELECT COUNT(*) AS c FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column],
  )
  return Number(row?.c) > 0
}

export async function ensureGamesSchema() {
  if (!(await hasColumn('games', 'api_code'))) {
    await execute("ALTER TABLE games ADD COLUMN api_code VARCHAR(32) DEFAULT '' AFTER provider")
  }
  if (!(await hasColumn('games', 'game_code'))) {
    await execute("ALTER TABLE games ADD COLUMN game_code VARCHAR(64) DEFAULT '' AFTER api_code")
  }
  if (!(await hasColumn('games', 'game_type'))) {
    await execute("ALTER TABLE games ADD COLUMN game_type VARCHAR(8) DEFAULT '3' AFTER game_code")
  }
  if (!(await hasColumn('games', 'image_remote'))) {
    await execute('ALTER TABLE games ADD COLUMN image_remote TEXT NULL AFTER image')
  }
}
