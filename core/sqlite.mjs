/**
 * AGY Context — Strict Read-Only SQLite Connection, Retry & Snapshot Cache Helpers.
 * Enforces `{ readOnly: true }` + `PRAGMA query_only = ON` on every single handle.
 */

import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const SLEEP_SAB = new Int32Array(new SharedArrayBuffer(4));

export function lruSet(map, key, val, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > max) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

export function getFileStatSig(filePath) {
  if (!filePath) return 'none';
  try {
    const st = fs.statSync(filePath);
    return `${st.size}:${Math.round(st.mtimeMs)}`;
  } catch {
    return 'missing';
  }
}

export function getDbStatSig(dbPath) {
  const base = getFileStatSig(dbPath);
  const wal = getFileStatSig(dbPath + '-wal');
  return `${base}|wal:${wal}`;
}

export function sleepSync(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(SLEEP_SAB, 0, 0, ms);
  } catch {}
}

export function isTransientLockErr(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  return /EBUSY|EPERM|EAGAIN|SQLITE_BUSY|SQLITE_LOCKED/i.test(code) || /busy|locked|EBUSY|EPERM/i.test(msg);
}

export function readTextRetry(filePath, attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      if (i < attempts - 1 && isTransientLockErr(err)) {
        sleepSync(35 * (i + 1));
        continue;
      }
      throw err;
    }
  }
  return '';
}

export function openRo(dbPath) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let db = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true, timeout: 2500 });
      db.exec('PRAGMA query_only = ON;');
      db.exec('PRAGMA busy_timeout = 2500;');
      return db;
    } catch (err) {
      if (db) {
        try { db.close(); } catch {}
      }
      lastErr = err;
      if (attempt < 2 && isTransientLockErr(err)) {
        sleepSync(45 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export function withRoDb(dbPath, fn) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let db = null;
    try {
      db = openRo(dbPath);
      return fn(db);
    } catch (err) {
      lastErr = err;
      if (attempt < 2 && isTransientLockErr(err)) {
        sleepSync(50 * (attempt + 1));
        continue;
      }
      throw err;
    } finally {
      if (db) {
        try { db.close(); } catch {}
      }
    }
  }
  throw lastErr;
}
