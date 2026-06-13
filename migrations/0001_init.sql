CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  value TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'consumed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_keys_status_id
  ON keys(status, id);

CREATE TABLE IF NOT EXISTS tokens (
  token TEXT PRIMARY KEY,
  key_id INTEGER,
  key_value TEXT,
  ip TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  claimed_at INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'expired')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (key_id) REFERENCES keys(id)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_tokens_ip_status_expires
  ON tokens(ip, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_tokens_status_expires
  ON tokens(status, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tokens_key_id_unique
  ON tokens(key_id)
  WHERE key_id IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS trg_tokens_claim_key
AFTER UPDATE OF key_id ON tokens
WHEN NEW.key_id IS NOT NULL AND OLD.key_id IS NULL
BEGIN
  UPDATE keys
  SET status = 'consumed', updated_at = NEW.updated_at
  WHERE id = NEW.key_id AND status = 'available';
END;

CREATE TABLE IF NOT EXISTS admin_sessions (
  session_id TEXT PRIMARY KEY,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires
  ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS debug_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  request_url TEXT NOT NULL,
  response_text TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_debug_logs_created_at
  ON debug_logs(created_at);

CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_assets_kind_created
  ON assets(kind, created_at);

