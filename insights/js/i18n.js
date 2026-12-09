// Lightweight bilingual i18n helper for AGY Context Global Insights Dashboard
const APP_LANG_KEY = 'agy_ctx_lang';

function resolveInitialAppLang() {
  try {
    const saved = localStorage.getItem(APP_LANG_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {}
  try {
    const nav = String(navigator.language || '').toLowerCase();
    if (nav && !nav.startsWith('zh')) return 'en';
  } catch {}
  return 'zh';
}

let __appLang = resolveInitialAppLang();

function getAppLang() {
  return __appLang;
}

function setAppLang(next) {
  __appLang = next === 'en' ? 'en' : 'zh';
  try { localStorage.setItem(APP_LANG_KEY, __appLang); } catch {}
  document.documentElement.lang = __appLang === 'en' ? 'en' : 'zh-CN';
}

function toggleAppLang() {
  setAppLang(__appLang === 'zh' ? 'en' : 'zh');
}

function trApp(zh, en) {
  return __appLang === 'en' ? en : zh;
}

document.documentElement.lang = __appLang === 'en' ? 'en' : 'zh-CN';
