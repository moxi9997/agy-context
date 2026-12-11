/**
 * AGY Context — Local User Configuration Loader (`~/.agy-context.json`).
 * Zero external dependencies. Never touches Antigravity host configs or DBs.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
  currency: 'USD',
  cnyRate: 7.2,
  burnWindowHours: 5,
  budgets: {
    today: 15,
    d7: 80,
    d30: 250,
  },
  pricing: {},
  ignoreWorkspaces: [],
});

export function getConfigPath(env = process.env) {
  const custom = env && typeof env.AGY_CONTEXT_CONFIG === 'string' ? env.AGY_CONTEXT_CONFIG.trim() : '';
  if (custom) return path.resolve(custom);
  return path.join(os.homedir(), '.agy-context.json');
}

function sanitizePricingMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [pattern, rule] of Object.entries(raw)) {
    const key = String(pattern || '').trim().toLowerCase();
    if (!key || !rule || typeof rule !== 'object') continue;
    const input = Number(rule.input);
    const cacheRead = Number(rule.cacheRead ?? rule.cache_read ?? (Number.isFinite(input) ? input * 0.1 : NaN));
    const output = Number(rule.output);
    if (Number.isFinite(input) && input >= 0 && Number.isFinite(output) && output >= 0) {
      out[key] = {
        input,
        cacheRead: Number.isFinite(cacheRead) && cacheRead >= 0 ? cacheRead : input * 0.1,
        output,
      };
    }
  }
  return out;
}

export function normalizeUserConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const ccy = String(src.currency || DEFAULT_CONFIG.currency).toUpperCase() === 'CNY' ? 'CNY' : 'USD';
  const cnyRate = Number(src.cnyRate);
  const burnWindowHours = Number(src.burnWindowHours);
  const rawBud = src.budgets && typeof src.budgets === 'object' ? src.budgets : {};
  const budgets = {
    today: Number.isFinite(Number(rawBud.today)) && Number(rawBud.today) > 0 ? Number(rawBud.today) : DEFAULT_CONFIG.budgets.today,
    d7: Number.isFinite(Number(rawBud.d7)) && Number(rawBud.d7) > 0 ? Number(rawBud.d7) : DEFAULT_CONFIG.budgets.d7,
    d30: Number.isFinite(Number(rawBud.d30)) && Number(rawBud.d30) > 0 ? Number(rawBud.d30) : DEFAULT_CONFIG.budgets.d30,
  };
  const ignoreWorkspaces = Array.isArray(src.ignoreWorkspaces)
    ? src.ignoreWorkspaces.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [];

  return {
    currency: ccy,
    cnyRate: Number.isFinite(cnyRate) && cnyRate > 0 ? cnyRate : DEFAULT_CONFIG.cnyRate,
    burnWindowHours: Number.isFinite(burnWindowHours) && burnWindowHours >= 1 && burnWindowHours <= 72 ? burnWindowHours : DEFAULT_CONFIG.burnWindowHours,
    budgets,
    pricing: sanitizePricingMap(src.pricing),
    ignoreWorkspaces,
  };
}

let cachedSig = '';
let cachedCfg = null;

export function loadUserConfig({ configPath = getConfigPath(), bypassCache = false } = {}) {
  try {
    const st = fs.statSync(configPath);
    const sig = `${configPath}|${st.size}|${Math.round(st.mtimeMs)}`;
    if (!bypassCache && cachedCfg && sig === cachedSig) return cachedCfg;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const norm = normalizeUserConfig(raw);
    if (!bypassCache) {
      cachedSig = sig;
      cachedCfg = norm;
    }
    return norm;
  } catch {
    return normalizeUserConfig(null);
  }
}

export function buildDefaultConfigTemplate() {
  return JSON.stringify(
    {
      currency: 'USD',
      cnyRate: 7.2,
      burnWindowHours: 5,
      budgets: { today: 15, d7: 80, d30: 250 },
      pricing: {
        'custom-model-example': { input: 1.5, cacheRead: 0.15, output: 8.0 },
      },
      ignoreWorkspaces: [],
    },
    null,
    2,
  ) + '\n';
}

export function initUserConfigFile({ configPath = getConfigPath(), force = false } = {}) {
  if (!force && fs.existsSync(configPath)) {
    return { path: configPath, created: false };
  }
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, buildDefaultConfigTemplate(), 'utf8');
  cachedSig = '';
  cachedCfg = null;
  return { path: configPath, created: true };
}
