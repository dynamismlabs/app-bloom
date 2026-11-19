/**
 * Bloom's migrations, after the core's. Applied SQL is immutable and
 * checksum-checked: append a new one (app-0002 next), one statement per
 * `-- statement-breakpoint`. The tables are the November draft's, so a draft
 * database has the same shape.
 */
export const BLOOM_MIGRATIONS = [
  {
    id: "app-0001",
    sql: `CREATE TABLE children (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, birth_date TEXT NOT NULL, due_date TEXT NOT NULL, food_goal INTEGER NOT NULL, food_goal_date TEXT NOT NULL, notes TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
-- statement-breakpoint
CREATE INDEX children_owner_idx ON children(user_id, created_at);
-- statement-breakpoint
CREATE TABLE baby_names (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, gender TEXT NOT NULL, status TEXT NOT NULL, origin TEXT NOT NULL, meaning TEXT NOT NULL, notes TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
-- statement-breakpoint
CREATE INDEX names_owner_idx ON baby_names(user_id, created_at);
-- statement-breakpoint
CREATE TABLE entries (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), child_id TEXT NOT NULL REFERENCES children(id), kind TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, notes TEXT NOT NULL, food_key TEXT NOT NULL, category TEXT NOT NULL, reaction TEXT NOT NULL, amount TEXT NOT NULL, log_type TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
-- statement-breakpoint
CREATE INDEX entries_owner_child_date_idx ON entries(user_id, child_id, kind, date DESC);`,
  },
];
