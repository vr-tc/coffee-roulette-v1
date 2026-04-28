'use strict';

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'coffee.sqlite');

let _db = null;

function getDb() {
  if (_db) return _db;
  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');
  return _db;
}

function setup() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      email       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      active      INTEGER NOT NULL DEFAULT 1,
      joined_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pairing_sessions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      ran_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      triggered_by TEXT   NOT NULL DEFAULT 'cron'
    );

    CREATE TABLE IF NOT EXISTS pairs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id  INTEGER NOT NULL REFERENCES pairing_sessions(id),
      user1_id    INTEGER NOT NULL REFERENCES users(id),
      user2_id    INTEGER NOT NULL REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS email_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      type        TEXT    NOT NULL,
      to_email    TEXT    NOT NULL,
      to_name     TEXT    NOT NULL,
      subject     TEXT    NOT NULL,
      body        TEXT    NOT NULL,
      status      TEXT    NOT NULL DEFAULT 'sent',
      error       TEXT,
      sent_at     TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_email  ON users(email);
    CREATE INDEX IF NOT EXISTS idx_pairs_sess   ON pairs(session_id);
    CREATE INDEX IF NOT EXISTS idx_pairs_u1     ON pairs(user1_id);
    CREATE INDEX IF NOT EXISTS idx_pairs_u2     ON pairs(user2_id);
  `);

  console.log('✅ Database ready at', DB_PATH);
  return db;
}

module.exports = { getDb, setup };
