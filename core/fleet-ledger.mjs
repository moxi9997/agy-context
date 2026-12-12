/**
 * AGY Context — Antigravity Subagent Fleet Total-Cost Ledger Tree & Critical Path Engine.
 * Rolls up root + all nested descendant subagent sessions into a single unified cost/token/time ledger
 * and computes the root-to-leaf Critical Path (longest sequential execution chain) + parallel speedup.
 */

function normalizeNode(raw, depth = 0, currentId = '') {
  const cid = String(raw?.conversation_id || '');
  const children = Array.isArray(raw?.children)
    ? raw.children.map((ch) => normalizeNode(ch, depth + 1, currentId))
    : [];

  const selfTokens = Math.max(0, Number(raw?.cumulative_tokens || 0));
  const selfCost = Math.max(0, Number(raw?.estimated_cost_usd || 0));
  const selfSaved = Math.max(0, Number(raw?.estimated_cache_savings_usd || 0));
  const selfDur = Math.max(0, Number(raw?.duration_sec || 0));
  const selfSteps = Math.max(0, Number(raw?.step_count || 0));
  const selfFailures = Math.max(0, Number(raw?.failure_count || 0));

  let subTokens = selfTokens;
  let subCost = selfCost;
  let subSaved = selfSaved;
  let subDurSum = selfDur;
  let subSteps = selfSteps;
  let subFailures = selfFailures;
  let subAgents = 1;
  let subRunning = raw?.is_running ? 1 : 0;
  let maxDepth = depth;

  // Critical path: self duration + longest child critical path
  let bestChildCritDur = 0;
  let bestChildPath = [];
  for (const ch of children) {
    subTokens += ch._sub_tokens;
    subCost += ch._sub_cost;
    subSaved += ch._sub_saved;
    subDurSum += ch._sub_dur_sum;
    subSteps += ch._sub_steps;
    subFailures += ch._sub_failures;
    subAgents += ch._sub_agents;
    subRunning += ch._sub_running;
    if (ch._max_depth > maxDepth) maxDepth = ch._max_depth;
    if (ch._crit_dur > bestChildCritDur || (ch._crit_dur === bestChildCritDur && ch._sub_cost > (bestChildPath[0]?._sub_cost || 0))) {
      bestChildCritDur = ch._crit_dur;
      bestChildPath = ch._crit_path;
    }
  }

  const node = {
    conversation_id: cid,
    title: String(raw?.title || cid.slice(0, 8) || 'Agent'),
    model: String(raw?.model || ''),
    depth,
    is_current: cid === currentId,
    is_running: Boolean(raw?.is_running),
    step_count: selfSteps,
    active_context_tokens: Math.max(0, Number(raw?.active_context_tokens || 0)),
    usage_pct: Number(raw?.usage_pct || 0),
    cumulative_tokens: selfTokens,
    estimated_cost_usd: Math.round(selfCost * 1000) / 1000,
    estimated_cache_savings_usd: Math.round(selfSaved * 1000) / 1000,
    cache_hit_rate: Number(raw?.cache_hit_rate || 0),
    duration_sec: Math.round(selfDur * 10) / 10,
    failure_count: selfFailures,
    share_cost_pct: 0,
    share_token_pct: 0,
    on_critical_path: false,
    children,
    _sub_tokens: subTokens,
    _sub_cost: subCost,
    _sub_saved: subSaved,
    _sub_dur_sum: subDurSum,
    _sub_steps: subSteps,
    _sub_failures: subFailures,
    _sub_agents: subAgents,
    _sub_running: subRunning,
    _max_depth: maxDepth,
    _crit_dur: Math.round((selfDur + bestChildCritDur) * 10) / 10,
    _crit_path: [],
  };
  node._crit_path = [node, ...bestChildPath];
  return node;
}

function finalizeShares(node, totalCost, totalTokens, critIds, flatList) {
  node.share_cost_pct = totalCost > 1e-6 ? Math.round((node.estimated_cost_usd / totalCost) * 1000) / 10 : 0;
  node.share_token_pct = totalTokens > 0 ? Math.round((node.cumulative_tokens / totalTokens) * 1000) / 10 : 0;
  node.on_critical_path = critIds.has(node.conversation_id);
  flatList.push(node);
  for (const ch of node.children) {
    finalizeShares(ch, totalCost, totalTokens, critIds, flatList);
  }
}

