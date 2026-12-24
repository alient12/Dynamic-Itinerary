CREATE TABLE IF NOT EXISTS trip_rooms (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One revisioned catalog allows selecting the default and editing trips atomically.
CREATE TABLE IF NOT EXISTS trip_catalog (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  catalog TEXT NOT NULL
);
