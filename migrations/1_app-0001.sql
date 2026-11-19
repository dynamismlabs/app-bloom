CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL);
CREATE TABLE children (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, birth_date TEXT NOT NULL, due_date TEXT NOT NULL, food_goal INTEGER NOT NULL, food_goal_date TEXT NOT NULL, notes TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);


CREATE INDEX children_owner_idx ON children(user_id, created_at);


CREATE TABLE baby_names (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, gender TEXT NOT NULL, status TEXT NOT NULL, origin TEXT NOT NULL, meaning TEXT NOT NULL, notes TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);


CREATE INDEX names_owner_idx ON baby_names(user_id, created_at);


CREATE TABLE entries (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), child_id TEXT NOT NULL REFERENCES children(id), kind TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, notes TEXT NOT NULL, food_key TEXT NOT NULL, category TEXT NOT NULL, reaction TEXT NOT NULL, amount TEXT NOT NULL, log_type TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);


CREATE INDEX entries_owner_child_date_idx ON entries(user_id, child_id, kind, date DESC);
INSERT INTO _migrations (id,checksum,applied_at) VALUES ('app-0001','2bc4e9d759d2a7a9392ffd0e78e969b0ccf74d2af36d4554f0dc5ca04d702975',CURRENT_TIMESTAMP);