function stripInternalFields(node) {
  return {
    conversation_id: node.conversation_id,
    title: node.title,
    model: node.model,
    depth: node.depth,
    is_current: node.is_current,
    is_running: node.is_running,
    step_count: node.step_count,
    active_context_tokens: node.active_context_tokens,
    usage_pct: node.usage_pct,
    cumulative_tokens: node.cumulative_tokens,
    estimated_cost_usd: node.estimated_cost_usd,
    estimated_cache_savings_usd: node.estimated_cache_savings_usd,
    cache_hit_rate: node.cache_hit_rate,
    duration_sec: node.duration_sec,
    failure_count: node.failure_count,
    share_cost_pct: node.share_cost_pct,
    share_token_pct: node.share_token_pct,
    on_critical_path: node.on_critical_path,
    children: node.children.map(stripInternalFields),
  };
}

/**
 * Build a complete Fleet Total-Cost Ledger Tree & Critical Path analysis.
 * @param {object} rootNode - Root conversation node (either parent or current session) with nested `children`.
 * @param {string} currentConversationId - ID of the currently viewed session.
 */
export function buildFleetLedger(rootNode, currentConversationId = '') {
  if (!rootNode || !rootNode.conversation_id) {
    return {
      totals: {
        agent_count: 0,
        running_count: 0,
        max_depth: 0,
        total_tokens: 0,
        total_cost_usd: 0,
        total_cache_savings_usd: 0,
        total_steps: 0,
        total_failures: 0,
        sum_agent_sec: 0,
        critical_path_sec: 0,
        parallel_saved_sec: 0,
        parallel_speedup: 1,
      },
      critical_path: [],
      top_cost_agent: null,
      top_bottleneck_agent: null,
      tree: null,
    };
  }

  const normalized = normalizeNode(rootNode, 0, currentConversationId);
  const totalCost = Math.round(normalized._sub_cost * 1000) / 1000;
  const totalSaved = Math.round(normalized._sub_saved * 1000) / 1000;
  const totalTokens = normalized._sub_tokens;
  const sumAgentSec = Math.round(normalized._sub_dur_sum * 10) / 10;
  const critSec = Math.round(normalized._crit_dur * 10) / 10;
  const parallelSavedSec = Math.max(0, Math.round((sumAgentSec - critSec) * 10) / 10);
  const parallelSpeedup = critSec > 0.5 ? Math.round((sumAgentSec / critSec) * 100) / 100 : 1;

  const critIds = new Set(normalized._crit_path.map((n) => n.conversation_id));
  const flatList = [];
  finalizeShares(normalized, totalCost, totalTokens, critIds, flatList);

  const nonRoot = flatList.filter((n) => n.depth > 0);
  const pool = nonRoot.length ? nonRoot : flatList;
  const topCost = pool.slice().sort((a, b) => b.estimated_cost_usd - a.estimated_cost_usd || b.cumulative_tokens - a.cumulative_tokens)[0] || null;
  const topBottleneck = pool.slice().sort((a, b) => b.duration_sec - a.duration_sec || b.step_count - a.step_count)[0] || null;

  return {
    totals: {
      agent_count: normalized._sub_agents,
      running_count: normalized._sub_running,
      max_depth: normalized._max_depth,
      total_tokens: totalTokens,
      total_cost_usd: totalCost,
      total_cache_savings_usd: totalSaved,
      total_steps: normalized._sub_steps,
      total_failures: normalized._sub_failures,
      sum_agent_sec: sumAgentSec,
      critical_path_sec: critSec,
      parallel_saved_sec: parallelSavedSec,
      parallel_speedup: Math.max(1, parallelSpeedup),
    },
    critical_path: normalized._crit_path.map((n) => ({
      conversation_id: n.conversation_id,
      title: n.title,
      depth: n.depth,
      duration_sec: n.duration_sec,
      estimated_cost_usd: n.estimated_cost_usd,
      share_cost_pct: n.share_cost_pct,
    })),
    top_cost_agent: topCost
      ? {
          conversation_id: topCost.conversation_id,
          title: topCost.title,
          estimated_cost_usd: topCost.estimated_cost_usd,
          share_cost_pct: topCost.share_cost_pct,
        }
      : null,
    top_bottleneck_agent: topBottleneck
      ? {
          conversation_id: topBottleneck.conversation_id,
          title: topBottleneck.title,
          duration_sec: topBottleneck.duration_sec,
          step_count: topBottleneck.step_count,
        }
      : null,
    tree: stripInternalFields(normalized),
  };
}
