const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'database.sqlite'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT UNIQUE NOT NULL,
    email      TEXT UNIQUE NOT NULL,
    password   TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS videos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT DEFAULT '',
    filename    TEXT NOT NULL,
    thumb       TEXT DEFAULT NULL,
    size        INTEGER NOT NULL,
    duration    REAL DEFAULT 0,
    views       INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now'))
  );
`);

const cols = db.prepare("PRAGMA table_info(videos)").all().map(c => c.name);
if (!cols.includes('duration')) db.exec("ALTER TABLE videos ADD COLUMN duration REAL DEFAULT 0");
if (!cols.includes('views'))    db.exec("ALTER TABLE videos ADD COLUMN views INTEGER DEFAULT 0");

module.exports = db;
