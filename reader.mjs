/**
 * AGY Context - 100% Pure Node.js Read-Only SQLite + Transcript Analytics Engine.
 * Cross-platform (Windows / macOS / Linux). Zero Python dependency. Zero npm dependencies.
 * Uses Node.js built-in `node:sqlite` (bundled with Antigravity Electron Node v24+).
 * NEVER writes to any Antigravity database, config, or auth state.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const HOME = os.homedir();
const HOME_NORM = HOME.replace(/\\/g, '/');
const ANTIGRAVITY_DIR = path.join(HOME, '.gemini', 'antigravity');
export const SUMMARIES_DB = path.join(ANTIGRAVITY_DIR, 'conversation_summaries.db');
export const CONVERSATIONS_DIR = path.join(ANTIGRAVITY_DIR, 'conversations');

const BRAIN_DIRS = [
  path.join(HOME, '.gemini', 'antigravity', 'brain'),
  path.join(HOME, '.gemini', 'antigravity-ide', 'brain'),
  path.join(HOME, '.gemini', 'antigravity-cli', 'brain'),
];

const PRICE_INPUT_PER_M = 1.25;
const PRICE_CACHE_PER_M = 0.125;
const PRICE_OUTPUT_PER_M = 10.0;

function getModelPricing(modelName = '') {
  const m = String(modelName || '').toLowerCase();
  if (m.includes('flash-lite') || m.includes('flash_lite')) return [0.1, 0.01, 0.4];
  if (m.includes('flash')) return [0.3, 0.03, 2.5];
  if (m.includes('opus')) return [15.0, 1.5, 75.0];
  if (m.includes('sonnet') || m.includes('claude')) return [3.0, 0.3, 15.0];
  if (m.includes('deepseek')) return [0.28, 0.028, 0.42];
  return [PRICE_INPUT_PER_M, PRICE_CACHE_PER_M, PRICE_OUTPUT_PER_M];
}

// Lightweight mtime/WAL snapshot caches to turn unchanged 2s polls into ~0ms hits
const transcriptCache = new Map();
const sessionDbCache = new Map();
const MAX_TRANSCRIPT_CACHE = 16;
const MAX_SESSION_DB_CACHE = 8;

function lruSet(map, key, val, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > max) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

function getFileStatSig(filePath) {
  if (!filePath) return 'none';
  try {
    const st = fs.statSync(filePath);
    return `${st.size}:${Math.round(st.mtimeMs)}`;
  } catch {
    return 'missing';
  }
}

function getDbStatSig(dbPath) {
  const base = getFileStatSig(dbPath);
  const wal = getFileStatSig(dbPath + '-wal');
  return `${base}|wal:${wal}`;
}

const STEP_TYPE_META = {
  14: ['user', '用户输入'],
  15: ['model', '模型消息'],
  17: ['error', '失败重试'],
  101: ['system', '系统事件'],
  132: ['tool', '工具调用'],
};

const EXIT_CODE_RE = /Command exited with code (-?\d+)/;
const ATTEMPT_RE = /attempt\s+(\d+)/i;
const SHELL_SKIP_CMDS = new Set([
  'set', 'cd', 'export', 'local', 'echo', 'printf', 'true', 'false',
  'if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac',
  'trap', 'source', '.', 'exec', 'wait', 'sleep', 'env', 'nohup', 'sudo', 'time',
  'cmd', 'powershell', 'pwsh', 'call', 'rem',
  'set-location', 'sl', 'push-location', 'pushd', 'pop-location', 'popd', 'chcp', 'cls', 'start',
]);

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const SLEEP_SAB = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(SLEEP_SAB, 0, 0, ms);
  } catch {}
}

function isTransientLockErr(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  return /EBUSY|EPERM|EAGAIN|SQLITE_BUSY|SQLITE_LOCKED/i.test(code) || /busy|locked|EBUSY|EPERM/i.test(msg);
}

function readTextRetry(filePath, attempts = 3) {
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

function withRoDb(dbPath, fn) {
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

// ---------- Lightweight Protobuf Wire Decoder (BigInt-safe) ----------
function decodeVarint(buf, pos) {
  let result = 0n;
  let shift = 0n;
  const n = buf.length;
  while (pos < n) {
    const b = buf[pos++];
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return [Number(result <= 9007199254740991n ? result : 0n), pos];
    }
    shift += 7n;
    if (shift > 70n) return null;
  }
  return null;
}

function parseProto(buf) {
  if (!buf || !buf.length) return [];
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let pos = 0;
  const n = u8.length;
  const fields = [];
  while (pos < n) {
    const tagRes = decodeVarint(u8, pos);
    if (!tagRes) return null;
    const tag = tagRes[0];
    pos = tagRes[1];
    const fieldNum = Math.floor(tag / 8);
    const wireType = tag & 7;
    if (fieldNum <= 0) return null;
    if (wireType === 0) {
      const valRes = decodeVarint(u8, pos);
      if (!valRes) return null;
      fields.push([fieldNum, 'varint', valRes[0]]);
      pos = valRes[1];
    } else if (wireType === 1) {
      if (pos + 8 > n) return null;
      pos += 8;
    } else if (wireType === 2) {
      const lenRes = decodeVarint(u8, pos);
      if (!lenRes) return null;
      const len = lenRes[0];
      pos = lenRes[1];
      if (len < 0 || pos + len > n) return null;
      fields.push([fieldNum, 'bytes', u8.subarray(pos, pos + len)]);
      pos += len;
    } else if (wireType === 5) {
      if (pos + 4 > n) return null;
      pos += 4;
    } else {
      return null;
    }
  }
  return fields;
}

function asUtf8(raw) {
  if (!raw || !raw.length) return '';
  let s;
  try {
    s = UTF8_DECODER.decode(raw);
  } catch {
    return null;
  }
  let bad = 0;
  const sampleLen = Math.min(s.length, 512);
  for (let i = 0; i < sampleLen; i++) {
    const code = s.charCodeAt(i);
    if (code < 32 && code !== 10 && code !== 13 && code !== 9) bad++;
  }
  if (sampleLen > 0 && bad / sampleLen > 0.05) return null;
  return s;
}

function getFirst(fields, num, kind = null) {
  if (!fields) return null;
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f[0] === num && (kind === null || f[1] === kind)) return f[2];
  }
  return null;
}

function getAll(fields, num, kind = null) {
  if (!fields) return [];
  const out = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f[0] === num && (kind === null || f[1] === kind)) out.push(f[2]);
  }
  return out;
}

function getSub(fields, num) {
  const raw = getFirst(fields, num, 'bytes');
  if (!raw) return null;
  return parseProto(raw);
}

function getStr(fields, num) {
  const raw = getFirst(fields, num, 'bytes');
  if (!raw) return null;
  return asUtf8(raw);
}

function collectStrings(raw, depth = 0, maxDepth = 4, out = []) {
  if (depth > maxDepth || !raw || !raw.length) return out;
  const parsed = parseProto(raw);
  if (!parsed) {
    const s = asUtf8(raw);
    if (s && s.trim()) out.push(s.trim());
    return out;
  }
  for (const [, wt, val] of parsed) {
    if (wt === 'bytes') {
      const sub = parseProto(val);
      if (sub && depth < maxDepth) {
        collectStrings(val, depth + 1, maxDepth, out);
      } else {
        const s = asUtf8(val);
        if (s && s.trim()) out.push(s.trim());
      }
    }
  }
  return out;
}

// ---------- String & Path Helpers (Cross-Platform) ----------
function collapseWs(text, maxLen = 240) {
  if (!text) return '';
  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen - 1) + '…' : cleaned;
}

function shortPath(p) {
  if (!p) return '';
  let norm = String(p);
  if (/^file:\/\//i.test(norm)) {
    try { norm = decodeURIComponent(norm.replace(/^file:\/\/\/?([a-zA-Z]:)/, '$1').replace(/^file:\/\//i, '')); } catch {}
  }
  norm = norm.replace(/\\/g, '/');
  if (HOME_NORM && norm.toLowerCase().startsWith(HOME_NORM.toLowerCase())) {
    norm = '~' + norm.slice(HOME_NORM.length);
  }
  const parts = norm.split('/').filter(Boolean);
  if (parts.length > 4) return '…/' + parts.slice(-3).join('/');
  return norm;
}

function baseNameCross(p) {
  if (!p) return '';
  const norm = String(p).replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function formatLocalIso(tsSec) {
  const d = new Date(tsSec * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const offMin = -d.getTimezoneOffset();
  const sign = offMin >= 0 ? '+' : '-';
  const absOff = Math.abs(offMin);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(absOff / 60))}:${pad(absOff % 60)}`
  );
}

function localDateKey(tsSec) {
  const d = new Date(tsSec * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function extractProgramName(cmdLine) {
  if (!cmdLine) return 'shell';
  const segs = String(cmdLine).split(/[\r\n;]+|&&|\|\||\|/);
  for (const seg of segs) {
    const s = seg.trim();
    if (!s || s.startsWith('#')) continue;
    const tokens = s.match(/"[^"]*"|'[^']*'|\S+/g) || [];
    let cmd = null;
    for (const tok of tokens) {
      const t = tok.replace(/^["'()]+|["'()]+$/g, '');
      if (!t || t === '&') continue;
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t) || /^\$env:/i.test(t)) continue;
      if (/^[-/](?:c|k|command|noprofile|nop|noninteractive|executionpolicy|bypass|u|e)$/i.test(t)) continue;
      const cand = baseNameCross(t).replace(/\.(?:exe|cmd|bat|ps1|com)$/i, '');
      if (!cand) continue;
      if (SHELL_SKIP_CMDS.has(cand.toLowerCase())) {
        // Wrapper commands (`pwsh -Command ...`, `cmd /c ...`, `sudo ...`, `env ...`, `nohup ...`): keep scanning next token
        if (/^(?:cmd|powershell|pwsh|sudo|env|nohup|time|exec|call|start)$/i.test(cand)) continue;
        cmd = null;
        break;
      }
      cmd = cand;
      break;
    }
    if (!cmd) continue;
    if (/^[A-Za-z0-9._+-]+$/.test(cmd)) return cmd.slice(0, 32);
  }
  return 'shell';
}

function countLines(s) {
  if (!s) return 0;
  let c = 1;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) c++;
  return c;
}

function extractSkillName(pathStr) {
  if (!pathStr) return null;
  const norm = String(pathStr).replace(/\\/g, '/');
  const normLower = norm.toLowerCase();
  if (!normLower.endsWith('/skill.md') && normLower !== 'skill.md') return null;
  const parts = norm.split('/').filter(Boolean);
  if (parts.length >= 2) {
    const parent = parts[parts.length - 2];
    if (parent.toLowerCase() === 'skills' && parts.length >= 3) return parts[parts.length - 3];
    return parent;
  }
  return 'skill';
}

function extractWorkspaceLabel(ws) {
  let wsLabel = 'default-workspace';
  if (!ws) return wsLabel;
  try {
    const arr = typeof ws === 'string' && ws.startsWith('[') ? JSON.parse(ws) : [ws];
    if (Array.isArray(arr) && typeof arr[0] === 'string' && arr[0]) {
      const decoded = decodeURIComponent(arr[0]);
      wsLabel = baseNameCross(decoded) || 'default-workspace';
    }
  } catch {}
  return wsLabel;
}

// ---------- Timestamp & Step Parsers ----------
function extractTimestamps(f5) {
  let createdTs = null;
  let completedTs = null;
  if (f5) {
    const m1 = getSub(f5, 1);
    if (m1) {
      const s = getFirst(m1, 1, 'varint');
      if (s && s > 1_000_000_000) createdTs = s;
    }
    const m8 = getSub(f5, 8);
    if (m8) {
      const s = getFirst(m8, 1, 'varint');
      if (s && s > 1_000_000_000) completedTs = s;
    }
  }
  const durS = createdTs && completedTs && completedTs >= createdTs ? completedTs - createdTs : null;
  return [createdTs, completedTs, durS];
}

function extractPreciseTiming(f5) {
  const tsFloat = (msg) => {
    if (!msg) return null;
    const s = getFirst(msg, 1, 'varint');
    if (!s || s < 1_000_000_000) return null;
    const ns = getFirst(msg, 2, 'varint') || 0;
    return s + ns / 1e9;
  };
  if (!f5) return [null, null, null, 0, 0];
  const t1 = tsFloat(getSub(f5, 1));
  const t6 = tsFloat(getSub(f5, 6));
  const t8 = tsFloat(getSub(f5, 8));
  let ttft = t1 && t6 && t6 >= t1 ? Math.max(0, t6 - t1) : 0;
  let dur = t1 && t8 && t8 >= t1 ? Math.max(0, t8 - t1) : 0;
  if (ttft > 900) ttft = 0;
  if (dur > 1800) dur = 0;
  return [t1, t6, t8, Math.round(ttft * 100) / 100, Math.round(dur * 100) / 100];
}

function extractToolCallRaw(root, f5) {
  let toolName = '';
  let argsDict = {};
  let exitCode = null;

  if (f5) {
    const callMsg = getSub(f5, 4);
    if (callMsg) {
      toolName = getStr(callMsg, 2) || '';
      const argsRaw = getStr(callMsg, 3) || '';
      if (argsRaw) {
        try {
          const parsed = JSON.parse(argsRaw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) argsDict = parsed;
        } catch {}
      }
    }
  }

  const f140 = getSub(root, 140);
  if (f140) {
    for (const entryRaw of getAll(f140, 1, 'bytes')) {
      const kv = parseProto(entryRaw);
      if (kv) {
        const k = getStr(kv, 1);
        const v = getStr(kv, 2);
        if (k && v !== null && !(k in argsDict)) argsDict[k] = v;
      }
    }
    const resMsg = getSub(f140, 2);
    if (resMsg) {
      const outTxt = (getStr(resMsg, 1) || '').slice(0, 400);
      const m = EXIT_CODE_RE.exec(outTxt);
      if (m) exitCode = parseInt(m[1], 10);
    }
  }

  const f148 = getSub(root, 148);
  if (f148) {
    if (!argsDict.CommandLine) {
      const cmd = getStr(f148, 4);
      if (cmd) argsDict.CommandLine = cmd;
    }
    if (!argsDict.toolSummary) {
      const ts = getStr(f148, 7);
      if (ts) argsDict.toolSummary = ts;
    }
  }
  return [toolName, argsDict, exitCode];
}

function parseToolStep(root, f5) {
  const [toolName, argsDict, exitCode] = extractToolCallRaw(root, f5);
  let summary = '';
  let command = '';
  let detail = '';

  const toolSummary = String(argsDict.toolSummary || '').trim();
  const cmdLine = String(argsDict.CommandLine || argsDict.command || '').trim();
  const filePath = String(
    argsDict.Path ||
      argsDict.AbsolutePath ||
      argsDict.TargetFile ||
      argsDict.SearchPath ||
      argsDict.DirectoryPath ||
      argsDict.SearchDirectory ||
      '',
  ).trim();

  if (cmdLine) {
    command = cmdLine;
    const prefix = toolName || 'run_command';
    summary = toolSummary ? `${prefix}: ${toolSummary}` : prefix;
    detail = cmdLine;
  } else if (filePath) {
    const base = baseNameCross(filePath) || filePath;
    let extra = '';
    if ('StartLine' in argsDict || 'EndLine' in argsDict) {
      extra = ` (L${argsDict.StartLine ?? ''}-${argsDict.EndLine ?? ''})`;
    } else if (argsDict.Query || argsDict.Pattern) {
      extra = ` · ${collapseWs(String(argsDict.Query || argsDict.Pattern), 60)}`;
    }
    summary = `${toolName || 'file'}: ${base}${extra}`;
    command = shortPath(filePath);
    detail = filePath;
  } else if (toolName === 'update_focus' && argsDict.focus) {
    summary = `update_focus: ${collapseWs(String(argsDict.focus), 140)}`;
    detail = String(argsDict.focus);
  } else if (toolName === 'update_steps' && Array.isArray(argsDict.steps)) {
    const active = argsDict.steps.filter((s) => s && s.status === 'in_progress').map((s) => s.title || '');
    const doneCnt = argsDict.steps.filter((s) => s && s.status === 'done').length;
    const curTxt = active.length ? active.join(' / ') : '更新清单';
    summary = `update_steps (${doneCnt}/${argsDict.steps.length}): ${collapseWs(curTxt, 120)}`;
    detail = argsDict.steps.map((s) => `[${s?.status || ''}] ${s?.title || ''}`).join('\n');
  } else if (argsDict.query || argsDict.Query) {
    const q = String(argsDict.query || argsDict.Query);
    summary = `${toolName || 'search'}: ${collapseWs(q, 140)}`;
    detail = q;
  } else if (argsDict.Role || argsDict.TypeName) {
    const role = argsDict.Role || argsDict.TypeName;
    const prompt = collapseWs(String(argsDict.Prompt || ''), 120);
    summary = `${toolName}: ${role}${prompt ? ' · ' + prompt : ''}`;
    detail = String(argsDict.Prompt || '');
  } else if (toolSummary) {
    summary = toolName ? `${toolName}: ${toolSummary}` : toolSummary;
    detail = toolSummary;
  } else if (Object.keys(argsDict).length > 0) {
    const pairs = Object.entries(argsDict).slice(0, 4).map(([k, v]) => {
      const vs = collapseWs(typeof v === 'string' ? v : JSON.stringify(v), 60);
      return `${k}=${vs}`;
    });
    summary = `${toolName || 'tool'}: ${pairs.join(', ')}`;
    detail = JSON.stringify(argsDict, null, 2).slice(0, 2000);
  } else {
    summary = toolName || '工具调用';
  }

  return {
    tool_name: toolName,
    summary,
    command: command.slice(0, 2000),
    detail: detail.slice(0, 3000),
    exit_code: exitCode,
  };
}

function parseErrorStep(root, errorDetailsBlob) {
  let reason = '';
  const f24 = getSub(root, 24);
  if (f24) {
    const f3 = getSub(f24, 3);
    if (f3) reason = getStr(f3, 2) || '';
    if (!reason) {
      const rawF24 = getFirst(root, 24, 'bytes');
      const cands = collectStrings(rawF24).filter((s) => s.length >= 6 && !/^[0-9a-f-]{32,48}$/.test(s));
      if (cands.length) reason = cands.reduce((a, b) => (b.length > a.length ? b : a), '');
    }
  }
  if (!reason && errorDetailsBlob) {
    const cands = collectStrings(errorDetailsBlob).filter((s) => s.length >= 6 && !/^[0-9a-f-]{32,48}$/.test(s));
    if (cands.length) reason = cands.reduce((a, b) => (b.length > a.length ? b : a), '');
  }
  if (!reason) reason = 'API 请求失败 / 重试（未提取到详细错误信息）';

  const m = ATTEMPT_RE.exec(reason);
  return {
    summary: collapseWs(reason, 320),
    detail: reason.slice(0, 3000),
    attempt: m ? parseInt(m[1], 10) : null,
  };
}

function parseModelStep(root) {
  const f20 = getSub(root, 20);
  let text = '';
  let thought = '';
  const plannedTools = [];
  if (f20) {
    text = (getStr(f20, 1) || '').trim();
    thought = (getStr(f20, 3) || '').trim();
    for (const callRaw of getAll(f20, 7, 'bytes')) {
      const cmsg = parseProto(callRaw);
      const tname = cmsg ? getStr(cmsg, 2) : null;
      if (tname) plannedTools.push(tname);
    }
  }
  let summary = '模型输出';
  let detail = '';
  if (text) {
    summary = collapseWs(text, 220);
    detail = text.slice(0, 3000);
  } else if (plannedTools.length) {
    let toolsStr = plannedTools.slice(0, 5).join(', ');
    if (plannedTools.length > 5) toolsStr += ` (+${plannedTools.length - 5})`;
    summary = `计划调用工具: ${toolsStr}${thought ? ' · ' + collapseWs(thought, 100) : ''}`;
    detail = thought.slice(0, 2000) || summary;
  } else if (thought) {
    summary = `[思考] ${collapseWs(thought, 200)}`;
    detail = thought.slice(0, 3000);
  }
  return { summary, detail, fullReply: text, fullThought: thought };
}

function parseUserStep(root) {
  const f19 = getSub(root, 19);
  let text = '';
  if (f19) {
    text = (getStr(f19, 2) || '').trim();
    if (!text) {
      const f3Sub = getSub(f19, 3);
      text = (f3Sub ? getStr(f3Sub, 1) : getStr(f19, 3)) || '';
      text = text.trim();
    }
  }
  if (!text) text = '用户输入';
  return { summary: collapseWs(text, 220), detail: text.slice(0, 3000) };
}

function parseSystemStep(root) {
  const f114 = getSub(root, 114);
  let title = '';
  let kind = '';
  let rawMsg = '';
  if (f114) {
    const f2 = getSub(f114, 2);
    if (f2) title = (getStr(f2, 1) || '').trim();
    kind = (getStr(f114, 3) || '').trim();
    rawMsg = (getStr(f114, 1) || '').trim();
  }
  if (title) {
    return { summary: kind ? `[${kind}] ${title}` : title, detail: rawMsg.slice(0, 3000) || title };
  }
  if (rawMsg) return { summary: collapseWs(rawMsg, 220), detail: rawMsg.slice(0, 3000) };
  return { summary: '系统事件', detail: '' };
}

function parseOtherStep(stepType, root) {
  if (stepType === 23) {
    const f30 = getSub(root, 30);
    const s = f30 ? (getStr(f30, 5) || '').trim() : '';
    return {
      summary: '上下文摘要压缩 (type 23)' + (s ? `: ${collapseWs(s, 140)}` : ''),
      detail: s.slice(0, 2000),
    };
  }
  return { summary: `其它事件 (step_type=${stepType})`, detail: '' };
}

function parseStepRow(row) {
  const idx = row.idx;
  const stepType = row.step_type;
  const status = row.status;
  const payload = row.step_payload;
  const errorDetails = row.error_details;
  const [category, label] = STEP_TYPE_META[stepType] || ['other', '其它'];

  const root = payload instanceof Uint8Array ? parseProto(payload) : null;
  const f5 = root ? getSub(root, 5) : null;
  const [createdTs, completedTs, durationS] = extractTimestamps(f5);

  const info = {
    idx,
    step_type: stepType,
    category,
    label,
    status,
    created_ts: createdTs,
    completed_ts: completedTs,
    duration_s: durationS,
    summary: '',
    command: '',
    detail: '',
    tool_name: '',
    exit_code: null,
    attempt: null,
  };

  if (root) {
    if (stepType === 132) Object.assign(info, parseToolStep(root, f5));
    else if (stepType === 17) Object.assign(info, parseErrorStep(root, errorDetails));
    else if (stepType === 15) {
      const m = parseModelStep(root);
      info.summary = m.summary;
      info.detail = m.detail;
    } else if (stepType === 14) Object.assign(info, parseUserStep(root));
    else if (stepType === 101) Object.assign(info, parseSystemStep(root));
    else Object.assign(info, parseOtherStep(stepType, root));
  } else if (stepType === 17) {
    Object.assign(info, parseErrorStep([], errorDetails));
  } else {
    info.summary = `${label} (step_type=${stepType})`;
  }
  return info;
}

function getDbLastWriteMtime(dbPath) {
  let mtime = fs.statSync(dbPath).mtimeMs / 1000;
  const walPath = dbPath + '-wal';
  try {
    const st = fs.statSync(walPath);
    if (st.size > 0 && st.mtimeMs / 1000 > mtime) mtime = st.mtimeMs / 1000;
  } catch {}
  return mtime;
}

function findTranscriptPath(cid) {
  if (!cid) return null;
  for (const bdir of BRAIN_DIRS) {
    const p = path.join(bdir, cid, '.system_generated', 'logs', 'transcript.jsonl');
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function estimateCostUsd(inp, cacheRead, out, modelName = '') {
  const [pIn, pCache, pOut] = getModelPricing(modelName);
  return (
    (inp / 1_000_000) * pIn +
    (cacheRead / 1_000_000) * pCache +
    (out / 1_000_000) * pOut
  );
}

function estimateCacheSavingsUsd(cacheRead, modelName = '') {
  const [pIn, pCache] = getModelPricing(modelName);
  const diff = Math.max(0, pIn - pCache);
  return (Math.max(0, Number(cacheRead || 0)) / 1_000_000) * diff;
}

function cleanUserText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return collapseWs(
    raw
      .replace(/<\/?USER_REQUEST>/gi, '')
      .replace(/<CONTEXT_SUMMARY>[\s\S]*?<\/CONTEXT_SUMMARY>/gi, '')
      .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, ''),
    180,
  );
}

function stripToolHeader(raw, toolCall = null) {
  if (toolCall && typeof toolCall === 'object') {
    const a = toolCall.args || toolCall.parameters || {};
    if (a && typeof a === 'object') {
      for (const k of ['CommandLine', 'command', 'cmd', 'Path', 'path', 'file_path', 'query', 'Query', 'Prompt']) {
        if (typeof a[k] === 'string' && a[k].trim()) return a[k].trim();
      }
    }
  }
  if (!raw || typeof raw !== 'string') return '';
  const kept = [];
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    if (/^(Created At:|Completed At:|Command exited with code|Command output:|The tool's output was truncated|Here is a preview)/i.test(s)) {
      continue;
    }
    kept.push(s);
    if (kept.length >= 3) break;
  }
  return collapseWs(kept.length ? kept.join(' ') : raw, 120);
}

function parseIsoTs(s) {
  if (!s || typeof s !== 'string') return null;
  const ms = Date.parse(s.replace(' ', 'T'));
  return Number.isFinite(ms) ? ms / 1000 : null;
}

// ---------- Transcript Analyzer ----------
function analyzeTranscript(filePath, viewMode = 'window', targetLimit = 512_000) {
  const empty = {
    available: false,
    view_mode: viewMode,
    target_limit: targetLimit,
    active_context_tokens: 0,
    usage_pct: 0.0,
    latest_cache_read_tokens: 0,
    latest_new_input_tokens: 0,
    total_input_tokens: 0,
    total_cache_read_tokens: 0,
    total_output_tokens: 0,
    cumulative_tokens: 0,
    avg_cache_hit_rate: 0.0,
    latest_cache_hit_rate: 0.0,
    cache_drop_count: 0,
    cache_drop_events: [],
    estimated_cost_usd: 0.0,
    avg_tps: 0.0,
    peak_tps: 0.0,
    latest_tps: 0.0,
    model_duration_sec: 0,
    tool_duration_sec: 0,
    avg_delta_per_turn: 0,
    turns_remaining_to_80: null,
    compaction_count: 0,
    user_input_count: 0,
    tool_call_total: 0,
    last_user_prompt: '',
    model: '',
    model_counts: [],
    tool_counts: [],
    breakdown: [],
    turns: [],
    heaviest_steps: [],
  };
  if (!filePath || !fs.existsSync(filePath)) return empty;

  const tSig = getFileStatSig(filePath);
  const tCacheKey = `${filePath}|${viewMode}|${targetLimit}|${tSig}`;
  const cachedReport = transcriptCache.get(tCacheKey);
  if (cachedReport) {
    return { ...cachedReport };
  }

  let raw;
  try {
    raw = readTextRetry(filePath);
  } catch {
    return empty;
  }

  const allTurns = [];
  const allSteps = [];
  const toolCounts = new Map();
  const modelStats = new Map();
  let lastModel = '';
  let prevTurnModel = '';
  let lastToolName = 'tool';
  let lastToolCall = null;
  let lastUserPrompt = '';
  let pendingInTools = [];
  let pendingError = false;
  let userInputCount = 0;
  let toolCallTotal = 0;
  let lastCtx = 0;
  let lastHit = null;
  let prevUsageTs = null;
  let cacheDropCount = 0;
  const cacheDropEvents = [];
  let lastCompactionIdx = 0;
  let compactionCount = 0;
  let totalLines = 0;
  let prevTs = null;
  let modelDurSec = 0;
  let toolDurSec = 0;
  let userChars = 0, modelChars = 0, toolChars = 0, sysChars = 0, thinkChars = 0;
  let skillChars = 0, toolCallChars = 0;
  let curUserTurnNum = 0;
  let stepInTurn = 0;
  let baseSystemTokens = null;
  let prevCats = { system: 0, tool_def: 0, user: 0, skill: 0, assistant: 0, tool_result: 0 };
  let prevTurnEndCats = { system: 0, tool_def: 0, user: 0, skill: 0, assistant: 0, tool_result: 0 };
  let lastSeenTurnNumForDiff = 0;
  let totalTurnCostUsd = 0;
  const pendingSkillReads = [];

  const browserCats = {
    system: { key: 'system', label: '系统提示与注入', color: '#6366f1', count: 0, chars: 0, items: [] },
    tool_def: { key: 'tool_def', label: '工具调用与参数', color: '#f59e0b', count: 0, chars: 0, items: [] },
    user: { key: 'user', label: '用户消息', color: '#22c55e', count: 0, chars: 0, items: [] },
    skill: { key: 'skill', label: '技能注入', color: '#a855f7', count: 0, chars: 0, items: [] },
    assistant: { key: 'assistant', label: '助手消息与思考', color: '#38bdf8', count: 0, chars: 0, items: [] },
    tool_result: { key: 'tool_result', label: '工具结果', color: '#14b8a6', count: 0, chars: 0, items: [] },
  };
  const toolDefAgg = new Map();

  const pushBrowserItem = (catKey, item) => {
    const arr = browserCats[catKey].items;
    arr.push(item);
    if (arr.length > 60) arr.shift();
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    let v;
    try {
      v = JSON.parse(line);
    } catch {
      continue;
    }
    totalLines++;
    const stepIndex = Number(v.step_index || totalLines);
    const stepType = String(v.type || 'STEP');
    if (typeof v.model === 'string' && v.model) lastModel = v.model;

    const ts = parseIsoTs(v.created_at || v.timestamp);
    let stepDur = 0;
    if (ts !== null && prevTs !== null) {
      const diff = ts - prevTs;
      if (diff > 0 && diff < 300) {
        stepDur = diff;
        if (stepType === 'PLANNER_RESPONSE') modelDurSec += diff;
        else if (stepType === 'GENERIC') toolDurSec += diff;
      }
    }
    if (ts !== null) prevTs = ts;

    const calledThisStep = [];
    if (Array.isArray(v.tool_calls)) {
      for (const tc of v.tool_calls) {
        if (tc && tc.name) {
          lastToolName = tc.name;
          lastToolCall = tc;
          toolCounts.set(tc.name, (toolCounts.get(tc.name) || 0) + 1);
          toolCallTotal++;
          calledThisStep.push(tc.name);

          let argsStr = '';
          try {
            argsStr = typeof tc.args === 'string' ? tc.args : JSON.stringify(tc.args || tc.arguments || {}, null, 2);
          } catch {}
          const callLen = tc.name.length + argsStr.length;
          toolCallChars += callLen;

          const rawPathCand = String(tc?.args?.Path || tc?.args?.AbsolutePath || tc?.arguments?.Path || '').replace(/^"+|"+$/g, '');
          const skName = extractSkillName(rawPathCand);
          if (skName) pendingSkillReads.push(skName);

          let td = toolDefAgg.get(tc.name);
          if (!td) {
            td = {
              id: `tool-${tc.name}`,
              title: tc.name,
              count: 0,
              chars: 0,
              lastStep: stepIndex,
              lastTurn: Math.max(1, curUserTurnNum),
              samples: [],
              ts,
            };
            toolDefAgg.set(tc.name, td);
          }
          td.count++;
          td.chars += callLen;
          td.lastStep = stepIndex;
          td.lastTurn = Math.max(1, curUserTurnNum);
          td.ts = ts;
          if (td.samples.length < 8) {
            td.samples.push(`# Step ${stepIndex} (T${Math.max(1, curUserTurnNum)})\n${argsStr.slice(0, 900)}`);
          } else {
            td.samples.shift();
            td.samples.push(`# Step ${stepIndex} (T${Math.max(1, curUserTurnNum)})\n${argsStr.slice(0, 900)}`);
          }
        }
      }
    }

    const contentStr = typeof v.content === 'string' ? v.content : '';
    const clen = contentStr.length;
    const thinkStr = typeof v.thinking === 'string' ? v.thinking : '';
    const tlen = thinkStr.length;

    if (stepType === 'USER_INPUT') {
      curUserTurnNum++;
      stepInTurn = 0;
      userChars += clen;
      userInputCount++;
      const cu = cleanUserText(contentStr);
      if (cu) lastUserPrompt = cu;
      browserCats.user.count++;
      browserCats.user.chars += clen;
      const body = cu || contentStr;
      pushBrowserItem('user', {
        id: `u-${stepIndex}`,
        title: collapseWs(body, 96) || '用户输入',
        meta: `T${curUserTurnNum} S${stepIndex}`,
        turn_num: curUserTurnNum,
        step_idx: stepIndex,
        tokens: Math.max(1, Math.round(clen / 4)),
        lines: countLines(body),
        count: 1,
        content: body.slice(0, 8000),
        ts,
      });
    } else if (stepType === 'PLANNER_RESPONSE') {
      if (curUserTurnNum === 0) curUserTurnNum = 1;
      stepInTurn++;
      modelChars += clen;
      const fullA = [thinkStr ? `### 思考过程\n${thinkStr}` : '', contentStr ? `### 模型回复\n${contentStr}` : '']
        .filter(Boolean)
        .join('\n\n');
      browserCats.assistant.count++;
      browserCats.assistant.chars += clen + tlen;
      if (fullA) {
        pushBrowserItem('assistant', {
          id: `a-${stepIndex}`,
          title: collapseWs(contentStr || thinkStr, 96) || `模型响应 #${stepIndex}`,
          meta: `T${curUserTurnNum} S${stepIndex}${calledThisStep.length ? ' · ' + calledThisStep.slice(0, 2).join(', ') : ''}`,
          turn_num: curUserTurnNum,
          step_idx: stepIndex,
          tokens: Math.max(1, Math.round((clen + tlen) / 4)),
          lines: countLines(fullA),
          count: 1,
          content: fullA.slice(0, 8000),
          ts,
        });
      }
    } else if (stepType === 'SYSTEM_MESSAGE' || stepType === 'CHECKPOINT') {
      sysChars += clen;
      browserCats.system.count++;
      browserCats.system.chars += clen;
      pushBrowserItem('system', {
        id: `sys-${stepIndex}`,
        title: stepType === 'CHECKPOINT' ? `上下文压缩摘要 #${stepIndex}` : (collapseWs(contentStr, 90) || `系统注入 #${stepIndex}`),
        meta: `T${Math.max(1, curUserTurnNum)} S${stepIndex} · ${stepType}`,
        turn_num: Math.max(1, curUserTurnNum),
        step_idx: stepIndex,
        tokens: Math.max(1, Math.round(clen / 4)),
        lines: countLines(contentStr),
        count: 1,
        content: contentStr.slice(0, 8000),
        ts,
      });
    } else if (stepType === 'ERROR_MESSAGE') {
      pendingError = true;
    } else {
      const cleanedRes = stripToolHeader(contentStr, lastToolCall) || contentStr;
      if (pendingSkillReads.length > 0 && /SKILL|name:|description:/i.test(cleanedRes.slice(0, 600))) {
        const skTitle = pendingSkillReads.shift();
        skillChars += clen;
        browserCats.skill.count++;
        browserCats.skill.chars += clen;
        pushBrowserItem('skill', {
          id: `sk-${stepIndex}`,
          title: `SKILL · ${skTitle}`,
          meta: `T${Math.max(1, curUserTurnNum)} S${stepIndex}`,
          turn_num: Math.max(1, curUserTurnNum),
          step_idx: stepIndex,
          tokens: Math.max(1, Math.round(clen / 4)),
          lines: countLines(cleanedRes),
          count: 1,
          content: cleanedRes.slice(0, 8000),
          ts,
        });
      } else {
        toolChars += clen;
        if (lastToolName) pendingInTools.push(lastToolName);
        browserCats.tool_result.count++;
        browserCats.tool_result.chars += clen;
        if (clen > 0) {
          pushBrowserItem('tool_result', {
            id: `tr-${stepIndex}`,
            title: `${lastToolName || 'tool'} · ${collapseWs(cleanedRes, 72) || '工具返回'}`,
            meta: `T${Math.max(1, curUserTurnNum)} S${stepIndex}`,
            turn_num: Math.max(1, curUserTurnNum),
            step_idx: stepIndex,
            tokens: Math.max(1, Math.round(clen / 4)),
            lines: countLines(cleanedRes),
            count: 1,
            content: cleanedRes.slice(0, 8000),
            ts,
          });
        }
      }
    }
    thinkChars += tlen;

    const u = (v.usage && typeof v.usage === 'object') ? v.usage : (v.token_usage && typeof v.token_usage === 'object') ? v.token_usage : v;
    const inp = Number(u.input_tokens || u.prompt_tokens || 0);
    const cache = Number(u.cache_read_tokens || u.cached_content_token_count || 0);
    const out = Number(u.output_tokens || u.candidates_token_count || 0);

    if (inp > 0 || cache > 0 || out > 0) {
      const ctx = inp + cache;
      const isCompact = lastCtx > 40_000 && ctx < lastCtx * 0.6;
      const compactionSaved = isCompact ? Math.max(0, lastCtx - ctx) : 0;
      const delta = lastCtx > 0 ? ctx - lastCtx : ctx;
      if (isCompact) {
        compactionCount++;
        lastCompactionIdx = allTurns.length;
      }
      lastCtx = ctx;
      const mName = (typeof v.model === 'string' && v.model) ? v.model : (lastModel || 'unknown');
      const modelSwitched = Boolean(prevTurnModel && mName !== prevTurnModel);
      const prevModelSnap = prevTurnModel;
      prevTurnModel = mName;
      const hitRate = ctx > 0 ? cache / ctx : 0;
      const prevHitSnap = lastHit;
      const gapSec = (prevUsageTs && ts && ts > prevUsageTs) ? Math.round(ts - prevUsageTs) : 0;
      if (lastHit !== null && lastHit > 0.7 && hitRate < lastHit - 0.25) {
        cacheDropCount++;
        const lostCacheTok = Math.max(0, Math.round(ctx * (lastHit - hitRate)));
        let causeCode = 'prefix_shift';
        let causeLabel = '前缀变更';
        let causeDetail = '提示词前缀、系统规则或工具定义发生变化';
        let suggestion = '检查是否中途新加载技能/MCP 工具或修改了系统指令';
        if (modelSwitched) {
          causeCode = 'model_switch';
          causeLabel = '切换模型';
          causeDetail = `模型从 ${prevModelSnap} 切换为 ${mName}`;
          suggestion = '同会话内尽量保持单一模型以延续 KV Cache 前缀命中';
        } else if (isCompact) {
          causeCode = 'compaction';
          causeLabel = '上下文压缩';
          causeDetail = `触发压缩（释放约 ${Math.round(compactionSaved / 1000)}k tok），前缀重新编码`;
          suggestion = '压缩后首轮冷启动属预期现象，随后几轮命中率会自动回升';
        } else if (gapSec >= 270) {
          causeCode = 'ttl_expired';
          causeLabel = '缓存 TTL 过期';
          causeDetail = `距上一轮间隔 ${Math.round(gapSec / 60)} 分钟，服务端缓存已过期`;
          suggestion = '长间隔后首轮冷启动属正常现象，无需额外干预';
        } else if (delta > 15_000) {
          causeCode = 'large_injection';
          causeLabel = '大体积注入';
          causeDetail = `单步新增约 +${Math.round(delta / 1000)}k tok（${lastToolName || '工具输出'}）`;
          suggestion = '读取大文件建议指定起止行号，或限制命令输出行数减少上下文膨胀';
        }
        cacheDropEvents.push({
          turn_idx: allTurns.length,
          turn_num: Math.max(1, curUserTurnNum),
          step_index: stepIndex,
          ts,
          prev_hit_rate: Math.round(prevHitSnap * 1000) / 1000,
          hit_rate: Math.round(hitRate * 1000) / 1000,
          drop_pct: Math.round((prevHitSnap - hitRate) * 1000) / 10,
          lost_cache_tokens: lostCacheTok,
          context_tokens: ctx,
          delta_tokens: delta,
          gap_sec: gapSec,
          model: mName,
          prev_model: prevModelSnap,
          cause_code: causeCode,
          cause_label: causeLabel,
          cause_detail: causeDetail,
          suggestion,
        });
      }
      lastHit = hitRate;
      if (ts) prevUsageTs = ts;
      const tps = out >= 20 && stepDur >= 0.4 ? Math.min(400, out / stepDur) : 0;
      totalTurnCostUsd += estimateCostUsd(inp, cache, out, mName);
      let ms = modelStats.get(mName);
      if (!ms) {
        ms = { turns: 0, input: 0, cache: 0, out: 0, tpsSum: 0, tpsCnt: 0 };
        modelStats.set(mName, ms);
      }
      ms.turns++;
      ms.input += inp;
      ms.cache += cache;
      ms.out += out;
      if (tps > 0) { ms.tpsSum += tps; ms.tpsCnt++; }

      // Compute accurate per-category cumulative & delta token vectors summing to exact `ctx`
      const visRaw = {
        system: Math.round(sysChars / 4),
        tool_def: Math.round(toolCallChars / 4),
        user: Math.round(userChars / 4),
        skill: Math.round(skillChars / 4),
        assistant: Math.round((modelChars + thinkChars) / 4),
        tool_result: Math.round(toolChars / 4),
      };
      const visSum = visRaw.system + visRaw.tool_def + visRaw.user + visRaw.skill + visRaw.assistant + visRaw.tool_result;
      if (baseSystemTokens === null) {
        baseSystemTokens = Math.max(0, ctx - visSum);
      }
      const rawEst = {
        system: baseSystemTokens + visRaw.system,
        tool_def: visRaw.tool_def,
        user: visRaw.user,
        skill: visRaw.skill,
        assistant: visRaw.assistant,
        tool_result: visRaw.tool_result,
      };
      const rawSum = Math.max(1, rawEst.system + rawEst.tool_def + rawEst.user + rawEst.skill + rawEst.assistant + rawEst.tool_result);
      const scale = ctx / rawSum;
      const cats = {
        system: Math.round(rawEst.system * scale),
        tool_def: Math.round(rawEst.tool_def * scale),
        user: Math.round(rawEst.user * scale),
        skill: Math.round(rawEst.skill * scale),
        assistant: Math.round(rawEst.assistant * scale),
        tool_result: 0,
      };
      cats.tool_result = Math.max(0, ctx - cats.system - cats.tool_def - cats.user - cats.skill - cats.assistant);
      const effTurnNum = Math.max(1, curUserTurnNum);
      if (effTurnNum !== lastSeenTurnNumForDiff) {
        if (lastSeenTurnNumForDiff > 0) prevTurnEndCats = prevCats;
        lastSeenTurnNumForDiff = effTurnNum;
      }
      const deltaCats = {
        system: Math.max(0, cats.system - prevCats.system),
        tool_def: Math.max(0, cats.tool_def - prevCats.tool_def),
        user: Math.max(0, cats.user - prevCats.user),
        skill: Math.max(0, cats.skill - prevCats.skill),
        assistant: Math.max(0, cats.assistant - prevCats.assistant),
        tool_result: Math.max(0, cats.tool_result - prevCats.tool_result),
      };
      const signedStepDeltaCats = {
        system: cats.system - prevCats.system,
        tool_def: cats.tool_def - prevCats.tool_def,
        user: cats.user - prevCats.user,
        skill: cats.skill - prevCats.skill,
        assistant: cats.assistant - prevCats.assistant,
        tool_result: cats.tool_result - prevCats.tool_result,
      };
      const signedTurnDeltaCats = {
        system: cats.system - prevTurnEndCats.system,
        tool_def: cats.tool_def - prevTurnEndCats.tool_def,
        user: cats.user - prevTurnEndCats.user,
        skill: cats.skill - prevTurnEndCats.skill,
        assistant: cats.assistant - prevTurnEndCats.assistant,
        tool_result: cats.tool_result - prevTurnEndCats.tool_result,
      };
      prevCats = cats;

      allTurns.push({
        step_index: stepIndex,
        turn_num: effTurnNum,
        step_in_turn: Math.max(1, stepInTurn),
        dur_s: Math.round(stepDur * 10) / 10,
        input_tokens: inp,
        cache_read_tokens: cache,
        output_tokens: out,
        total: ctx,
        delta,
        cats,
        delta_cats: deltaCats,
        step_diff_cats: signedStepDeltaCats,
        turn_diff_cats: signedTurnDeltaCats,
        compaction_saved: compactionSaved,
        cache_hit_rate: Math.round(hitRate * 10000) / 10000,
        tps: Math.round(tps * 10) / 10,
        compacted: isCompact,
        had_error: pendingError,
        model: mName,
        model_switched: modelSwitched,
        user_prompt: lastUserPrompt.slice(0, 160),
        in_tools: pendingInTools.slice(-6),
        tools_called: calledThisStep.slice(0, 8),
        response_preview: collapseWs(contentStr, 180),
        thinking_preview: collapseWs(thinkStr, 180),
        ts,
      });
      pendingInTools = [];
      pendingError = false;
    }

    if (clen > 80 && stepType !== 'SYSTEM_MESSAGE') {
      const cleaned = stripToolHeader(contentStr, lastToolCall);
      if (cleaned) {
        allSteps.push({
          step_index: stepIndex,
          label: stepType === 'GENERIC' ? lastToolName : stepType,
          approx_tokens: Math.floor(clen / 4),
          preview: cleaned.slice(0, 88),
        });
      }
    }
  }

  const scopedTurns = viewMode === 'window' && lastCompactionIdx > 0 ? allTurns.slice(lastCompactionIdx) : allTurns;
  const minStepIdx = scopedTurns.length ? scopedTurns[0].step_index : 0;
  const scopedSteps = viewMode === 'window' && lastCompactionIdx > 0 ? allSteps.filter((s) => s.step_index >= minStepIdx) : allSteps;

  let totalIn = 0, totalCache = 0, totalOut = 0, totalCostUsd = 0, totalSavingsUsd = 0;
  const validTps = [];
  for (const t of scopedTurns) {
    totalIn += t.input_tokens;
    totalCache += t.cache_read_tokens;
    totalOut += t.output_tokens;
    if (t.tps > 0) validTps.push(t.tps);
  }

  const latestTurn = scopedTurns.length ? scopedTurns[scopedTurns.length - 1] : null;
  const activeCtx = latestTurn ? latestTurn.total : 0;
  const denom = totalIn + totalCache;
  const avgCache = denom > 0 ? totalCache / denom : 0;
  const latestCache = latestTurn ? latestTurn.cache_hit_rate : 0;
  const avgTps = validTps.length ? validTps.reduce((a, b) => a + b, 0) / validTps.length : 0;
  const peakTps = validTps.length ? Math.max(...validTps) : 0;
  const latestTps = validTps.length ? validTps[validTps.length - 1] : 0;

  let avgDelta = 0;
  if (scopedTurns.length >= 2) {
    const recent = scopedTurns.slice(-8);
    const deltas = [];
    for (let i = 1; i < recent.length; i++) {
      const d = recent[i].total - recent[i - 1].total;
      if (d > 0) deltas.push(d);
    }
    if (deltas.length) avgDelta = Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length);
  }

  const warn80 = Math.floor(targetLimit * 0.8);
  let turnsRem = null;
  if (activeCtx >= warn80 && activeCtx > 0) turnsRem = 0;
  else if (avgDelta > 0) turnsRem = Math.max(1, Math.floor((warn80 - activeCtx) / avgDelta));

  const rawTotal = Math.max(1, userChars + modelChars + toolChars + sysChars + thinkChars);
  const userTok = Math.round((activeCtx * userChars) / rawTotal);
  const modelTok = Math.round((activeCtx * modelChars) / rawTotal);
  const toolTok = Math.round((activeCtx * toolChars) / rawTotal);
  const sysTok = Math.round((activeCtx * sysChars) / rawTotal);
  const thinkTok = Math.max(0, activeCtx - userTok - modelTok - toolTok - sysTok);
  const remTok = Math.max(0, targetLimit - activeCtx);

  const breakdown = [
    { key: 'tools', label: '工具与输出', color: '#38bdf8', tokens: toolTok },
    { key: 'model', label: '模型回复', color: '#4ade80', tokens: modelTok },
    { key: 'thinking', label: '推理思考', color: '#a78bfa', tokens: thinkTok },
    { key: 'user', label: '用户输入', color: '#facc15', tokens: userTok },
    { key: 'system', label: '系统提示', color: '#f97316', tokens: sysTok },
    { key: 'remaining', label: '剩余空间', color: 'rgba(148,163,184,0.16)', tokens: remTok },
  ];

  const costUsd = viewMode === 'full' ? totalTurnCostUsd : scopedTurns.reduce((acc, t) => acc + estimateCostUsd(t.input_tokens, t.cache_read_tokens, t.output_tokens, t.model), 0);
  const cacheSavingsUsd = (viewMode === 'full' ? allTurns : scopedTurns).reduce(
    (acc, t) => acc + estimateCacheSavingsUsd(t.cache_read_tokens, t.model),
    0,
  );
  const cacheSavingsPct = (costUsd + cacheSavingsUsd) > 1e-6
    ? Math.round((cacheSavingsUsd / (costUsd + cacheSavingsUsd)) * 1000) / 10
    : 0;
  const modelList = Array.from(modelStats.entries())
    .sort((a, b) => b[1].turns - a[1].turns)
    .slice(0, 6)
    .map(([name, ms]) => {
      const d = ms.input + ms.cache;
      return {
        name,
        turns: ms.turns,
        cache_hit_rate: d > 0 ? Math.round((ms.cache / d) * 10000) / 10000 : 0,
        avg_tps: ms.tpsCnt > 0 ? Math.round((ms.tpsSum / ms.tpsCnt) * 10) / 10 : 0,
      };
    });

  const toolList = Array.from(toolCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const heaviest = scopedSteps.slice().sort((a, b) => b.approx_tokens - a.approx_tokens).slice(0, 8);

  // Assemble rich categorized context browser (system baseline + tools + skills + user + assistant + tool_result)
  const latestCats = latestTurn?.cats || { system: 0, tool_def: 0, user: 0, skill: 0, assistant: 0, tool_result: 0 };
  const latestDeltaCats = latestTurn?.delta_cats || { system: 0, tool_def: 0, user: 0, skill: 0, assistant: 0, tool_result: 0 };

  // Prepend baseline system prompt item into `system` bucket
  if ((baseSystemTokens || 0) > 0) {
    browserCats.system.count += 1;
    browserCats.system.items.unshift({
      id: 'sys-baseline',
      title: 'Antigravity 系统提示词与内置工具声明（宿主基线）',
      meta: `T1 S1 · 宿主隐式基线`,
      turn_num: 1,
      step_idx: 1,
      tokens: baseSystemTokens,
      lines: 1,
      count: 1,
      content: `Antigravity 宿主在首轮请求中自动注入的系统提示词、安全规则与内置工具 Schema 基线。\n\n估算基线体积：约 ${baseSystemTokens.toLocaleString()} tokens（由首轮 API 实际 input+cache 总量扣除可见对话与工具内容推算）。\n注：Antigravity 本地日志不落盘原始系统提示词明文，显式 SYSTEM_MESSAGE 与上下文压缩摘要将列于下方。`,
      ts: allTurns[0]?.ts || null,
    });
  }

  // Populate `tool_def` items grouped by tool name (supports sort by size / count / name)
  const toolDefItems = Array.from(toolDefAgg.values())
    .sort((a, b) => b.chars - a.chars)
    .map((td) => {
      const joined = td.samples.slice().reverse().join('\n\n---\n\n');
      return {
        id: td.id,
        title: td.title,
        meta: `×${td.count} 次 · T${td.lastTurn} S${td.lastStep}`,
        turn_num: td.lastTurn,
        step_idx: td.lastStep,
        tokens: Math.max(1, Math.round(td.chars / 4)),
        lines: countLines(joined),
        count: td.count,
        content: joined.slice(0, 8000),
        ts: td.ts,
      };
    });
  browserCats.tool_def.count = toolDefItems.length;
  browserCats.tool_def.items = toolDefItems;

  const browserOrder = ['system', 'tool_def', 'user', 'skill', 'assistant', 'tool_result'];
  const browserCategories = browserOrder.map((k) => {
    const b = browserCats[k];
    const tok = Number(latestCats[k] || 0);
    const dTok = Number(latestDeltaCats[k] || 0);
    const pct = activeCtx > 0 ? Math.round((tok / activeCtx) * 1000) / 10 : 0;
    const items = k === 'tool_def' ? b.items : b.items.slice().reverse();
    return {
      key: b.key,
      label: b.label,
      color: b.color,
      count: b.count,
      approx_tokens: tok,
      delta_tokens: dTok,
      pct,
      items,
    };
  });

  const report = {
    available: true,
    view_mode: viewMode,
    target_limit: targetLimit,
    active_context_tokens: activeCtx,
    usage_pct: targetLimit > 0 ? Math.round((activeCtx / targetLimit) * 1000) / 10 : 0,
    latest_cache_read_tokens: latestTurn ? latestTurn.cache_read_tokens : 0,
    latest_new_input_tokens: latestTurn ? latestTurn.input_tokens : 0,
    total_input_tokens: totalIn,
    total_cache_read_tokens: totalCache,
    total_output_tokens: totalOut,
    cumulative_tokens: totalIn + totalCache + totalOut,
    avg_cache_hit_rate: Math.round(avgCache * 10000) / 10000,
    latest_cache_hit_rate: Math.round(latestCache * 10000) / 10000,
    cache_drop_count: cacheDropCount,
    cache_drop_events: (viewMode === 'window' && lastCompactionIdx > 0
      ? cacheDropEvents.filter((e) => e.turn_idx >= lastCompactionIdx)
      : cacheDropEvents
    ).slice(-30).reverse(),
    estimated_cost_usd: Math.round(costUsd * 1000) / 1000,
    estimated_cache_savings_usd: Math.round(cacheSavingsUsd * 1000) / 1000,
    cache_savings_pct: cacheSavingsPct,
    avg_tps: Math.round(avgTps * 10) / 10,
    peak_tps: Math.round(peakTps * 10) / 10,
    latest_tps: Math.round(latestTps * 10) / 10,
    model_duration_sec: Math.round(modelDurSec),
    tool_duration_sec: Math.round(toolDurSec),
    avg_delta_per_turn: avgDelta,
    turns_remaining_to_80: turnsRem,
    compaction_count: compactionCount,
    user_input_count: userInputCount,
    tool_call_total: toolCallTotal,
    last_user_prompt: lastUserPrompt,
    model: lastModel,
    model_counts: modelList,
    tool_counts: toolList,
    breakdown,
    turns: scopedTurns,
    heaviest_steps: heaviest,
    browser_categories: browserCategories,
  };
  lruSet(transcriptCache, tCacheKey, report, MAX_TRANSCRIPT_CACHE);
  return { ...report };
}

// ---------- Single-Pass SQLite Aggregator (Commands, Files, Skills, Fleet, 3-Level User Turns, Browser) ----------
function buildCompactDiffHunks(argsDict, op) {
  if (!argsDict || (op !== 'edit' && op !== 'write')) return [];
  const capLine = (l) => (l.length > 200 ? `${l.slice(0, 199)}…` : l);
  const splitLines = (s) => (s ? String(s).replace(/\r\n/g, '\n').split('\n') : []);

  if (op === 'write') {
    const raw = String(argsDict.Content || argsDict.CodeContent || '');
    if (!raw.trim()) return [];
    const lines = splitLines(raw);
    return [{
      context_before: [],
      old_lines: [],
      new_lines: lines.slice(0, 10).map(capLine),
      context_after: [],
      old_total: 0,
      new_total: lines.length,
      truncated: lines.length > 10,
    }];
  }

  const pairs = [];
  if (Array.isArray(argsDict.Edits)) {
    for (const ed of argsDict.Edits) {
      if (ed && typeof ed === 'object') {
        pairs.push([String(ed.Target || ''), String(ed.Replacement || '')]);
      }
    }
  } else if (Array.isArray(argsDict.ReplacementChunks)) {
    for (const ch of argsDict.ReplacementChunks) {
      if (ch && typeof ch === 'object') {
        pairs.push([String(ch.TargetContent || ''), String(ch.ReplacementContent || '')]);
      }
    }
  } else {
    const t = String(argsDict.Target || argsDict.TargetContent || '');
    const r = String(argsDict.Replacement || argsDict.ReplacementContent || '');
    if (t || r) pairs.push([t, r]);
  }

  const hunks = [];
  for (const [oldRaw, newRaw] of pairs.slice(0, 3)) {
    const oldL = splitLines(oldRaw);
    const newL = splitLines(newRaw);
    let prefix = 0;
    while (prefix < oldL.length && prefix < newL.length && oldL[prefix] === newL[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < oldL.length - prefix &&
      suffix < newL.length - prefix &&
      oldL[oldL.length - 1 - suffix] === newL[newL.length - 1 - suffix]
    ) suffix++;
    const leadCtx = prefix > 0 ? [oldL[prefix - 1]] : [];
    const tailCtx = suffix > 0 ? [oldL[oldL.length - suffix]] : [];
    const oldMid = oldL.slice(prefix, oldL.length - suffix);
    const newMid = newL.slice(prefix, newL.length - suffix);
    const maxPerSide = 8;
    hunks.push({
      context_before: leadCtx.map(capLine),
      old_lines: oldMid.slice(0, maxPerSide).map(capLine),
      new_lines: newMid.slice(0, maxPerSide).map(capLine),
      context_after: tailCtx.map(capLine),
      old_total: oldMid.length,
      new_total: newMid.length,
      truncated: oldMid.length > maxPerSide || newMid.length > maxPerSide,
    });
  }
  return hunks;
}

function analyzeSessionDb(sconn, ctxReport) {
  const commands = [];
  const programCounts = new Map();
  const skillCounts = new Map();
  const skillSteps = [];
  const fleetEvents = [];
  let fleetTasks = [];
  const filesMap = new Map();
  const fileTotals = { read: 0, edit: 0, write: 0, search: 0, added_lines: 0, removed_lines: 0 };
  const compactions = [];

  const turnByStep = new Map();
  for (const t of ctxReport.turns || []) turnByStep.set(Number(t.step_index), t);

  const userTurns = [];
  let curTurn = null;
  let totalWaitS = 0, totalGenS = 0, totalToolS = 0, totalRetryS = 0;
  let timelineSegs = [];

  const browserBuckets = {
    user: { key: 'user', label: '用户消息', color: '#facc15', count: 0, chars: 0, items: [] },
    model: { key: 'model', label: '助手消息与思考', color: '#4ade80', count: 0, chars: 0, items: [] },
    tool: { key: 'tool', label: '工具调用与结果', color: '#38bdf8', count: 0, chars: 0, items: [] },
    error: { key: 'error', label: '失败重试事件', color: '#f87171', count: 0, chars: 0, items: [] },
    system: { key: 'system', label: '系统与压缩事件', color: '#a78bfa', count: 0, chars: 0, items: [] },
  };

  const startTurn = (idx, ts, triggerText) => {
    const tObj = {
      turn_num: userTurns.length + 1,
      start_idx: idx,
      end_idx: idx,
      created_ts: ts,
      trigger: collapseWs(triggerText, 120) || '用户输入',
      retry_count: 0,
      failed_tools: 0,
      toolCounter: new Map(),
      output_chars: 0,
      context_tokens: 0,
      output_tokens: 0,
      cache_hit_rate: 0,
      ttftList: [],
      wait_s: 0,
      gen_s: 0,
      model_s: 0,
      tool_s: 0,
      retry_s: 0,
      reply_preview: '',
      compacted: false,
      substeps: [],
      pendingRetries: [],
      curSub: null,
    };
    userTurns.push(tObj);
    return tObj;
  };

  let prevErrTs = null;
  const stmt = sconn.prepare('SELECT idx, step_type, step_payload, error_details FROM steps ORDER BY idx ASC');
  for (const row of stmt.iterate()) {
    const idx = row.idx;
    const stype = row.step_type;
    const payload = row.step_payload;
    if (!(payload instanceof Uint8Array)) continue;
    const root = parseProto(payload);
    if (!root) continue;
    const f5 = getSub(root, 5);
    const [t1, , , ttftS, durS] = extractPreciseTiming(f5);
    const tsSec = t1 ? Math.floor(t1) : null;
    const [, , intDurS] = extractTimestamps(f5);

    if (stype === 14) {
      const u = parseUserStep(root);
      curTurn = startTurn(idx, tsSec, u.summary);
      const b = browserBuckets.user;
      b.count++;
      b.chars += (u.detail || u.summary).length;
      if (b.items.length < 25) b.items.push({ idx, preview: u.summary, tokens: Math.max(1, Math.floor((u.detail || u.summary).length / 4)) });
      continue;
    }

    if (!curTurn) curTurn = startTurn(idx, tsSec, '会话初始轮');
    curTurn.end_idx = idx;

    if (stype === 15) {
      const m = parseModelStep(root);
      const genS = durS >= ttftS ? Math.max(0, durS - ttftS) : 0;
      totalWaitS += ttftS;
      totalGenS += genS;
      curTurn.wait_s += ttftS;
      curTurn.gen_s += genS;
      curTurn.model_s += durS;
      if (ttftS > 0) {
        curTurn.ttftList.push(ttftS);
        timelineSegs.push(['wait', Math.round(ttftS * 10) / 10]);
      }
      if (genS > 0) timelineSegs.push(['gen', Math.round(genS * 10) / 10]);
      if (m.fullReply) {
        curTurn.reply_preview = collapseWs(m.fullReply, 100);
        curTurn.output_chars += m.fullReply.length;
      }

      const tr = turnByStep.get(idx);
      const sCtx = tr ? Number(tr.total || 0) : 0;
      const sOut = tr ? Number(tr.output_tokens || 0) : 0;
      const sHit = tr ? Number(tr.cache_hit_rate || 0) : 0;
      if (tr) {
        curTurn.context_tokens = Math.max(curTurn.context_tokens, sCtx);
        curTurn.output_tokens += sOut;
        curTurn.cache_hit_rate = sHit;
      }

      const pendErrs = curTurn.pendingRetries;
      curTurn.pendingRetries = [];
      const pendRetryS = pendErrs.reduce((a, x) => a + x.dur_s, 0);
      const genForTps = genS > 0.2 ? genS : Math.max(0.5, durS);
      const subTps = sOut >= 5 ? Math.min(450, sOut / Math.max(0.2, genForTps)) : 0;
      const sub = {
        sub_num: curTurn.substeps.length + 1,
        step_idx: idx,
        ts_ms: t1 ? Math.round(t1 * 1000) : null,
        context_tokens: sCtx,
        output_tokens: sOut,
        cache_hit_rate: Math.round(sHit * 10000) / 10000,
        ttft_s: ttftS,
        wait_s: ttftS,
        gen_s: Math.round(genS * 100) / 100,
        model_s: durS,
        tps: Math.round(subTps * 10) / 10,
        tool_s: 0,
        retry_s: Math.round(pendRetryS * 100) / 100,
        retry_count: pendErrs.length,
        action_summary: m.fullReply ? `回答：${collapseWs(m.fullReply, 80)}` : m.summary.slice(0, 90),
        reply_chars: m.fullReply.length,
        reply_text: m.fullReply.slice(0, 4000),
        thought_text: m.fullThought.slice(0, 2500),
        tools: [],
        errors: pendErrs.map((x) => x.msg),
      };
      curTurn.substeps.push(sub);
      curTurn.curSub = sub;

      const b = browserBuckets.model;
      b.count++;
      b.chars += (m.detail || m.summary).length;
      if (b.items.length < 25 && m.summary) b.items.push({ idx, preview: m.summary, tokens: Math.max(1, Math.floor((m.detail || m.summary).length / 4)) });
    } else if (stype === 132) {
      const [toolName, argsDict, exitCode] = extractToolCallRaw(root, f5);
      const tp = parseToolStep(root, f5);
      const label = toolName || 'tool';
      curTurn.toolCounter.set(label, (curTurn.toolCounter.get(label) || 0) + 1);
      if (exitCode !== null && exitCode !== 0) curTurn.failed_tools++;
      const tDur = durS > 0 ? durS : 0.05;
      totalToolS += tDur;
      curTurn.tool_s += tDur;
      if (tDur >= 0.5) timelineSegs.push(['tool', Math.round(tDur * 10) / 10]);
      const outApprox = Math.min(80_000, Math.max(20, Math.floor(payload.length / 2)));
      curTurn.output_chars += outApprox;

      const sub = curTurn.curSub;
      if (sub) {
        sub.tool_s = Math.round((sub.tool_s + tDur) * 100) / 100;
        sub.tools.push({
          idx,
          name: label,
          summary: tp.summary.slice(0, 140),
          command: tp.command.slice(0, 500),
          exit_code: exitCode,
          dur_s: Math.round(tDur * 100) / 100,
        });
        if (!sub.reply_text && sub.tools.length === 1) sub.action_summary = tp.summary.slice(0, 100);
        else if (!sub.reply_text && sub.tools.length > 1) sub.action_summary = `${sub.tools[0].summary.slice(0, 68)} (+${sub.tools.length - 1} 项)`;
      }

      const b = browserBuckets.tool;
      b.count++;
      b.chars += outApprox;
      if (b.items.length < 25) b.items.push({ idx, preview: tp.summary, tokens: Math.max(1, Math.floor(outApprox / 4)) });

      // Update steps snapshot for Fleet Tasks
      if (toolName === 'update_steps' && Array.isArray(argsDict.steps)) {
        const parsedTasks = [];
        argsDict.steps.forEach((stObj, ti) => {
          if (stObj && stObj.title) {
            parsedTasks.push({
              id: `step-${ti + 1}`,
              title: String(stObj.title),
              status: String(stObj.status || 'pending'),
              owner: '主会话',
              idx,
              created_ts: tsSec,
            });
          }
        });
        if (parsedTasks.length) fleetTasks = parsedTasks;
      }

      if (['invoke_subagent', 'send_message', 'swarm', 'manage_subagents', 'run_workflow'].includes(toolName)) {
        const role = String(argsDict.Role || argsDict.name || argsDict.Recipient || argsDict.TypeName || toolName);
        const body = String(argsDict.Prompt || argsDict.Message || argsDict.brief || argsDict.Description || argsDict.Action || argsDict.action || '');
        fleetEvents.push({
          idx,
          kind: toolName === 'send_message' ? 'message' : 'delegation',
          tool: toolName,
          actor: role.slice(0, 60),
          summary: collapseWs(body, 200) || toolName,
          created_ts: tsSec,
          duration_s: intDurS,
        });
      }

      const cmdLine = String(argsDict.CommandLine || argsDict.command || '').trim();
      if (cmdLine) {
        const prog = extractProgramName(cmdLine);
        programCounts.set(prog, (programCounts.get(prog) || 0) + 1);
        commands.push({
          idx,
          program: prog,
          summary: String(argsDict.toolSummary || '').trim(),
          command: cmdLine.slice(0, 1500),
          exit_code: exitCode,
          duration_s: intDurS,
          created_ts: tsSec,
        });
        continue;
      }

      const filePath = String(
        argsDict.Path || argsDict.AbsolutePath || argsDict.TargetFile || argsDict.SearchPath || argsDict.DirectoryPath || argsDict.SearchDirectory || '',
      ).trim();
      if (filePath) {
        const tlow = toolName.toLowerCase();
        const sk = extractSkillName(filePath);
        if (sk && (tlow.includes('read') || tlow.includes('view'))) {
          skillCounts.set(sk, (skillCounts.get(sk) || 0) + 1);
          skillSteps.push({ idx, skill: sk, created_ts: tsSec });
        }

        let op = null;
        let added = 0;
        let removed = 0;
        if (tlow.includes('read') || tlow.includes('view')) op = 'read';
        else if (tlow.includes('edit') || tlow.includes('replace')) {
          op = 'edit';
          if (Array.isArray(argsDict.Edits)) {
            for (const ed of argsDict.Edits) {
              if (ed && typeof ed === 'object') {
                removed += countLines(String(ed.Target || ''));
                added += countLines(String(ed.Replacement || ''));
              }
            }
          } else {
            removed += countLines(String(argsDict.Target || argsDict.TargetContent || ''));
            added += countLines(String(argsDict.Replacement || argsDict.ReplacementContent || ''));
          }
        } else if (tlow.includes('write')) {
          op = 'write';
          added += countLines(String(argsDict.Content || argsDict.CodeContent || ''));
        } else if (tlow.includes('grep') || tlow.includes('find') || tlow.includes('search') || tlow.includes('list')) {
          op = 'search';
        }

        if (op) {
          fileTotals[op]++;
          fileTotals.added_lines += added;
          fileTotals.removed_lines += removed;
          let rec = filesMap.get(filePath);
          if (!rec) {
            rec = {
              path: filePath,
              short_path: shortPath(filePath),
              basename: baseNameCross(filePath) || filePath,
              read: 0,
              edit: 0,
              write: 0,
              search: 0,
              added_lines: 0,
              removed_lines: 0,
              last_idx: idx,
              last_ts: tsSec,
              events: [],
            };
            filesMap.set(filePath, rec);
          }
          rec[op]++;
          rec.added_lines += added;
          rec.removed_lines += removed;
          rec.last_idx = idx;
          rec.last_ts = tsSec;
          const lineHint = (argsDict.StartLine || argsDict.EndLine)
            ? ` (L${argsDict.StartLine || 1}-${argsDict.EndLine || 'EOF'})`
            : (Array.isArray(argsDict.Edits) ? ` (${argsDict.Edits.length} 处替换)` : '');
          const diffHunks = buildCompactDiffHunks(argsDict, op);
          rec.events.push({
            idx,
            op,
            tool: toolName,
            summary: collapseWs(`${toolName}: ${rec.basename}${lineHint}`, 140),
            added_lines: added,
            removed_lines: removed,
            created_ts: tsSec,
            duration_s: Math.round(durS * 100) / 100,
            diff_hunks: diffHunks,
          });
          if (rec.events.length > 50) rec.events.shift();
        }
      }
    } else if (stype === 17) {
      const e = parseErrorStep(root, row.error_details);
      curTurn.retry_count++;
      let rDur = durS;
      if (rDur <= 0) {
        const mMin = /\((\d+)m(\d+)s\)/.exec(e.summary);
        if (mMin) rDur = parseInt(mMin[1], 10) * 60 + parseInt(mMin[2], 10);
        else if (prevErrTs && tsSec && tsSec > prevErrTs && tsSec - prevErrTs <= 650) rDur = tsSec - prevErrTs;
        else rDur = 5;
      }
      prevErrTs = tsSec;
      totalRetryS += rDur;
      curTurn.retry_s += rDur;
      curTurn.pendingRetries.push({ idx, dur_s: rDur, msg: e.summary.slice(0, 240) });
      timelineSegs.push(['retry', Math.round(rDur * 10) / 10]);

      const b = browserBuckets.error;
      b.count++;
      b.chars += e.summary.length;
      if (b.items.length < 25) b.items.push({ idx, preview: e.summary, tokens: Math.max(1, Math.floor(e.summary.length / 4)) });
    } else if (stype === 23 || stype === 101) {
      if (stype === 23) {
        curTurn.compacted = true;
        const f30 = getSub(root, 30);
        const s = f30 ? (getStr(f30, 5) || '').trim() : '';
        compactions.push({ idx, created_ts: tsSec, preview: collapseWs(s, 140) || '上下文摘要压缩' });
      } else {
        const sysInfo = parseSystemStep(root);
        fleetEvents.push({
          idx,
          kind: 'task',
          tool: 'system_event',
          actor: '后台任务 / 系统',
          summary: sysInfo.summary,
          created_ts: tsSec,
          duration_s: intDurS,
        });
      }
      const sInfo = stype === 23 ? parseOtherStep(23, root) : parseSystemStep(root);
      const b = browserBuckets.system;
      b.count++;
      b.chars += sInfo.summary.length;
      if (b.items.length < 25) b.items.push({ idx, preview: sInfo.summary, tokens: Math.max(1, Math.floor(sInfo.summary.length / 4)) });
    }
  }

  commands.reverse();
  fleetEvents.reverse();

  const okCmds = commands.filter((c) => c.exit_code === 0).length;
  const errCmds = commands.filter((c) => c.exit_code !== null && c.exit_code !== 0).length;
  const cmdDur = commands.reduce((a, c) => a + (c.duration_s || 0), 0);
  const filesList = Array.from(filesMap.values()).map((rec) => ({
    ...rec,
    events: (rec.events || []).slice().reverse(),
  })).sort((a, b) => {
    const am = a.edit + a.write > 0 ? 1 : 0;
    const bm = b.edit + b.write > 0 ? 1 : 0;
    return bm !== am ? bm - am : b.last_idx - a.last_idx;
  });

  const finalTurns = userTurns.map((ut) => {
    let cursor = 0;
    const turnStartTs = Number(ut.created_ts || 0);
    for (const sb of ut.substeps) {
      sb.total_s = Math.round((sb.model_s + sb.tool_s + sb.retry_s) * 100) / 100;
      const dur = Math.max(0.05, sb.total_s);
      let off = cursor;
      if (turnStartTs > 0 && sb.created_ts > 0 && sb.created_ts >= turnStartTs) {
        const rel = sb.created_ts - turnStartTs;
        if (rel > cursor && rel - cursor <= 180) off = rel;
      }
      sb.offset_s = Math.round(off * 100) / 100;
      sb.end_s = Math.round((off + dur) * 100) / 100;
      cursor = sb.end_s;
    }
    const totS = ut.model_s + ut.tool_s + ut.retry_s;
    const spanS = Math.max(totS, cursor);
    const avgTtft = ut.ttftList.length ? ut.ttftList.reduce((a, b) => a + b, 0) / ut.ttftList.length : 0;
    const genForTps = ut.gen_s > 0.2 ? ut.gen_s : Math.max(0.5, ut.model_s);
    const tps = ut.output_tokens >= 10 && genForTps > 0 ? Math.min(450, ut.output_tokens / genForTps) : 0;
    return {
      turn_num: ut.turn_num,
      start_idx: ut.start_idx,
      end_idx: ut.end_idx,
      created_ts: ut.created_ts,
      trigger: ut.trigger,
      retry_count: ut.retry_count,
      failed_tools: ut.failed_tools,
      tools: Array.from(ut.toolCounter.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6),
      tool_types_count: ut.toolCounter.size,
      output_chars: ut.output_chars,
      context_tokens: ut.context_tokens,
      output_tokens: ut.output_tokens,
      cache_hit_rate: Math.round(ut.cache_hit_rate * 10000) / 10000,
      ttft_s: Math.round(avgTtft * 100) / 100,
      wait_s: Math.round(ut.wait_s * 100) / 100,
      gen_s: Math.round(ut.gen_s * 100) / 100,
      model_s: Math.round(ut.model_s * 100) / 100,
      tps: Math.round(tps * 10) / 10,
      tool_s: Math.round(ut.tool_s * 100) / 100,
      retry_s: Math.round(ut.retry_s * 100) / 100,
      total_s: Math.round(totS * 100) / 100,
      span_s: Math.round(spanS * 100) / 100,
      reply_preview: ut.reply_preview,
      compacted: ut.compacted,
      substeps: ut.substeps.slice(-40),
    };
  });

  if (timelineSegs.length > 80) {
    const stepSz = timelineSegs.length / 80;
    const compressed = [];
    for (let i = 0; i < 80; i++) {
      const chunk = timelineSegs.slice(Math.floor(i * stepSz), Math.floor((i + 1) * stepSz));
      if (!chunk.length) continue;
      const byK = new Map();
      let sum = 0;
      for (const [k, v] of chunk) {
        byK.set(k, (byK.get(k) || 0) + v);
        sum += v;
      }
      const domK = Array.from(byK.entries()).sort((a, b) => b[1] - a[1])[0][0];
      compressed.push([domK, Math.round(sum * 10) / 10]);
    }
    timelineSegs = compressed;
  }

  const activeCtx = Number(ctxReport.active_context_tokens || 0);
  const totChars = Math.max(1, Object.values(browserBuckets).reduce((a, b) => a + b.chars, 0));
  const browserList = ['system', 'user', 'model', 'tool', 'error'].map((k) => {
    const b = browserBuckets[k];
    const estTok = activeCtx > 0 ? Math.round((activeCtx * b.chars) / totChars) : Math.floor(b.chars / 4);
    const pct = activeCtx > 0 ? Math.round((estTok / activeCtx) * 1000) / 10 : 0;
    return {
      key: b.key,
      label: b.label,
      color: b.color,
      count: b.count,
      approx_tokens: estTok,
      pct,
      items: b.items.slice().reverse(),
    };
  });

  return {
    commands: {
      total: commands.length,
      succeeded: okCmds,
      failed: errCmds,
      total_duration_s: cmdDur,
      programs: Array.from(programCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20),
      items: commands,
    },
    files: {
      totals: fileTotals,
      unique_files: filesList.length,
      items: filesList,
    },
    skills: Array.from(skillCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20),
    skill_steps: skillSteps,
    fleet_events: fleetEvents,
    fleet_tasks: fleetTasks,
    retry_duration_sec: Math.round(totalRetryS),
    compactions,
    user_turns: finalTurns,
    timing_summary: {
      wait_s: Math.round(totalWaitS * 10) / 10,
      gen_s: Math.round(totalGenS * 10) / 10,
      tool_s: Math.round(totalToolS * 10) / 10,
      retry_s: Math.round(totalRetryS * 10) / 10,
      total_s: Math.round((totalWaitS + totalGenS + totalToolS + totalRetryS) * 10) / 10,
      segments: timelineSegs,
    },
    context_browser: browserList,
  };
}

// ---------- Fleet Parent/Children Query ----------
function queryFleet(conn, conversationId) {
  if (!conversationId) return { parent: null, children: [], events: [], tasks: [] };

  const fetchSummary = (cid) => {
    const r = conn
      .prepare(
        `SELECT conversation_id, title, preview, step_count, last_modified_time, status, parent_conversation_id, nesting_depth
         FROM conversation_summaries WHERE conversation_id = ? LIMIT 1`,
      )
      .get(cid);
    if (!r) return null;
    const st = String(r.status || '');
    return {
      conversation_id: r.conversation_id,
      title: String(r.title || '').trim() || String(r.preview || '').trim() || r.conversation_id.slice(0, 8),
      step_count: Number(r.step_count || 0),
      last_modified_time: String(r.last_modified_time || ''),
      status: st,
      is_running: st.toUpperCase().includes('RUNNING'),
      parent_conversation_id: r.parent_conversation_id || '',
      nesting_depth: Number(r.nesting_depth || 0),
    };
  };

  const enrichMember = (item) => {
    if (!item) return null;
    const tp = findTranscriptPath(item.conversation_id);
    if (tp) {
      const tr = analyzeTranscript(tp, 'window', 512_000);
      item.active_context_tokens = tr.active_context_tokens;
      item.usage_pct = tr.usage_pct;
      item.cache_hit_rate = tr.avg_cache_hit_rate;
      item.model = tr.model;
    } else {
      item.active_context_tokens = 0;
      item.usage_pct = 0;
      item.cache_hit_rate = 0;
      item.model = '';
    }
    const dbp = path.join(CONVERSATIONS_DIR, `${item.conversation_id}.db`);
    let failC = 0;
    if (fs.existsSync(dbp)) {
      try {
        failC = withRoDb(dbp, (sc) => Number(sc.prepare('SELECT COUNT(*) AS c FROM steps WHERE step_type = 17').get()?.c || 0));
      } catch {}
    }
    item.failure_count = failC;
    return item;
  };

  const curMeta = fetchSummary(conversationId);
  let parentId = curMeta ? curMeta.parent_conversation_id : '';
  if (!parentId) {
    try {
      const pr = conn.prepare('SELECT parent_id FROM conversation_parents WHERE conversation_id = ? LIMIT 1').get(conversationId);
      if (pr && pr.parent_id) parentId = pr.parent_id;
    } catch {}
  }

  let parent = null;
  if (parentId) {
    parent = enrichMember(
      fetchSummary(parentId) || { conversation_id: parentId, title: parentId.slice(0, 8), step_count: 0, is_running: false },
    );
  }

  const childIds = new Set();
  for (const r of conn
    .prepare('SELECT conversation_id FROM conversation_summaries WHERE parent_conversation_id = ? ORDER BY last_modified_time DESC LIMIT 20')
    .all(conversationId)) {
    childIds.add(r.conversation_id);
  }
  try {
    for (const r of conn.prepare('SELECT conversation_id FROM conversation_parents WHERE parent_id = ? LIMIT 20').all(conversationId)) {
      childIds.add(r.conversation_id);
    }
  } catch {}

  const children = [];
  for (const cid of childIds) {
    const item = fetchSummary(cid);
    if (item) children.push(enrichMember(item));
  }
  children.sort((a, b) => Number(b.is_running) - Number(a.is_running) || b.last_modified_time.localeCompare(a.last_modified_time));
  return { parent, children, events: [], tasks: [] };
}

// ---------- Public API 1: readActivity ----------
export function readActivity({
  selectedSession = '',
  limit = 0,
  isHostDefault = false,
  viewMode = 'window',
  ctxLimit = 512_000,
} = {}) {
  const now = Date.now() / 1000;
  const result = {
    ok: true,
    active: false,
    has_running: false,
    running_count: 0,
    checked_at: now,
    checked_at_iso: formatLocalIso(now),
    sessions: [],
    session: null,
    stats: null,
    steps: [],
    context: null,
    commands: null,
    files: null,
    fleet: { parent: null, children: [], events: [], tasks: [] },
    user_turns: [],
    warning: null,
  };

  if (!fs.existsSync(SUMMARIES_DB)) {
    result.warning = '未找到 conversation_summaries.db';
    return result;
  }

  const rowToSession = (r) => {
    const st = String(r.status || '');
    return {
      conversation_id: r.conversation_id,
      title: String(r.title || '').trim() || String(r.preview || '').trim() || r.conversation_id.slice(0, 8),
      step_count: Number(r.step_count || 0),
      last_modified_time: String(r.last_modified_time || ''),
      status: st,
      is_running: st.toUpperCase().includes('RUNNING'),
      workspace_uris: r.workspace_uris || '',
    };
  };

  let runningSessions = [];
  let allSessions = [];
  let target = null;
  let fleetInfo = { parent: null, children: [], events: [], tasks: [] };

  try {
    withRoDb(SUMMARIES_DB, (conn) => {
      runningSessions = conn
        .prepare(
          `SELECT conversation_id, title, preview, step_count, last_modified_time, status, workspace_uris
           FROM conversation_summaries WHERE status LIKE '%RUNNING%' ORDER BY last_modified_time DESC LIMIT 20`,
        )
        .all()
        .map(rowToSession);

      const recentSessions = conn
        .prepare(
          `SELECT conversation_id, title, preview, step_count, last_modified_time, status, workspace_uris
           FROM conversation_summaries ORDER BY last_modified_time DESC LIMIT 100`,
        )
        .all()
        .map(rowToSession);

      let selectedRow = null;
      if (selectedSession) {
        const rSel = conn
          .prepare(
            `SELECT conversation_id, title, preview, step_count, last_modified_time, status, workspace_uris
             FROM conversation_summaries WHERE conversation_id = ? LIMIT 1`,
          )
          .get(selectedSession);
        if (rSel) selectedRow = rowToSession(rSel);
      }

      const seen = new Set();
      for (const s of [...runningSessions, ...recentSessions]) {
        if (!seen.has(s.conversation_id)) {
          seen.add(s.conversation_id);
          allSessions.push(s);
        }
      }
      if (selectedRow && !seen.has(selectedRow.conversation_id)) allSessions.push(selectedRow);

      if (selectedSession) target = allSessions.find((s) => s.conversation_id === selectedSession) || null;
      if (!target && !(selectedSession && isHostDefault)) {
        target = runningSessions[0] || allSessions[0] || null;
      }
      if (target) fleetInfo = queryFleet(conn, target.conversation_id);
    });
  } catch (err) {
    result.ok = false;
    result.warning = `读取 conversation_summaries.db 失败: ${err.message}`;
    return result;
  }

  result.sessions = allSessions;
  result.has_running = runningSessions.length > 0;
  result.running_count = runningSessions.length;
  result.fleet = fleetInfo;

  if (selectedSession && !target) {
    const candDb = path.join(CONVERSATIONS_DIR, `${selectedSession}.db`);
    if (fs.existsSync(candDb)) {
      target = {
        conversation_id: selectedSession,
        title: `当前会话 (${selectedSession.slice(0, 8)})`,
        step_count: 0,
        last_modified_time: formatLocalIso(now),
        status: 'CASCADE_RUN_STATUS_RUNNING',
        is_running: true,
        workspace_uris: '',
      };
      allSessions.unshift(target);
    } else if (isHostDefault) {
      target = {
        conversation_id: selectedSession,
        title: `新会话 (${selectedSession.slice(0, 8)})`,
        step_count: 0,
        last_modified_time: formatLocalIso(now),
        status: 'CASCADE_RUN_STATUS_IDLE',
        is_running: false,
        workspace_uris: '',
      };
      allSessions.unshift(target);
      result.active = true;
      result.session = target;
      result.stats = {
        latest_step: 0,
        total_steps: 0,
        failure_count: 0,
        silence_seconds: 0,
        db_mtime: now,
        db_mtime_iso: formatLocalIso(now),
        last_error: null,
      };
      result.context = analyzeTranscript('', viewMode, ctxLimit);
      return result;
    }
  }

  if (!target) return result;
  result.active = true;
  result.session = target;

  const tpath = findTranscriptPath(target.conversation_id);
  const ctxReport = analyzeTranscript(tpath, viewMode, ctxLimit);

  const dbPath = path.join(CONVERSATIONS_DIR, `${target.conversation_id}.db`);
  if (!fs.existsSync(dbPath)) {
    result.warning = `会话数据库尚未落盘: ${target.conversation_id}.db`;
    result.stats = {
      latest_step: target.step_count,
      total_steps: target.step_count,
      failure_count: 0,
      silence_seconds: 0,
      db_mtime: now,
      db_mtime_iso: formatLocalIso(now),
      last_error: null,
    };
    result.context = ctxReport;
    return result;
  }

  let lastMtime = now;
  try {
    lastMtime = getDbLastWriteMtime(dbPath);
  } catch {}
  const silenceSeconds = Math.max(0, Math.floor(now - lastMtime));

  const dbSig = getDbStatSig(dbPath);
  const tSig = getFileStatSig(tpath);
  const sCacheKey = `${dbPath}|${limit}|${dbSig}|${tSig}`;
  let cachedDb = sessionDbCache.get(sCacheKey);
  let cacheHit = false;

  let latestStep = 0, totalSteps = 0, failureCount = 0;
  let steps = [];
  let lastError = null;
  let agg;

  if (cachedDb) {
    cacheHit = true;
    latestStep = cachedDb.latestStep;
    totalSteps = cachedDb.totalSteps;
    failureCount = cachedDb.failureCount;
    steps = cachedDb.steps;
    lastError = cachedDb.lastError;
    agg = cachedDb.agg;
  } else {
    let stepRows = [];
    try {
      withRoDb(dbPath, (sconn) => {
        const stRow = sconn
          .prepare('SELECT COALESCE(MAX(idx), 0) AS mx, COUNT(*) AS cnt, SUM(CASE WHEN step_type = 17 THEN 1 ELSE 0 END) AS fails FROM steps')
          .get();
        latestStep = Number(stRow?.mx || 0);
        totalSteps = Number(stRow?.cnt || 0);
        failureCount = Number(stRow?.fails || 0);

        if (limit > 0) {
          stepRows = sconn
            .prepare('SELECT idx, step_type, status, step_payload, render_info, error_details FROM steps ORDER BY idx DESC LIMIT ?')
            .all(limit);
        } else {
          stepRows = sconn
            .prepare('SELECT idx, step_type, status, step_payload, render_info, error_details FROM steps ORDER BY idx DESC')
            .all();
        }
        agg = analyzeSessionDb(sconn, ctxReport);
      });
    } catch (err) {
      result.warning = `只读打开会话数据库时遇到短暂竞争，将在下次刷新重试: ${err.message}`;
      result.stats = {
        latest_step: target.step_count,
        total_steps: target.step_count,
        failure_count: 0,
        silence_seconds: silenceSeconds,
        db_mtime: lastMtime,
        db_mtime_iso: formatLocalIso(lastMtime),
        last_error: null,
      };
      result.context = ctxReport;
      return result;
    }

    stepRows.reverse();
    steps = stepRows.map(parseStepRow);

    for (let i = steps.length - 1; i >= 0; i--) {
      if (steps[i].step_type === 17) {
        lastError = { idx: steps[i].idx, summary: steps[i].summary, created_ts: steps[i].created_ts };
        break;
      }
    }

    lruSet(sessionDbCache, sCacheKey, { latestStep, totalSteps, failureCount, steps, lastError, agg }, MAX_SESSION_DB_CACHE);
  }

  // Compute smart root-cause diagnostics for stalls, retries, and context pressure
  const diagItems = [];
  let tailRetries = 0;
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i].step_type === 17) tailRetries++;
    else break;
  }
  if (tailRetries >= 1 && lastError) {
    const es = String(lastError.summary || '');
    let cause = '上游接口异常重试';
    let suggestion = '观察是否自动恢复；若持续失败可切换模型或检查网络';
    if (/EOF|connection reset|broken pipe|tls|handshake/i.test(es)) {
      cause = '代理/网络长连接中断 (EOF)';
      suggestion = '建议切换更稳定的代理节点或开启 TUN 模式保持长连接';
    } else if (/503|No capacity|429|RESOURCE_EXHAUSTED|overloaded/i.test(es)) {
      cause = '模型服务端容量拥堵 / 限流 (503/429)';
      suggestion = '当前模型高峰拥堵，可切换备用模型或等待自动退避重试';
    } else if (/timeout|deadline exceeded/i.test(es)) {
      cause = '流式输出空闲超时';
      suggestion = '模型或网络链路响应超时，检查代理链路延迟';
    }
    diagItems.push({
      level: tailRetries >= 2 ? 'critical' : 'warn',
      code: 'retry',
      title: `尾部连续失败 ${tailRetries} 次 · ${cause}`,
      detail: es.slice(0, 160),
      suggestion,
      copy_cmd: '',
    });
  }
  if (target.is_running && silenceSeconds >= 90) {
    const lastStep = steps.length ? steps[steps.length - 1] : null;
    const isCmdPending = lastStep && lastStep.step_type === 132 && lastStep.tool_name === 'run_command' && lastStep.exit_code === null;
    diagItems.push({
      level: silenceSeconds >= 240 ? 'critical' : 'warn',
      code: 'silence',
      title: isCmdPending
        ? `终端命令已静默 ${silenceSeconds}s（可能等待交互或长任务阻塞）`
        : `会话已静默 ${silenceSeconds}s 无新步骤落盘`,
      detail: isCmdPending ? `命令：${String(lastStep.command || lastStep.summary).slice(0, 120)}` : '可能处于深度推理、网络排队或服务端重试退避中',
      suggestion: isCmdPending ? '可在终端检查命令输出或是否卡在交互提示' : '可查看实时流尾部错误或检查网络代理',
      copy_cmd: '',
    });
  }
  if ((ctxReport.usage_pct || 0) >= 80) {
    diagItems.push({
      level: ctxReport.usage_pct >= 92 ? 'critical' : 'warn',
      code: 'context_high',
      title: `上下文窗口占用已达 ${ctxReport.usage_pct}%（接近自动压缩阈值）`,
      detail: `当前 ${Math.round((ctxReport.active_context_tokens || 0) / 1000)}k / ${Math.round((ctxReport.target_limit || 512000) / 1000)}k`,
      suggestion: '建议主动执行 /compact 压缩历史上下文，保持响应速度与缓存命中',
      copy_cmd: '/compact',
    });
  }
  if ((ctxReport.active_context_tokens || 0) > 30_000 && (ctxReport.latest_cache_hit_rate || 0) < 0.5 && (ctxReport.turns || []).length >= 3) {
    const latestDrop = (ctxReport.cache_drop_events || [])[0] || null;
    diagItems.push({
      level: 'warn',
      code: 'cache_drop',
      title: `最新一轮缓存命中率偏低 (${((ctxReport.latest_cache_hit_rate || 0) * 100).toFixed(1)}%)${latestDrop ? ` · ${latestDrop.cause_label}` : ''}`,
      detail: latestDrop ? latestDrop.cause_detail : '前缀缓存失效会显著增加首字等待耗时与新输入 Token 消耗',
      suggestion: latestDrop ? latestDrop.suggestion : '避免频繁切换模型或在会话中途大规模改写系统提示词',
      copy_cmd: '',
    });
  }
  const diagStatus = diagItems.some((d) => d.level === 'critical') ? 'critical' : diagItems.length ? 'warn' : 'healthy';

  ctxReport.retry_duration_sec = agg.retry_duration_sec;
  ctxReport.compaction_events = agg.compactions;
  ctxReport.skills_loaded = agg.skills;
  ctxReport.skill_steps = agg.skill_steps;
  ctxReport.timing_summary = agg.timing_summary;
  ctxReport.context_browser = agg.context_browser;
  if (agg.compactions.length > ctxReport.compaction_count) ctxReport.compaction_count = agg.compactions.length;

  result.fleet.events = agg.fleet_events;
  result.fleet.tasks = agg.fleet_tasks;
  result.user_turns = agg.user_turns;
  result.diagnostics = { status: diagStatus, items: diagItems };
  result.cache_hit = cacheHit;
  result.stats = {
    latest_step: latestStep,
    total_steps: totalSteps,
    failure_count: failureCount,
    silence_seconds: silenceSeconds,
    db_mtime: lastMtime,
    db_mtime_iso: formatLocalIso(lastMtime),
    last_error: lastError,
  };
  result.steps = steps;
  result.context = ctxReport;
  result.commands = agg.commands;
  result.files = agg.files;
  result.health = computeSessionHealth(result);
  return result;
}

// ---------- Session Health Doctor (0-100 Score + Actionable Playbook + Smart /compact) ----------
function computeSessionHealth(data) {
  const ctx = data?.context || {};
  const stats = data?.stats || {};
  const files = data?.files?.items || [];
  const cmds = data?.commands || { total: 0, failed: 0 };
  const uts = data?.user_turns || [];
  const drops = ctx.cache_drop_events || [];
  const heavy = ctx.heaviest_steps || [];

  const hitRate = Number(ctx.avg_cache_hit_rate || 0);
  const usagePct = Number(ctx.usage_pct || 0);
  const failCnt = Number(stats.failure_count || 0);
  const retrySec = Number(ctx.retry_duration_sec || 0);
  const cmdFailed = Number(cmds.failed || 0);
  const avgTps = Number(ctx.avg_tps || 0);
  const ttfts = uts.map((u) => Number(u.ttft_s || 0)).filter((v) => v > 0);
  const avgTtft = ttfts.length ? ttfts.reduce((a, b) => a + b, 0) / ttfts.length : 0;

  // 1. Cache efficiency (max 30)
  let cacheScore = 30;
  if ((ctx.turns || []).length >= 2) {
    cacheScore = hitRate >= 0.90 ? 30 : hitRate >= 0.80 ? 25 : hitRate >= 0.65 ? 19 : hitRate >= 0.45 ? 12 : 6;
    cacheScore = Math.max(0, cacheScore - Math.min(10, drops.length * 3));
  }

  // 2. Context window headroom (max 25)
  const winScore = usagePct <= 55 ? 25 : usagePct <= 70 ? 21 : usagePct <= 80 ? 16 : usagePct <= 90 ? 9 : 4;

  // 3. Stability / retries & failed commands (max 20)
  let stabScore = 20 - Math.min(14, failCnt * 3) - Math.min(6, cmdFailed * 2);
  if (retrySec >= 120) stabScore -= 3;
  stabScore = Math.max(0, stabScore);

  // 4. Context lean efficiency: repeated reads & giant tool outputs (max 15)
  const repeatedReads = files
    .filter((f) => Number(f.read || 0) >= 3)
    .sort((a, b) => (b.read || 0) - (a.read || 0));
  const giantSteps = heavy.filter((h) => Number(h.approx_tokens || 0) >= 18_000);
  const effScore = Math.max(0, 15 - Math.min(9, repeatedReads.length * 3) - Math.min(6, giantSteps.length * 2));

  // 5. Speed / responsiveness (max 10)
  let speedScore = 10;
  if (avgTps > 0 && avgTps < 40) speedScore -= 4;
  else if (avgTps > 0 && avgTps < 80) speedScore -= 2;
  if (avgTtft > 15) speedScore -= 4;
  else if (avgTtft > 8) speedScore -= 2;
  speedScore = Math.max(0, speedScore);

  const score = Math.max(0, Math.min(100, Math.round(cacheScore + winScore + stabScore + effScore + speedScore)));
  const grade = score >= 88 ? 'A' : score >= 72 ? 'B' : score >= 55 ? 'C' : 'D';
  const label = score >= 88 ? '优秀' : score >= 72 ? '良好' : score >= 55 ? '需关注' : '建议优化';
  const label_en = score >= 88 ? 'Excellent' : score >= 72 ? 'Good' : score >= 55 ? 'Fair' : 'Needs Attention';

  const findings = [];
  if (repeatedReads.length) {
    const top = repeatedReads[0];
    const estWasted = (top.read - 1) * 4000;
    findings.push({
      id: 'repeated_reads',
      severity: top.read >= 5 ? 'high' : 'medium',
      title: `重复读取同一文件：${top.basename}（读取 ${top.read} 次）`,
      title_en: `Repeated reads on ${top.basename} (${top.read}× read)`,
      detail: `共检测到 ${repeatedReads.length} 个文件被重复读取 ≥3 次，建议按行号范围读取或避免反复整文件读入。`,
      detail_en: `${repeatedReads.length} file(s) read ≥3 times; use targeted StartLine/EndLine ranges to avoid context bloat.`,
      wasted_tokens: estWasted,
      wasted_sec: 0,
      action_tab: 'activity',
      step_idx: top.last_idx || null,
    });
  }
  if (drops.length) {
    const worst = drops.slice().sort((a, b) => (b.lost_cache_tokens || 0) - (a.lost_cache_tokens || 0))[0];
    const totalLost = drops.reduce((acc, d) => acc + Number(d.lost_cache_tokens || 0), 0);
    findings.push({
      id: 'cache_drops',
      severity: totalLost >= 80_000 || drops.length >= 3 ? 'high' : 'medium',
      title: `缓存跌落 ${drops.length} 次（主要原因：${worst.cause_label}）`,
      title_en: `${drops.length} cache drop(s) (top cause: ${worst.cause_code})`,
      detail: `累计估算失效 ≈${Math.round(totalLost / 1000)}k tok；最严重一次在步骤 #${worst.step_index}。`,
      detail_en: `Estimated ≈${Math.round(totalLost / 1000)}k cached tokens invalidated; largest drop at step #${worst.step_index}.`,
      wasted_tokens: totalLost,
      wasted_sec: 0,
      action_tab: 'context',
      step_idx: worst.step_index || null,
    });
  }
  if (failCnt >= 2 || retrySec >= 30 || cmdFailed >= 2) {
    findings.push({
      id: 'retries_and_errors',
      severity: retrySec >= 120 || failCnt >= 5 ? 'high' : 'medium',
      title: `失败与重试损耗：API 重试 ${failCnt} 次 / 命令失败 ${cmdFailed} 次`,
      title_en: `Stability overhead: ${failCnt} API retries / ${cmdFailed} failed commands`,
      detail: retrySec > 0 ? `累计白等约 ${Math.round(retrySec)}s，建议检查网络代理稳定性或拆分高风险命令。` : '建议拆分易失败命令并在前置步骤做轻量预检。',
      detail_en: retrySec > 0 ? `Lost ~${Math.round(retrySec)}s in retry backoff; check proxy health or split risky commands.` : 'Split failing commands and run lightweight pre-flight checks first.',
      wasted_tokens: 0,
      wasted_sec: Math.round(retrySec),
      action_tab: 'live',
      step_idx: stats.last_error?.idx || null,
    });
  }
  if (usagePct >= 72) {
    findings.push({
      id: 'window_pressure',
      severity: usagePct >= 85 ? 'high' : 'medium',
      title: `上下文窗口接近压缩线（已占用 ${usagePct}%）`,
      title_en: `Context window approaching compaction (${usagePct}% used)`,
      detail: ctx.turns_remaining_to_80 === 0
        ? '已超过 80% 警戒线，建议立即复制下方定制 /compact 指令压缩历史上下文。'
        : `预计距 80% 压缩线仅剩约 ${ctx.turns_remaining_to_80 ?? '数'} 轮，建议提前规划压缩点。`,
      detail_en: ctx.turns_remaining_to_80 === 0
        ? 'Past the 80% line; copy the tailored /compact prompt below to reclaim headroom.'
        : `~${ctx.turns_remaining_to_80 ?? 'few'} turns remaining until 80%; plan a compaction point soon.`,
      wasted_tokens: 0,
      wasted_sec: 0,
      action_tab: 'context',
      step_idx: null,
    });
  }
  if (giantSteps.length) {
    const h0 = giantSteps[0];
    findings.push({
      id: 'heavy_steps',
      severity: 'info',
      title: `存在大体积单步输出：#${h0.step_index} ${h0.label}（≈${Math.round(h0.approx_tokens / 1000)}k tok）`,
      title_en: `Heavy single-step payload: #${h0.step_index} ${h0.label} (≈${Math.round(h0.approx_tokens / 1000)}k tok)`,
      detail: `共 ${giantSteps.length} 个步骤单次注入 ≥18k tok，建议日志/命令输出先过滤或截断再回传。`,
      detail_en: `${giantSteps.length} step(s) injected ≥18k tokens; filter or pipe verbose command output first.`,
      wasted_tokens: h0.approx_tokens,
      wasted_sec: 0,
      action_tab: 'live',
      step_idx: h0.step_index || null,
    });
  }

  // Synthesize tailored /compact command referencing actively modified files & objective
  const editedFiles = files.filter((f) => (f.edit || 0) + (f.write || 0) > 0).slice(0, 5).map((f) => f.basename);
  const goalSnippet = collapseWs(String(ctx.last_user_prompt || data?.session?.title || ''), 64);
  const compactParts = [];
  if (goalSnippet) compactParts.push(`当前目标「${goalSnippet}」`);
  if (editedFiles.length) compactParts.push(`关键改动文件：${editedFiles.join(', ')}`);
  compactParts.push('保留未完成计划、关键结论与报错根因，丢弃已完成的中间读文件全文与历史重试日志');
  const smartCompactCmd = `/compact 请压缩上下文并保留：${compactParts.join('；')}。`;

  return {
    score,
    grade,
    label,
    label_en,
    dimensions: [
      { key: 'cache', label: '缓存效率', label_en: 'Cache', score: cacheScore, max: 30 },
      { key: 'window', label: '窗口余量', label_en: 'Headroom', score: winScore, max: 25 },
      { key: 'stability', label: '稳定度', label_en: 'Stability', score: stabScore, max: 20 },
      { key: 'efficiency', label: '精简度', label_en: 'Lean Context', score: effScore, max: 15 },
      { key: 'speed', label: '响应速度', label_en: 'Speed', score: speedScore, max: 10 },
    ],
    findings: findings.slice(0, 5),
    smart_compact_cmd: smartCompactCmd,
  };
}

// ---------- Public API 2: readAnalytics ----------
export function readAnalytics(rangeName = '7d') {
  const now = Date.now() / 1000;
  const cutoffMap = {
    today: now - 86_400,
    '7d': now - 7 * 86_400,
    '30d': now - 30 * 86_400,
    all: 0,
  };
  const cutoff = rangeName in cutoffMap ? cutoffMap[rangeName] : now - 7 * 86_400;

  const out = {
    ok: true,
    range: rangeName,
    checked_at: now,
    kpi: {
      session_count: 0,
      running_count: 0,
      total_turns: 0,
      total_tool_calls: 0,
      total_active_sec: 0,
      model_sec: 0,
      tool_sec: 0,
      retry_sec: 0,
      total_tokens: 0,
      total_input_tokens: 0,
      total_cache_read_tokens: 0,
      total_output_tokens: 0,
      avg_cache_hit_rate: 0,
      avg_tps: 0,
      estimated_cost_usd: 0,
      estimated_cache_savings_usd: 0,
      cache_savings_pct: 0,
      total_failures: 0,
    },
    daily_7d: [],
    heatmap_56d: [],
    token_breakdown: [],
    timing_breakdown: [],
    projects: [],
    top_models: [],
    top_tools: [],
    top_skills: [],
    top_programs: [],
    sessions: [],
    warning: null,
  };

  if (!fs.existsSync(SUMMARIES_DB)) {
    out.warning = '未找到 conversation_summaries.db';
    return out;
  }

  let rows = [];
  try {
    rows = withRoDb(SUMMARIES_DB, (conn) =>
      conn
        .prepare(
          `SELECT conversation_id, title, preview, step_count, last_modified_time, status, workspace_uris
           FROM conversation_summaries ORDER BY last_modified_time DESC LIMIT 500`,
        )
        .all(),
    );
  } catch (err) {
    out.ok = false;
    out.warning = `读取 conversation_summaries.db 失败: ${err.message}`;
    return out;
  }

  const dayTokens = new Map();
  const dayCost = new Map();
  const daySessions = new Map();
  const modelStats = new Map();
  const toolTotals = new Map();
  const skillTotals = new Map();
  const progTotals = new Map();
  const projectMap = new Map();
  const bdTotals = { tools: 0, thinking: 0, model: 0, system: 0, user: 0 };

  const prevCutoff = cutoff > 0 ? cutoff - (now - cutoff) : 0;
  const prevAcc = { sessions: 0, tokens: 0, cost_usd: 0, in_tokens: 0, cache_tokens: 0, failures: 0 };

  let totalIn = 0, totalCache = 0, totalOut = 0, totalCostUsd = 0, totalSavingsUsd = 0;
  let totalTurnsCnt = 0, totalToolCalls = 0;
  let totalModelSec = 0, totalToolSec = 0, totalRetrySec = 0;
  let tpsSum = 0, tpsCnt = 0, totalFailures = 0, runningCnt = 0;
  const sessionCards = [];

  for (const r of rows) {
    const cid = r.conversation_id;
    let lmtTs = parseIsoTs(String(r.last_modified_time || ''));
    const dbPath = path.join(CONVERSATIONS_DIR, `${cid}.db`);
    if (lmtTs === null && fs.existsSync(dbPath)) {
      try { lmtTs = getDbLastWriteMtime(dbPath); } catch { lmtTs = 0; }
    }
    if (cutoff > 0 && lmtTs && lmtTs < cutoff) {
      if (prevCutoff > 0 && lmtTs >= prevCutoff) {
        const ptpath = findTranscriptPath(cid);
        const prep = analyzeTranscript(ptpath, 'full', 512_000);
        let pfail = 0;
        if (fs.existsSync(dbPath)) {
          try {
            withRoDb(dbPath, (sc) => {
              pfail = Number(sc.prepare('SELECT COUNT(*) AS c FROM steps WHERE step_type = 17').get()?.c || 0);
            });
          } catch {}
        }
        prevAcc.sessions++;
        prevAcc.in_tokens += prep.total_input_tokens;
        prevAcc.cache_tokens += prep.total_cache_read_tokens;
        prevAcc.tokens += prep.total_input_tokens + prep.total_cache_read_tokens + prep.total_output_tokens;
        prevAcc.cost_usd += Number(prep.estimated_cost_usd || 0);
        prevAcc.failures += pfail;
      }
      continue;
    }

    const isRunning = String(r.status || '').toUpperCase().includes('RUNNING');
    if (isRunning) runningCnt++;

    const tpath = findTranscriptPath(cid);
    const rep = analyzeTranscript(tpath, 'full', 512_000);

    let failCnt = 0;
    let sRetrySec = 0;
    if (fs.existsSync(dbPath)) {
      try {
        withRoDb(dbPath, (sc) => {
          failCnt = Number(sc.prepare('SELECT COUNT(*) AS c FROM steps WHERE step_type = 17').get()?.c || 0);
          sRetrySec = failCnt * 18;
          for (const plRow of sc.prepare('SELECT step_payload FROM steps WHERE step_type = 132').iterate()) {
            const pl = plRow.step_payload;
            if (pl instanceof Uint8Array) {
              const rt = parseProto(pl);
              if (rt) {
                const [, ad] = extractToolCallRaw(rt, getSub(rt, 5));
                const cmdL = String(ad.CommandLine || ad.command || '').trim();
                if (cmdL) {
                  const prog = extractProgramName(cmdL);
                  progTotals.set(prog, (progTotals.get(prog) || 0) + 1);
                }
                const fp = String(ad.Path || ad.AbsolutePath || '');
                if (fp && fp.toLowerCase().includes('skill.md')) {
                  const sk = extractSkillName(fp);
                  if (sk) skillTotals.set(sk, (skillTotals.get(sk) || 0) + 1);
                }
              }
            }
          }
        });
      } catch {}
    }

    totalFailures += failCnt;
    totalRetrySec += sRetrySec;
    const sIn = rep.total_input_tokens;
    const sCache = rep.total_cache_read_tokens;
    const sOut = rep.total_output_tokens;
    const sTok = sIn + sCache + sOut;
    const sCost = Number(rep.estimated_cost_usd || 0);
    const sSavings = Number(rep.estimated_cache_savings_usd || 0);
    totalCostUsd += sCost;
    totalSavingsUsd += sSavings;

    totalIn += sIn;
    totalCache += sCache;
    totalOut += sOut;
    totalTurnsCnt += Math.max(1, rep.user_input_count || rep.turns.length);
    totalToolCalls += rep.tool_call_total;
    totalModelSec += rep.model_duration_sec;
    totalToolSec += rep.tool_duration_sec;

    for (const b of rep.breakdown) {
      if (b.key in bdTotals) bdTotals[b.key] += b.tokens;
    }
    if (rep.avg_tps > 0) { tpsSum += rep.avg_tps; tpsCnt++; }
    const repTotalTurns = Math.max(1, rep.model_counts.reduce((acc, x) => acc + Number(x.turns || 0), 0));
    for (const mc of rep.model_counts) {
      const mRec = modelStats.get(mc.name) || { turns: 0, cache_sum: 0, tps_sum: 0, tps_cnt: 0, cost_usd: 0 };
      const tCnt = Number(mc.turns || 0);
      mRec.turns += tCnt;
      mRec.cache_sum += Number(mc.cache_hit_rate || 0) * tCnt;
      if (mc.avg_tps > 0) { mRec.tps_sum += Number(mc.avg_tps) * tCnt; mRec.tps_cnt += tCnt; }
      mRec.cost_usd += sCost * (tCnt / repTotalTurns);
      modelStats.set(mc.name, mRec);
    }
    for (const [tn, tc] of rep.tool_counts) toolTotals.set(tn, (toolTotals.get(tn) || 0) + tc);

    let dayKey = '';
    if (lmtTs) {
      dayKey = localDateKey(lmtTs);
      dayTokens.set(dayKey, (dayTokens.get(dayKey) || 0) + sTok);
      dayCost.set(dayKey, (dayCost.get(dayKey) || 0) + sCost);
      daySessions.set(dayKey, (daySessions.get(dayKey) || 0) + 1);
    }

    const wsLabel = extractWorkspaceLabel(r.workspace_uris);
    const pRec = projectMap.get(wsLabel) || { sessions: 0, tokens: 0, cost_usd: 0, in_tokens: 0, cache_tokens: 0, failures: 0 };
    pRec.sessions++;
    pRec.tokens += sTok;
    pRec.cost_usd += sCost;
    pRec.in_tokens += sIn;
    pRec.cache_tokens += sCache;
    pRec.failures += failCnt;
    projectMap.set(wsLabel, pRec);

    sessionCards.push({
      conversation_id: cid,
      title: String(r.title || '').trim() || String(r.preview || '').trim() || cid.slice(0, 8),
      is_running: isRunning,
      step_count: Number(r.step_count || 0),
      turn_count: rep.user_input_count || rep.turns.length,
      active_context_tokens: rep.active_context_tokens,
      usage_pct_512: Math.round((rep.active_context_tokens / 512_000) * 1000) / 10,
      total_tokens: sTok,
      cache_hit_rate: rep.avg_cache_hit_rate,
      estimated_cost_usd: Math.round(sCost * 1000) / 1000,
      estimated_cache_savings_usd: Math.round(sSavings * 1000) / 1000,
      failure_count: failCnt,
      model: rep.model,
      workspace: wsLabel,
      last_message: rep.last_user_prompt || '',
      date_key: dayKey,
      updated_ts: lmtTs,
    });
  }

  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const daily7d = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(todayDate.getTime() - i * 86_400_000);
    const key = fmtDate(dt);
    daily7d.push({
      date: key,
      label: key.slice(5),
      tokens: dayTokens.get(key) || 0,
      cost_usd: Math.round((dayCost.get(key) || 0) * 1000) / 1000,
      sessions: daySessions.get(key) || 0,
    });
  }

  // Monday=0 .. Sunday=6
  const jsDay = todayDate.getDay();
  const daysSinceMon = (jsDay + 6) % 7;
  const endSunMs = todayDate.getTime() + (6 - daysSinceMon) * 86_400_000;
  const startMonMs = endSunMs - 55 * 86_400_000;
  const heatmap56d = [];
  for (let i = 0; i < 56; i++) {
    const dt = new Date(startMonMs + i * 86_400_000);
    const key = fmtDate(dt);
    const isFuture = dt.getTime() > todayDate.getTime();
    heatmap56d.push({
      date: key,
      month: `${dt.getMonth() + 1}月`,
      weekday: (dt.getDay() + 6) % 7,
      future: isFuture,
      tokens: isFuture ? 0 : (dayTokens.get(key) || 0),
      sessions: isFuture ? 0 : (daySessions.get(key) || 0),
    });
  }

  const denom = totalIn + totalCache;
  const totalMTurns = Math.max(1, Array.from(modelStats.values()).reduce((a, b) => a + b.turns, 0));
  const topModels = Array.from(modelStats.entries())
    .sort((a, b) => b[1].turns - a[1].turns)
    .slice(0, 8)
    .map(([name, m]) => ({
      name,
      turns: m.turns,
      pct: Math.round((m.turns * 1000) / totalMTurns) / 10,
      cache_hit_rate: m.turns > 0 ? Math.round((m.cache_sum / m.turns) * 10000) / 10000 : 0,
      avg_tps: m.tps_cnt > 0 ? Math.round((m.tps_sum / m.tps_cnt) * 10) / 10 : 0,
      cost_usd: Math.round(m.cost_usd * 100) / 100,
    }));

  const projects = Array.from(projectMap.entries())
    .map(([name, v]) => {
      const pDen = v.in_tokens + v.cache_tokens;
      return {
        name,
        sessions: v.sessions,
        tokens: v.tokens,
        cost_usd: Math.round(v.cost_usd * 100) / 100,
        cache_hit_rate: pDen > 0 ? Math.round((v.cache_tokens / pDen) * 10000) / 10000 : 0,
        failures: v.failures,
      };
    })
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, 12);

  const totBd = Math.max(1, Object.values(bdTotals).reduce((a, b) => a + b, 0));
  const grandTok = totalIn + totalCache + totalOut;
  const tokenBreakdown = [
    { key: 'tools', label: '工具调用与结果', color: '#38bdf8', pct: Math.round((bdTotals.tools * 1000) / totBd) / 10, tokens: Math.round((grandTok * bdTotals.tools) / totBd) },
    { key: 'thinking', label: '模型思考', color: '#a78bfa', pct: Math.round((bdTotals.thinking * 1000) / totBd) / 10, tokens: Math.round((grandTok * bdTotals.thinking) / totBd) },
    { key: 'model', label: '模型回复', color: '#4ade80', pct: Math.round((bdTotals.model * 1000) / totBd) / 10, tokens: Math.round((grandTok * bdTotals.model) / totBd) },
    { key: 'system', label: '系统提示词', color: '#f97316', pct: Math.round((bdTotals.system * 1000) / totBd) / 10, tokens: Math.round((grandTok * bdTotals.system) / totBd) },
    { key: 'user', label: '用户消息', color: '#facc15', pct: Math.round((bdTotals.user * 1000) / totBd) / 10, tokens: Math.round((grandTok * bdTotals.user) / totBd) },
  ];

  const waitEst = Math.round(totalModelSec * 0.45);
  const genEst = Math.max(0, totalModelSec - waitEst);
  const totTime = Math.max(1, waitEst + genEst + totalToolSec + totalRetrySec);
  const timingBreakdown = [
    { key: 'wait', label: '模型等待 (TTFT)', color: '#38bdf8', sec: waitEst, pct: Math.round((waitEst * 1000) / totTime) / 10 },
    { key: 'gen', label: '模型思考与回复', color: '#a78bfa', sec: genEst, pct: Math.round((genEst * 1000) / totTime) / 10 },
    { key: 'tool', label: '工具执行', color: '#4ade80', sec: totalToolSec, pct: Math.round((totalToolSec * 1000) / totTime) / 10 },
    { key: 'retry', label: '失败重试损耗', color: '#ef4444', sec: totalRetrySec, pct: Math.round((totalRetrySec * 1000) / totTime) / 10 },
  ];

  const curCacheRate = denom > 0 ? Math.round((totalCache / denom) * 10000) / 10000 : 0;
  const prevDenom = prevAcc.in_tokens + prevAcc.cache_tokens;
  const prevCacheRate = prevDenom > 0 ? Math.round((prevAcc.cache_tokens / prevDenom) * 10000) / 10000 : 0;
  const pctDelta = (cur, prev) => {
    if (prev <= 0) return cur > 0 ? 100 : 0;
    return Math.round(((cur - prev) / prev) * 1000) / 10;
  };
  out.period_compare = {
    has_prev: cutoff > 0,
    prev_kpi: {
      session_count: prevAcc.sessions,
      total_tokens: prevAcc.tokens,
      estimated_cost_usd: Math.round(prevAcc.cost_usd * 100) / 100,
      avg_cache_hit_rate: prevCacheRate,
      total_failures: prevAcc.failures,
    },
    deltas: {
      sessions_pct: pctDelta(sessionCards.length, prevAcc.sessions),
      tokens_pct: pctDelta(grandTok, prevAcc.tokens),
      cost_pct: pctDelta(totalCostUsd, prevAcc.cost_usd),
      cache_pp: Math.round((curCacheRate - prevCacheRate) * 1000) / 10,
      failures_pct: pctDelta(totalFailures, prevAcc.failures),
    },
  };

  out.kpi = {
    session_count: sessionCards.length,
    running_count: runningCnt,
    total_turns: totalTurnsCnt,
    total_tool_calls: totalToolCalls,
    total_active_sec: waitEst + genEst + totalToolSec,
    model_sec: totalModelSec,
    tool_sec: totalToolSec,
    retry_sec: totalRetrySec,
    total_tokens: grandTok,
    total_input_tokens: totalIn,
    total_cache_read_tokens: totalCache,
    total_output_tokens: totalOut,
    avg_cache_hit_rate: curCacheRate,
    avg_tps: tpsCnt > 0 ? Math.round((tpsSum / tpsCnt) * 10) / 10 : 0,
    estimated_cost_usd: Math.round(totalCostUsd * 100) / 100,
    estimated_cache_savings_usd: Math.round(totalSavingsUsd * 100) / 100,
    cache_savings_pct: (totalCostUsd + totalSavingsUsd) > 1e-6
      ? Math.round((totalSavingsUsd / (totalCostUsd + totalSavingsUsd)) * 1000) / 10
      : 0,
    total_failures: totalFailures,
  };
  out.daily_7d = daily7d;
  out.heatmap_56d = heatmap56d;
  out.token_breakdown = tokenBreakdown;
  out.timing_breakdown = timingBreakdown;
  out.projects = projects;
  out.top_models = topModels;
  out.top_tools = Array.from(toolTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
  out.top_skills = Array.from(skillTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
  out.top_programs = Array.from(progTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
  out.sessions = sessionCards;
  return out;
}

// ---------- Public API 3: Cross-Session Full-Text Search (Read-Only + Cached) ----------
const searchIndexCache = new Map();
const MAX_SEARCH_INDEX_CACHE = 64;

function getSessionSearchEntries(dbPath) {
  const sig = getDbStatSig(dbPath);
  const key = `${dbPath}|${sig}`;
  const cached = searchIndexCache.get(key);
  if (cached) return cached;

  const entries = [];
  withRoDb(dbPath, (sc) => {
    const rows = sc
      .prepare('SELECT idx, step_type, step_payload, error_details FROM steps WHERE step_type IN (14, 17, 132) ORDER BY idx DESC LIMIT 1200')
      .all();
    for (const row of rows) {
      const idx = Number(row.idx || 0);
      const stype = Number(row.step_type || 0);
      const root = row.step_payload instanceof Uint8Array ? parseProto(row.step_payload) : null;
      if (!root) continue;
      const [createdTs] = extractTimestamps(getSub(root, 5));
      if (stype === 132) {
        const tInfo = parseToolStep(root, getSub(root, 5));
        if (tInfo.command) {
          entries.push({
            idx,
            kind: 'command',
            label: extractProgramName(tInfo.command),
            summary: tInfo.summary || tInfo.tool_name || 'command',
            snippet: tInfo.command.slice(0, 260),
            exit_code: tInfo.exit_code,
            created_ts: createdTs,
            hay: `${tInfo.tool_name || ''} ${tInfo.summary || ''} ${tInfo.command}`.toLowerCase(),
          });
        }
        const [tname, argsDict] = extractToolCallRaw(root, getSub(root, 5));
        const fp = String(argsDict.Path || argsDict.AbsolutePath || argsDict.TargetFile || argsDict.DirectoryPath || '').trim();
        if (fp) {
          const sp = shortPath(fp);
          entries.push({
            idx,
            kind: 'file',
            label: tname || 'file',
            summary: baseNameCross(fp) || sp,
            snippet: sp,
            created_ts: createdTs,
            hay: `${tname || ''} ${fp} ${sp} ${tInfo.summary || ''}`.toLowerCase(),
          });
        }
      } else if (stype === 17) {
        const e = parseErrorStep(root, row.error_details);
        entries.push({
          idx,
          kind: 'error',
          label: '失败重试',
          summary: e.summary.slice(0, 180),
          snippet: e.detail.slice(0, 260),
          created_ts: createdTs,
          hay: `${e.summary} ${e.detail}`.toLowerCase(),
        });
      } else if (stype === 14) {
        const u = parseUserStep(root);
        if (u.summary && u.summary !== '用户输入') {
          entries.push({
            idx,
            kind: 'user',
            label: '用户提问',
            summary: u.summary.slice(0, 180),
            snippet: u.detail.slice(0, 240),
            created_ts: createdTs,
            hay: `${u.summary} ${u.detail}`.toLowerCase(),
          });
        }
      }
    }
  });

  lruSet(searchIndexCache, key, entries, MAX_SEARCH_INDEX_CACHE);
  return entries;
}

export function searchCrossSessions({ query = '', kind = 'all', range = '30d', limit = 60 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const allowedKinds = new Set(['all', 'command', 'error', 'file', 'user']);
  const effKind = allowedKinds.has(kind) ? kind : 'all';
  const maxItems = Math.max(1, Math.min(200, Number(limit) || 60));
  const out = {
    ok: true,
    checked_at: Date.now() / 1000,
    query: String(query || '').trim(),
    kind: effKind,
    range,
    scanned_sessions: 0,
    total_matches: 0,
    items: [],
    warning: null,
  };
  if (!q) return out;
  if (!fs.existsSync(SUMMARIES_DB)) {
    out.warning = '未找到 conversation_summaries.db';
    return out;
  }

  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 6);
  const now = Date.now() / 1000;
  const cutoffMap = { today: now - 86_400, '7d': now - 7 * 86_400, '30d': now - 30 * 86_400, all: 0 };
  const cutoff = cutoffMap[range] ?? cutoffMap['30d'];

  let rows = [];
  try {
    rows = withRoDb(SUMMARIES_DB, (conn) =>
      conn
        .prepare(
          `SELECT conversation_id, title, preview, step_count, last_modified_time, status, workspace_uris
           FROM conversation_summaries ORDER BY last_modified_time DESC LIMIT 80`,
        )
        .all(),
    );
  } catch (err) {
    out.ok = false;
    out.warning = `检索会话列表失败: ${err.message}`;
    return out;
  }

  const matches = [];
  for (const r of rows) {
    const cid = r.conversation_id;
    const lmtTs = parseIsoTs(String(r.last_modified_time || ''));
    if (cutoff > 0 && lmtTs && lmtTs < cutoff) continue;
    const dbPath = path.join(CONVERSATIONS_DIR, `${cid}.db`);
    if (!fs.existsSync(dbPath)) continue;
    out.scanned_sessions++;

    const title = String(r.title || '').trim() || String(r.preview || '').trim() || cid.slice(0, 8);
    const workspace = extractWorkspaceLabel(r.workspace_uris);
    const isRunning = String(r.status || '').toUpperCase().includes('RUNNING');

    let entries = [];
    try {
      entries = getSessionSearchEntries(dbPath);
    } catch {
      continue;
    }

    let perSessionHits = 0;
    for (const ent of entries) {
      if (effKind !== 'all' && ent.kind !== effKind) continue;
      if (!tokens.every((tk) => ent.hay.includes(tk))) continue;
      out.total_matches++;
      if (matches.length < maxItems && perSessionHits < 8) {
        perSessionHits++;
        matches.push({
          conversation_id: cid,
          session_title: title,
          workspace,
          is_running: isRunning,
          idx: ent.idx,
          kind: ent.kind,
          label: ent.label,
          summary: ent.summary,
          snippet: ent.snippet,
          exit_code: ent.exit_code ?? null,
          created_ts: ent.created_ts || lmtTs || 0,
        });
      }
    }
  }

  matches.sort((a, b) => (b.created_ts || 0) - (a.created_ts || 0));
  out.items = matches;
  return out;
}

// ---------- Public API 4: Cross-Session A/B Comparison ----------
function summarizeSessionForCompare(act) {
  if (!act?.active || !act.session) return null;
  const ctx = act.context || {};
  const tsum = ctx.timing_summary || {};
  const uts = act.user_turns || [];
  const ttfts = uts.map((u) => Number(u.ttft_s || 0)).filter((v) => v > 0);
  const avgTtft = ttfts.length ? Math.round((ttfts.reduce((a, b) => a + b, 0) / ttfts.length) * 100) / 100 : 0;
  return {
    conversation_id: act.session.conversation_id,
    title: act.session.title,
    is_running: Boolean(act.session.is_running),
    model: ctx.model || '',
    total_steps: act.stats?.total_steps || 0,
    turn_count: uts.length || (ctx.turns || []).length,
    total_duration_s: Math.round((tsum.total_s || 0) * 10) / 10,
    wait_s: Math.round((tsum.wait_s || 0) * 10) / 10,
    gen_s: Math.round((tsum.gen_s || 0) * 10) / 10,
    tool_s: Math.round((tsum.tool_s || 0) * 10) / 10,
    retry_s: Math.round((tsum.retry_s || 0) * 10) / 10,
    avg_ttft_s: avgTtft,
    avg_tps: Number(ctx.avg_tps || 0),
    peak_tps: Number(ctx.peak_tps || 0),
    avg_cache_hit_rate: Number(ctx.avg_cache_hit_rate || 0),
    latest_cache_hit_rate: Number(ctx.latest_cache_hit_rate || 0),
    cache_drop_count: Number(ctx.cache_drop_count || 0),
    compaction_count: Number(ctx.compaction_count || 0),
    cumulative_tokens: Number(ctx.cumulative_tokens || 0),
    active_context_tokens: Number(ctx.active_context_tokens || 0),
    total_output_tokens: Number(ctx.total_output_tokens || 0),
    estimated_cost_usd: Number(ctx.estimated_cost_usd || 0),
    estimated_cache_savings_usd: Number(ctx.estimated_cache_savings_usd || 0),
    failure_count: Number(act.stats?.failure_count || 0),
    command_count: Number(act.commands?.total || 0),
    file_count: Number(act.files?.unique_files || 0),
    added_lines: Number(act.files?.totals?.added_lines || 0),
    removed_lines: Number(act.files?.totals?.removed_lines || 0),
    skills: (ctx.skills_loaded || []).map(([name]) => name),
  };
}

export function compareSessions(sessionA, sessionB) {
  const cidA = String(sessionA || '').trim();
  const cidB = String(sessionB || '').trim();
  if (!cidA || !cidB) {
    return { ok: false, warning: '请选择两个有效会话进行对比', a: null, b: null, metrics: [] };
  }
  const actA = readActivity({ selectedSession: cidA, limit: 120, viewMode: 'full', ctxLimit: 512_000 });
  const actB = readActivity({ selectedSession: cidB, limit: 120, viewMode: 'full', ctxLimit: 512_000 });
  const a = summarizeSessionForCompare(actA);
  const b = summarizeSessionForCompare(actB);
  if (!a || !b) {
    return { ok: false, warning: '无法加载其中一个或多个会话数据', a, b, metrics: [] };
  }
  const specs = [
    { key: 'total_duration_s', higherBetter: false },
    { key: 'avg_ttft_s', higherBetter: false },
    { key: 'avg_tps', higherBetter: true },
    { key: 'avg_cache_hit_rate', higherBetter: true },
    { key: 'cache_drop_count', higherBetter: false },
    { key: 'cumulative_tokens', higherBetter: false },
    { key: 'active_context_tokens', higherBetter: false },
    { key: 'estimated_cost_usd', higherBetter: false },
    { key: 'estimated_cache_savings_usd', higherBetter: true },
    { key: 'failure_count', higherBetter: false },
    { key: 'command_count', higherBetter: null },
    { key: 'file_count', higherBetter: null },
  ];
  const metrics = specs.map(({ key, higherBetter }) => {
    const va = Number(a[key] || 0);
    const vb = Number(b[key] || 0);
    const delta = Math.round((vb - va) * 10000) / 10000;
    const deltaPct = va !== 0 ? Math.round(((vb - va) / Math.abs(va)) * 1000) / 10 : (vb !== 0 ? 100 : 0);
    let better = 'tie';
    if (higherBetter !== null && Math.abs(vb - va) > 1e-6) {
      better = higherBetter ? (vb > va ? 'b' : 'a') : (vb < va ? 'b' : 'a');
    }
    return { key, val_a: va, val_b: vb, delta, delta_pct: deltaPct, better };
  });
  return { ok: true, checked_at: Date.now() / 1000, a, b, metrics, warning: null };
}

// Pure helpers exported for zero-dependency `node --test` unit test coverage
export const __testables = {
  decodeVarint,
  parseProto,
  shortPath,
  baseNameCross,
  extractProgramName,
  extractSkillName,
  extractWorkspaceLabel,
  getModelPricing,
  estimateCostUsd,
  estimateCacheSavingsUsd,
  buildCompactDiffHunks,
  analyzeTranscript,
  analyzeSessionDb,
  computeSessionHealth,
  compareSessions,
};
