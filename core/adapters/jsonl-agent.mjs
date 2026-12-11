/**
 * AGY Context — Read-Only JSONL Coding Agent Discovery Adapter.
 * Extensibility foundation for local JSONL-based agents (Claude Code, Codex, Gemini CLI).
 * Strictly read-only directory & file metadata scanning — never modifies or locks files.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function countJsonlFiles(dir, maxDepth = 3, cap = 200) {
  let count = 0;
  function walk(cur, depth) {
    if (count >= cap || depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (count >= cap) return;
      if (ent.isFile() && ent.name.endsWith('.jsonl')) {
        count++;
      } else if (ent.isDirectory() && !ent.name.startsWith('.')) {
        walk(path.join(cur, ent.name), depth + 1);
      }
    }
  }
  if (fs.existsSync(dir)) walk(dir, 0);
  return count;
}

export function createJsonlAgentAdapter({ id, name, rootDir }) {
  return {
    id,
    name,
    kind: 'jsonl-ro',
    primary: false,
    detect() {
      const exists = fs.existsSync(rootDir);
      const sessionCount = exists ? countJsonlFiles(rootDir) : 0;
      return {
        available: sessionCount > 0,
        rootPath: rootDir,
        sessionCount,
        note: sessionCount > 0 ? `Detected ${sessionCount} local JSONL session file(s)` : 'Not detected on this machine',
      };
    },
  };
}

export function createDefaultExternalAdapters(homeDir = os.homedir()) {
  return [
    createJsonlAgentAdapter({
      id: 'claude-code',
      name: 'Claude Code (JSONL)',
      rootDir: path.join(homeDir, '.claude', 'projects'),
    }),
    createJsonlAgentAdapter({
      id: 'codex',
      name: 'OpenAI Codex CLI (JSONL)',
      rootDir: path.join(homeDir, '.codex', 'sessions'),
    }),
  ];
}
