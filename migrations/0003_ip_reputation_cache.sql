CREATE TABLE IF NOT EXISTS ip_reputation_cache (
  ip_hash TEXT PRIMARY KEY,
  verdict TEXT NOT NULL CHECK (verdict IN ('allow', 'block')),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_ip_reputation_cache_expires
  ON ip_reputation_cache(expires_at);
