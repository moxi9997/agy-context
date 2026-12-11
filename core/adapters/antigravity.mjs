/**
 * AGY Context — Antigravity Read-Only SQLite Telemetry Adapter.
 * Primary production data source adapter. Strictly read-only.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function createAntigravityAdapter({ baseDir = path.join(os.homedir(), '.gemini', 'antigravity') } = {}) {
  const convDir = path.join(baseDir, 'conversations');
  const summariesDb = path.join(baseDir, 'conversation_summaries.db');

  return {
    id: 'antigravity',
    name: 'Antigravity (SQLite Read-Only)',
    kind: 'sqlite-ro',
    primary: true,
    detect() {
      const hasSummaries = fs.existsSync(summariesDb);
      let sessionCount = 0;
      if (fs.existsSync(convDir)) {
        try {
          sessionCount = fs.readdirSync(convDir).filter((f) => f.endsWith('.db')).length;
        } catch {}
      }
      return {
        available: hasSummaries || sessionCount > 0,
        rootPath: baseDir,
        sessionCount,
        note: hasSummaries ? 'SQLite WAL read-only telemetry active' : 'No Antigravity database detected',
      };
    },
  };
}
