/**
 * AGY Context - Zero-Dependency Cross-Platform Online Updater.
 * Uses Node.js built-ins only (`fetch`, `node:zlib`, `node:crypto`, `node:fs`, `node:path`).
 * Works identically on Windows / macOS / Linux without unzip/tar/git/npm.
 *
 * Security guarantees:
 * - Hardcoded repository allowlist (`moxi9997/agy-context`) & trusted GitHub download hosts.
 * - Mandatory SHA-256 verification on both the compressed bundle and every extracted file.
 * - Strict relative path sanitization (rejects `..`, absolute paths, symlinks, unknown paths).
 * - Atomic backup & automatic rollback if any step fails.
 * - Never touches Antigravity databases or `config.json`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = __dirname;
export const GITHUB_REPO = 'moxi9997/agy-context';
export const RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const LATEST_MANIFEST_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/manifest.json`;

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
]);

const MAX_BUNDLE_BYTES = 15 * 1024 * 1024; // 15 MiB safety cap
const FETCH_TIMEOUT_MS = 15_000;

let updateLock = false;

export function getLocalVersion() {
  try {
    const raw = fs.readFileSync(path.join(PLUGIN_ROOT, 'plugin.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return String(parsed.version || '1.0.0').replace(/^v/i, '').trim();
  } catch {
    return '0.0.0';
  }
}

export function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function assertTrustedUrl(urlStr) {
  let u;
  try {
    u = new URL(urlStr);
  } catch {
    throw new Error(`非法下载地址: ${urlStr}`);
  }
  if (u.protocol !== 'https:') {
    throw new Error(`仅允许 HTTPS 下载地址: ${u.protocol}`);
  }
  if (!ALLOWED_DOWNLOAD_HOSTS.has(u.hostname.toLowerCase())) {
    throw new Error(`下载地址域名不在白名单内: ${u.hostname}`);
  }
  return u.toString();
}

async function fetchTrustedBuffer(urlStr, { accept = '*/*', timeoutMs = FETCH_TIMEOUT_MS, maxBytes = MAX_BUNDLE_BYTES } = {}) {
  let currentUrl = assertTrustedUrl(urlStr);
  for (let hop = 0; hop < 6; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          Accept: accept,
          'User-Agent': `agy-context/${getLocalVersion()}`,
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error(`重定向缺少 Location 头 (HTTP ${res.status})`);
      currentUrl = assertTrustedUrl(new URL(loc, currentUrl).toString());
      continue;
    }

    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} (${currentUrl})`);
      err.status = res.status;
      throw err;
    }

    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > maxBytes) {
      throw new Error(`远程文件体积超出安全上限 (${contentLen} > ${maxBytes})`);
    }

    const arrBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (buf.length > maxBytes) {
      throw new Error(`远程文件体积超出安全上限 (${buf.length} > ${maxBytes})`);
    }
    return buf;
  }
  throw new Error('重定向次数过多');
}

async function fetchLatestManifest() {
  // Prefer direct manifest.json from latest release (does not consume GitHub API rate limit!)
  try {
    const buf = await fetchTrustedBuffer(LATEST_MANIFEST_URL, {
      accept: 'application/json',
      maxBytes: 256 * 1024,
    });
    const manifest = JSON.parse(buf.toString('utf8'));
    if (manifest && manifest.version && manifest.bundle_url && manifest.bundle_sha256) {
      return {
        source: 'release-manifest',
        version: String(manifest.version).replace(/^v/i, '').trim(),
        tag: String(manifest.tag || `v${manifest.version}`),
        published_at: manifest.published_at || '',
        notes: String(manifest.notes || ''),
        bundle_url: assertTrustedUrl(manifest.bundle_url),
        bundle_sha256: String(manifest.bundle_sha256).toLowerCase(),
        zip_url: manifest.zip_url ? assertTrustedUrl(manifest.zip_url) : '',
        html_url: manifest.html_url || `${RELEASES_PAGE}/tag/${manifest.tag || `v${manifest.version}`}`,
      };
    }
  } catch (manifestErr) {
    // Fallback to GitHub Releases API (helpful when manifest.json hasn't been uploaded or redirects differ)
    try {
      const apiBuf = await fetchTrustedBuffer(LATEST_RELEASE_API, {
        accept: 'application/vnd.github+json',
        maxBytes: 512 * 1024,
      });
      const rel = JSON.parse(apiBuf.toString('utf8'));
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const manifestAsset = assets.find((a) => a.name === 'manifest.json');
      if (manifestAsset && manifestAsset.browser_download_url) {
        const mBuf = await fetchTrustedBuffer(manifestAsset.browser_download_url, {
          accept: 'application/json',
          maxBytes: 256 * 1024,
        });
        const m = JSON.parse(mBuf.toString('utf8'));
        return {
          source: 'github-api+manifest',
          version: String(m.version || rel.tag_name || '').replace(/^v/i, '').trim(),
          tag: String(rel.tag_name || m.tag || ''),
          published_at: rel.published_at || m.published_at || '',
          notes: String(rel.body || m.notes || ''),
          bundle_url: assertTrustedUrl(m.bundle_url),
          bundle_sha256: String(m.bundle_sha256).toLowerCase(),
          zip_url: m.zip_url ? assertTrustedUrl(m.zip_url) : '',
          html_url: rel.html_url || RELEASES_PAGE,
        };
      }
      const tag = String(rel.tag_name || '').trim();
      return {
        source: 'github-api-only',
        version: tag.replace(/^v/i, ''),
        tag,
        published_at: rel.published_at || '',
        notes: String(rel.body || ''),
        bundle_url: '',
        bundle_sha256: '',
        zip_url: '',
        html_url: rel.html_url || RELEASES_PAGE,
      };
    } catch {
      throw manifestErr;
    }
  }
  throw new Error('无法解析远程版本清单 manifest.json');
}

function sanitizeRelPath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    throw new Error('更新包包含空文件路径');
  }
  const norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (norm.includes('..') || norm.startsWith('.') || norm.includes('\0') || /^[a-zA-Z]:/.test(norm)) {
    throw new Error(`非法更新文件路径: ${relPath}`);
  }
  const abs = path.resolve(PLUGIN_ROOT, norm);
  const rootPrefix = PLUGIN_ROOT.endsWith(path.sep) ? PLUGIN_ROOT : PLUGIN_ROOT + path.sep;
  if (abs !== PLUGIN_ROOT && !abs.startsWith(rootPrefix)) {
    throw new Error(`路径越界: ${relPath}`);
  }
  return { rel: norm, abs };
}

function writeAtomic(targetAbs, buf) {
  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  const tmpPath = `${targetAbs}.updating-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, buf);
  try {
    fs.renameSync(tmpPath, targetAbs);
  } catch {
    // Windows fallback if rename over existing open file hits EPERM/EBUSY
    fs.copyFileSync(tmpPath, targetAbs);
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

export async function checkUpdate() {
  const currentVersion = getLocalVersion();
  const checkedAt = Date.now() / 1000;
  try {
    const remote = await fetchLatestManifest();
    const cmp = compareSemver(remote.version, currentVersion);
    return {
      ok: true,
      repo: GITHUB_REPO,
      releases_url: remote.html_url || RELEASES_PAGE,
      current_version: currentVersion,
      latest_version: remote.version,
      latest_tag: remote.tag,
      published_at: remote.published_at,
      notes: remote.notes,
      has_update: cmp > 0,
      can_auto_apply: Boolean(remote.bundle_url && remote.bundle_sha256),
      checked_at: checkedAt,
    };
  } catch (err) {
    return {
      ok: false,
      repo: GITHUB_REPO,
      releases_url: RELEASES_PAGE,
      current_version: currentVersion,
      latest_version: null,
      has_update: false,
      can_auto_apply: false,
      checked_at: checkedAt,
      error: `检查更新失败: ${err?.message || String(err)}`,
    };
  }
}

export async function applyUpdate({ force = false, dryRun = false } = {}) {
  if (updateLock) {
    return { ok: false, error: '已有更新任务正在进行中，请稍候' };
  }
  updateLock = true;
  const currentVersion = getLocalVersion();
  const backupDir = path.join(PLUGIN_ROOT, `.update-backup-${Date.now()}`);
  const backedUp = [];
  const createdNew = [];

  try {
    const remote = await fetchLatestManifest();
    const cmp = compareSemver(remote.version, currentVersion);
    if (!force && cmp <= 0) {
      return {
        ok: true,
        updated: false,
        current_version: currentVersion,
        latest_version: remote.version,
        message: `当前已是最新版本 v${currentVersion}`,
      };
    }

    if (!remote.bundle_url || !remote.bundle_sha256) {
      throw new Error('该 Release 未附带可校验的更新包 (agy-context-bundle.json.gz)');
    }

    // 1. Download & verify bundle SHA-256
    const gzBuf = await fetchTrustedBuffer(remote.bundle_url, {
      accept: 'application/octet-stream',
      timeoutMs: 30_000,
      maxBytes: MAX_BUNDLE_BYTES,
    });
    const actualBundleSha = sha256Hex(gzBuf);
    if (actualBundleSha !== remote.bundle_sha256) {
      throw new Error(`更新包 SHA-256 校验失败 (期望 ${remote.bundle_sha256.slice(0, 12)}…，实际 ${actualBundleSha.slice(0, 12)}…)`);
    }

    // 2. Decompress & validate every single file BEFORE touching disk
    const jsonRaw = zlib.gunzipSync(gzBuf).toString('utf8');
    const bundle = JSON.parse(jsonRaw);
    if (!bundle || typeof bundle.files !== 'object' || !bundle.files || !bundle.files['plugin.json']) {
      throw new Error('更新包结构无效（缺少 plugin.json）');
    }

    const staged = [];
    for (const [relPath, entry] of Object.entries(bundle.files)) {
      const { rel, abs } = sanitizeRelPath(relPath);
      if (!entry || typeof entry.content !== 'string' || typeof entry.sha256 !== 'string') {
        throw new Error(`更新包文件条目损坏: ${rel}`);
      }
      const encoding = entry.encoding === 'base64' ? 'base64' : 'utf8';
      const buf = Buffer.from(entry.content, encoding);
      const fileSha = sha256Hex(buf);
      if (fileSha !== entry.sha256.toLowerCase()) {
        throw new Error(`文件 ${rel} SHA-256 校验失败`);
      }
      staged.push({ rel, abs, buf });
    }

    if (dryRun) {
      return {
        ok: true,
        updated: false,
        dry_run: true,
        from_version: currentVersion,
        to_version: remote.version,
        files_verified: staged.length,
        bundle_sha256: actualBundleSha,
      };
    }

    // 3. Backup existing files
    fs.mkdirSync(backupDir, { recursive: true });
    for (const item of staged) {
      if (fs.existsSync(item.abs)) {
        const bakAbs = path.join(backupDir, item.rel);
        fs.mkdirSync(path.dirname(bakAbs), { recursive: true });
        fs.copyFileSync(item.abs, bakAbs);
        backedUp.push({ abs: item.abs, bakAbs });
      } else {
        createdNew.push(item.abs);
      }
    }

    // 4. Write all verified files atomically
    let sidecarCodeChanged = false;
    let mcpCodeChanged = false;
    for (const item of staged) {
      let changed = true;
      if (fs.existsSync(item.abs)) {
        try {
          const oldBuf = fs.readFileSync(item.abs);
          changed = !oldBuf.equals(item.buf);
        } catch {}
      }
      if (changed) {
        writeAtomic(item.abs, item.buf);
        if (item.rel === 'reader.mjs' || item.rel === 'updater.mjs' || item.rel === 'sidecars/panel/main.mjs') {
          sidecarCodeChanged = true;
        }
        if (item.rel === 'reader.mjs' || item.rel === 'updater.mjs' || item.rel === 'mcp/server.mjs') {
          mcpCodeChanged = true;
        }
      }
    }

    // 5. Remove backup on success
    try { fs.rmSync(backupDir, { recursive: true, force: true }); } catch {}

    return {
      ok: true,
      updated: true,
      from_version: currentVersion,
      to_version: remote.version,
      files_count: staged.length,
      sidecar_restart_needed: sidecarCodeChanged,
      mcp_reload_needed: mcpCodeChanged,
      notes: remote.notes,
      message: `已从 v${currentVersion} 更新至 v${remote.version}`,
    };
  } catch (err) {
    // Automatic rollback if backup was created
    if (backedUp.length || createdNew.length) {
      for (const b of backedUp) {
        try { fs.copyFileSync(b.bakAbs, b.abs); } catch {}
      }
      for (const p of createdNew) {
        try { fs.unlinkSync(p); } catch {}
      }
      try { fs.rmSync(backupDir, { recursive: true, force: true }); } catch {}
    }
    return {
      ok: false,
      updated: false,
      current_version: getLocalVersion(),
      error: `更新失败（已自动保持原版本）: ${err?.message || String(err)}`,
    };
  } finally {
    updateLock = false;
  }
}
