/**
 * AGY Context — Cross-Session A/B Comparison Scorecard Builder.
 */

const COMPARE_SPECS = [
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

export function buildComparisonMetrics(a, b) {
  return COMPARE_SPECS.map(({ key, higherBetter }) => {
    const va = Number(a?.[key] || 0);
    const vb = Number(b?.[key] || 0);
    const delta = Math.round((vb - va) * 10000) / 10000;
    const deltaPct = va !== 0 ? Math.round(((vb - va) / Math.abs(va)) * 1000) / 10 : (vb !== 0 ? 100 : 0);
    let better = 'tie';
    if (higherBetter !== null && Math.abs(vb - va) > 1e-6) {
      better = higherBetter ? (vb > va ? 'b' : 'a') : (vb < va ? 'b' : 'a');
    }
    return { key, val_a: va, val_b: vb, delta, delta_pct: deltaPct, better };
  });
}
