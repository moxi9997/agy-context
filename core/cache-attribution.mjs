/**
 * AGY Context — 5-Cause Prompt Cache Drop Root-Cause Attribution Engine.
 * Classifies steep hit-rate drops into: model_switch, compaction, ttl_expired, large_injection, prefix_shift.
 */

export function classifyCacheDrop({
  turnIdx,
  turnNum,
  stepIndex,
  ts,
  prevHitRate,
  hitRate,
  ctxTokens,
  deltaTokens,
  gapSec,
  modelName,
  prevModelName,
  modelSwitched,
  isCompact,
  compactionSaved,
  lastToolName,
}) {
  const lostCacheTok = Math.max(0, Math.round(ctxTokens * (prevHitRate - hitRate)));
  let causeCode = 'prefix_shift';
  let causeLabel = '前缀变更';
  let causeDetail = '提示词前缀、系统规则或工具定义发生变化';
  let suggestion = '检查是否中途新加载技能/MCP 工具或修改了系统指令';

  if (modelSwitched) {
    causeCode = 'model_switch';
    causeLabel = '切换模型';
    causeDetail = `模型从 ${prevModelName} 切换为 ${modelName}`;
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
  } else if (deltaTokens > 15_000) {
    causeCode = 'large_injection';
    causeLabel = '大体积注入';
    causeDetail = `单步新增约 +${Math.round(deltaTokens / 1000)}k tok（${lastToolName || '工具输出'}）`;
    suggestion = '读取大文件建议指定起止行号，或限制命令输出行数减少上下文膨胀';
  }

  return {
    turn_idx: turnIdx,
    turn_num: Math.max(1, turnNum),
    step_index: stepIndex,
    ts,
    prev_hit_rate: Math.round(prevHitRate * 1000) / 1000,
    hit_rate: Math.round(hitRate * 1000) / 1000,
    drop_pct: Math.round((prevHitRate - hitRate) * 1000) / 10,
    lost_cache_tokens: lostCacheTok,
    context_tokens: ctxTokens,
    delta_tokens: deltaTokens,
    gap_sec: gapSec,
    model: modelName,
    prev_model: prevModelName,
    cause_code: causeCode,
    cause_label: causeLabel,
    cause_detail: causeDetail,
    suggestion,
  };
}
