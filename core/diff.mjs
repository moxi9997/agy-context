/**
 * AGY Context — Cross-Platform Path, Command Parser & Compact Unified Diff Hunk Helpers.
 * Handles macOS / Linux POSIX paths and Windows NTFS / PowerShell / CMD quoted paths identically.
 */

import os from 'node:os';

const HOME_NORM = os.homedir().replace(/\\/g, '/');

const SHELL_SKIP_CMDS = new Set([
  'set', 'cd', 'export', 'local', 'echo', 'printf', 'true', 'false',
  'if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac',
  'trap', 'source', '.', 'exec', 'wait', 'sleep', 'env', 'nohup', 'sudo', 'time',
  'cmd', 'powershell', 'pwsh', 'call', 'rem',
  'set-location', 'sl', 'push-location', 'pushd', 'pop-location', 'popd', 'chcp', 'cls', 'start',
]);

export function shortPath(p) {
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

export function baseNameCross(p) {
  if (!p) return '';
  const norm = String(p).replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

export function extractProgramName(cmdLine) {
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

export function countLines(s) {
  if (!s) return 0;
  let c = 1;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) c++;
  return c;
}

export function extractSkillName(pathStr) {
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

export function extractWorkspaceLabel(ws) {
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

export function buildCompactDiffHunks(argsDict, op) {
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
