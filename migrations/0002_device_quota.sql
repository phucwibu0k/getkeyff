ALTER TABLE tokens ADD COLUMN device_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_tokens_device_status
  ON tokens(device_hash, status);
