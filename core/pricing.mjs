/**
 * AGY Context — Tiered Model Pricing & Prompt-Cache Savings Engine.
 * Merges built-in pricing tiers with optional user overrides from `~/.agy-context.json`.
 */

import { loadUserConfig } from './config.mjs';

export const PRICE_INPUT_PER_M = 1.25;
export const PRICE_CACHE_PER_M = 0.125;
export const PRICE_OUTPUT_PER_M = 10.0;

export function getModelPricing(modelName = '', customPricing = null) {
  const m = String(modelName || '').toLowerCase();
  const overrides = customPricing ?? loadUserConfig().pricing;
  if (overrides && typeof overrides === 'object') {
    for (const [pattern, tier] of Object.entries(overrides)) {
      if (pattern && m.includes(pattern)) {
        return [tier.input, tier.cacheRead, tier.output];
      }
    }
  }
  if (m.includes('flash-lite') || m.includes('flash_lite')) return [0.1, 0.01, 0.4];
  if (m.includes('flash')) return [0.3, 0.03, 2.5];
  if (m.includes('opus')) return [15.0, 1.5, 75.0];
  if (m.includes('sonnet') || m.includes('claude')) return [3.0, 0.3, 15.0];
  if (m.includes('deepseek')) return [0.28, 0.028, 0.42];
  if (m.includes('gpt-5') || m.includes('o3')) return [2.0, 0.2, 10.0];
  return [PRICE_INPUT_PER_M, PRICE_CACHE_PER_M, PRICE_OUTPUT_PER_M];
}

export function estimateCostUsd(inp, cacheRead, out, modelName = '', customPricing = null) {
  const [pIn, pCache, pOut] = getModelPricing(modelName, customPricing);
  return (
    (Number(inp || 0) / 1_000_000) * pIn +
    (Number(cacheRead || 0) / 1_000_000) * pCache +
    (Number(out || 0) / 1_000_000) * pOut
  );
}

export function estimateCacheSavingsUsd(cacheRead, modelName = '', customPricing = null) {
  const [pIn, pCache] = getModelPricing(modelName, customPricing);
  const diff = Math.max(0, pIn - pCache);
  return (Math.max(0, Number(cacheRead || 0)) / 1_000_000) * diff;
}
