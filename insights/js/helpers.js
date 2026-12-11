/**
 * AGY Context — Global Insights Semantic Helper Facade.
 * Provides descriptive, auditable names over core dashboard state & rendering functions.
 */

function getDashboardState() {
  return typeof C === 'object' ? C : {};
}

function rerenderDashboard(anchorSpec) {
  if (typeof Ie === 'function') Ie(anchorSpec);
}

function switchDashboardRange(rangeName, sourceOverride) {
  if (typeof sourceOverride === 'string') C.sourceFilter = sourceOverride;
  if (typeof vz === 'function') return vz(rangeName || C.range || '7d');
}

function openDashboardSession(conversationId) {
  if (typeof _z === 'function') return _z(conversationId);
}
