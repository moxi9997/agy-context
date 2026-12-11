/**
 * AGY Context — Multi-Agent Telemetry Adapter Registry.
 */

import { createAntigravityAdapter } from './antigravity.mjs';
import { createDefaultExternalAdapters } from './jsonl-agent.mjs';

const registry = new Map();

export function registerAdapter(adapter) {
  if (!adapter || typeof adapter.id !== 'string' || typeof adapter.detect !== 'function') {
    throw new Error('Adapter must provide string `id` and function `detect()`');
  }
  registry.set(adapter.id, adapter);
  return adapter;
}

export function listAdapters() {
  return Array.from(registry.values());
}

export function detectAllAdapters() {
  return listAdapters().map((a) => ({
    id: a.id,
    name: a.name,
    kind: a.kind || 'custom',
    primary: Boolean(a.primary),
    ...a.detect(),
  }));
}

// Register built-in read-only adapters
registerAdapter(createAntigravityAdapter());
for (const ext of createDefaultExternalAdapters()) {
  registerAdapter(ext);
}
