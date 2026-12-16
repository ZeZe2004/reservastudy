const { DatabaseSync } = require('node:sqlite');
const { mkdirSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const file = resolve(process.env.RESERVASTUDY_DB || 'data/reservastudy.sqlite');
mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(file);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL,
 hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('admin','student')));
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS expired_sessions ON sessions(expires);
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
 roomId TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('booked','cancelled')));
CREATE INDEX IF NOT EXISTS room_date ON bookings(roomId,date);
`);
module.exports = db;
