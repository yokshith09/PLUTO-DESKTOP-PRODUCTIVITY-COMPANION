-- Installs the Windows uninstaller said goodbye for. The row goes again when that install comes back.
CREATE TABLE IF NOT EXISTS removed (
  id_hash TEXT PRIMARY KEY,
  day     TEXT NOT NULL      -- YYYY-MM-DD (UTC)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS removed_day ON removed (day);
