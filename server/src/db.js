import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, 'geosentinel.db'));

db.exec(`
PRAGMA busy_timeout = 5000; -- proses lain (skrip, cadangan, server lama yang belum berhenti) sedang menulis: tunggu, jangan gagal
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  push_subscription TEXT,
  ntfy_topic TEXT
);
CREATE TABLE IF NOT EXISTS points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_points_user ON points(user_id);
CREATE TABLE IF NOT EXISTS seen_events (
  key TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  point_id INTEGER,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source_time TEXT,
  url TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id, created_at);
CREATE TABLE IF NOT EXISTS api_usage (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
-- Arsip kejadian (gempa, gerakan tanah, letusan) untuk analisis riwayat & geofence
CREATE TABLE IF NOT EXISTS events (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  code TEXT,
  name TEXT,
  lat REAL,
  lng REAL,
  time TEXT,
  magnitude REAL,
  depth_km REAL,
  tsunami INTEGER,
  region TEXT,
  title TEXT,
  url TEXT,
  PRIMARY KEY (kind, id)
);
CREATE INDEX IF NOT EXISTS idx_events_time ON events(kind, time);
-- Rincian tiap letusan dari laporan VEN yang pernah diambil aplikasi (ukuran letusan untuk analisis pola)
CREATE TABLE IF NOT EXISTS eruption_details (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  time TEXT NOT NULL,
  ash_m REAL,
  amp_mm REAL,
  dur_s REAL
);
CREATE INDEX IF NOT EXISTS idx_eruption_details ON eruption_details(code, time);
-- Laporan VAR per gunung (jumlah gempa vulkanik per jenis)
CREATE TABLE IF NOT EXISTS var_reports (
  code TEXT NOT NULL,
  notice TEXT NOT NULL,
  date TEXT NOT NULL,
  daily INTEGER NOT NULL,
  counts TEXT NOT NULL,
  PRIMARY KEY (code, notice)
);
`);

// Migrasi: kolom kecamatan di arsip kejadian; isi ulang arsip gerakan tanah sekali (dari cache halaman)
try {
  db.exec('ALTER TABLE events ADD COLUMN district TEXT');
  db.prepare("DELETE FROM kv WHERE key = 'backfill:ground'").run();
} catch {
  /* kolom sudah ada */
}

// Kebersihan data: koordinat kosong/(0,0)/di luar wilayah dianggap tanpa lokasi (lihat eventCoord di geo.js)
db.prepare('UPDATE events SET lat = NULL, lng = NULL WHERE lat IS NOT NULL AND ((lat = 0 AND lng = 0) OR lat NOT BETWEEN -15 AND 10 OR lng NOT BETWEEN 90 AND 145)').run();

// Migrasi: tingkat keparahan, alasan, tautan, dan status kirim per kanal pada riwayat peringatan;
// tabel penahan notifikasi berulang (anti-banjir).
for (const sql of [
  'ALTER TABLE alerts ADD COLUMN severity INTEGER',
  'ALTER TABLE alerts ADD COLUMN reasons TEXT',
  'ALTER TABLE alerts ADD COLUMN link TEXT',
  'ALTER TABLE alerts ADD COLUMN delivered TEXT',
]) {
  try {
    db.exec(sql);
  } catch {
    /* kolom sudah ada */
  }
}
db.exec(`CREATE TABLE IF NOT EXISTS alert_throttle (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  last_sent INTEGER,
  last_severity INTEGER,
  last_meta TEXT,
  pending INTEGER NOT NULL DEFAULT 0,
  pending_max_sev INTEGER,
  pending_items TEXT
)`);

// Migrasi: kanal peringatan ntfy
try {
  db.exec('ALTER TABLE users ADD COLUMN ntfy_topic TEXT');
} catch {
  /* kolom sudah ada */
}

// Migrasi ringan: geofence per titik pantauan
for (const sql of [
  "ALTER TABLE points ADD COLUMN radius_km REAL NOT NULL DEFAULT 25",
  "ALTER TABLE points ADD COLUMN kinds TEXT NOT NULL DEFAULT 'volcano,earthquake,tsunami,ground'",
]) {
  try {
    db.exec(sql);
  } catch {
    /* kolom sudah ada */
  }
}

export function kvGet(key) {
  const row = db.prepare('SELECT value, fetched_at FROM kv WHERE key = ?').get(key);
  if (!row) return null;
  return { value: JSON.parse(row.value), fetchedAt: row.fetched_at };
}

export function kvSet(key, value, fetchedAt = Date.now()) {
  db.prepare(
    'INSERT INTO kv (key, value, fetched_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at'
  ).run(key, JSON.stringify(value), fetchedAt);
}
