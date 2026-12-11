/**
 * AGY Context — Rolling Window Burn-Rate & Quota Projection Engine.
 * Tracks rolling N-hour (default 5h) token velocity, reference spend rate, and projected budget burn.
 */

export function computeBurnRate(sessions = [], { windowHours = 5, nowSec = Date.now() / 1000, dailyBudgetUsd = 15 } = {}) {
  const winHrs = Math.max(1, Math.min(72, Number(windowHours) || 5));
  const winSec = winHrs * 3600;
  const cutoffSec = nowSec - winSec;

  const matched = [];
  let totalTokens = 0;
  let totalCostUsd = 0;
  let totalSavingsUsd = 0;
  let totalTurns = 0;
  let runningCount = 0;
  let earliestTs = null;
  let latestTs = null;

  for (const s of Array.isArray(sessions) ? sessions : []) {
    const ts = Number(s.updated_ts || s.db_mtime || s.created_ts || 0);
    if (!ts || ts < cutoffSec) continue;
    matched.push(s);
    totalTokens += Number(s.total_tokens || 0);
    totalCostUsd += Number(s.estimated_cost_usd || 0);
    totalSavingsUsd += Number(s.estimated_cache_savings_usd || 0);
    totalTurns += Number(s.turns || 0);
    if (s.is_running) runningCount++;
    if (earliestTs === null || ts < earliestTs) earliestTs = ts;
    if (latestTs === null || ts > latestTs) latestTs = ts;
  }

  const activeSpanHours = matched.length
    ? Math.max(0.25, Math.min(winHrs, (nowSec - (earliestTs || cutoffSec)) / 3600))
    : winHrs;

  const tokensPerMin = Math.round(totalTokens / (activeSpanHours * 60));
  const usdPerHour = Math.round((totalCostUsd / activeSpanHours) * 100) / 100;
  const projected24hUsd = Math.round(usdPerHour * 8 * 100) / 100; // 8 active coding hours/day estimate
  const budgetCap = Math.max(0.01, Number(dailyBudgetUsd) || 15);
  const windowBudgetPct = Math.round((totalCostUsd / budgetCap) * 1000) / 10;
  const hoursToBudgetCap = usdPerHour > 0.01 && totalCostUsd < budgetCap
    ? Math.round(((budgetCap - totalCostUsd) / usdPerHour) * 10) / 10
    : (totalCostUsd >= budgetCap ? 0 : null);

  const level = windowBudgetPct >= 90 ? 'danger' : windowBudgetPct >= 65 ? 'warn' : 'ok';

  return {
    window_hours: winHrs,
    sessions_count: matched.length,
    running_count: runningCount,
    total_tokens: totalTokens,
    total_turns: totalTurns,
    estimated_cost_usd: Math.round(totalCostUsd * 100) / 100,
    estimated_cache_savings_usd: Math.round(totalSavingsUsd * 100) / 100,
    tokens_per_min: tokensPerMin,
    usd_per_hour: usdPerHour,
    projected_workday_usd: projected24hUsd,
    daily_budget_usd: budgetCap,
    window_budget_pct: windowBudgetPct,
    hours_to_budget_cap: hoursToBudgetCap,
    level,
    latest_ts: latestTs,
  };
}
