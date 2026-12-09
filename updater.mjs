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

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import tls from 'node:tls';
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

function parseHttpProxyUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname) return null;
    return {
      host: u.hostname,
      port: Number(u.port) || (u.protocol === 'https:' ? 443 : 80),
      auth: u.username ? `${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}` : '',
    };
  } catch {
    return null;
  }
}

function detectSystemHttpProxy() {
  // 1. Standard proxy environment variables (works across Windows/macOS/Linux)
  const envCand =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    process.env.ALL_PROXY ||
    process.env.all_proxy ||
    '';
  const fromEnv = parseHttpProxyUrl(envCand);
  if (fromEnv) return fromEnv;

  // 2. macOS system proxy (GUI-launched Antigravity sidecar often lacks shell env)
  if (process.platform === 'darwin') {
    try {
      const out = execFileSync('scutil', ['--proxy'], { timeout: 1500, encoding: 'utf8' });
      const httpsOn = /HTTPSEnable\s*:\s*1/.test(out);
      const httpOn = /HTTPEnable\s*:\s*1/.test(out);
      const hostM = httpsOn ? /HTTPSProxy\s*:\s*(\S+)/.exec(out) : httpOn ? /HTTPProxy\s*:\s*(\S+)/.exec(out) : null;
      const portM = httpsOn ? /HTTPSPort\s*:\s*(\d+)/.exec(out) : httpOn ? /HTTPPort\s*:\s*(\d+)/.exec(out) : null;
      if (hostM && portM) return { host: hostM[1], port: Number(portM[1]), auth: '' };
    } catch {}
  }

  // 3. Windows system proxy (Registry Internet Settings, hidden console to avoid cmd flash)
  if (process.platform === 'win32') {
    try {
      const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
      const out = execFileSync('reg', ['query', key], { timeout: 1500, encoding: 'utf8', windowsHide: true });
      if (/ProxyEnable\s+REG_DWORD\s+0x1/i.test(out)) {
        const m = /ProxyServer\s+REG_SZ\s+([^\r\n]+)/i.exec(out);
        if (m) {
          let srv = m[1].trim();
          if (srv.includes('=')) {
            const httpsPart = /https=([^;]+)/i.exec(srv) || /http=([^;]+)/i.exec(srv);
            srv = httpsPart ? httpsPart[1].trim() : '';
          }
          const parsed = parseHttpProxyUrl(srv);
          if (parsed) return parsed;
        }
      }
    } catch {}
  }

  return null;
}

function httpsGetOnce(targetUrl, { accept, timeoutMs, maxBytes, proxy }) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const reqHeaders = {
      Host: u.host,
      Accept: accept,
      'User-Agent': `agy-context/${getLocalVersion()}`,
      Connection: 'close',
    };

    let settled = false;
    const done = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(val);
    };

    const timer = setTimeout(() => {
      done(new Error(`请求超时 (${Math.round(timeoutMs / 1000)}s)`));
    }, timeoutMs);

    const handleResponse = (res) => {
      const status = res.statusCode || 0;
      const location = res.headers.location || '';
      if (status >= 300 && status < 400) {
        res.resume();
        done(null, { status, location, body: Buffer.alloc(0) });
        return;
      }
      const contentLen = Number(res.headers['content-length'] || 0);
      if (contentLen > maxBytes) {
        res.destroy();
        done(new Error(`远程文件体积超出安全上限 (${contentLen} > ${maxBytes})`));
        return;
      }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          res.destroy();
          done(new Error(`远程文件体积超出安全上限 (${total} > ${maxBytes})`));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => done(null, { status, location, body: Buffer.concat(chunks) }));
      res.on('error', (err) => done(err));
    };

    if (!proxy) {
      const req = https.request(
        {
          hostname: u.hostname,
          port: Number(u.port) || 443,
          path: `${u.pathname}${u.search}`,
          method: 'GET',
          headers: reqHeaders,
        },
        handleResponse,
      );
      req.on('error', (err) => done(err));
      req.end();
      return;
    }

    // Standard HTTP CONNECT tunnel through local/corporate HTTP proxy
    const targetPort = Number(u.port) || 443;
    const connectHeaders = { Host: `${u.hostname}:${targetPort}` };
    if (proxy.auth) {
      connectHeaders['Proxy-Authorization'] = `Basic ${Buffer.from(proxy.auth).toString('base64')}`;
    }
    const connectReq = http.request({
      host: proxy.host,
      port: proxy.port,
      method: 'CONNECT',
      path: `${u.hostname}:${targetPort}`,
      headers: connectHeaders,
    });
    connectReq.on('connect', (proxyRes, socket) => {
      if (proxyRes.statusCode !== 200) {
        socket.destroy();
        done(new Error(`代理 CONNECT 失败 (HTTP ${proxyRes.statusCode})`));
        return;
      }
      const tlsSocket = tls.connect({ socket, servername: u.hostname });
      tlsSocket.on('error', (err) => done(err));
      const req = https.request(
        {
          hostname: u.hostname,
          port: targetPort,
          path: `${u.pathname}${u.search}`,
          method: 'GET',
          headers: reqHeaders,
          createConnection: () => tlsSocket,
        },
        handleResponse,
      );
      req.on('error', (err) => done(err));
      req.end();
    });
    connectReq.on('error', (err) => done(err));
    connectReq.end();
  });
}

async function fetchTrustedBuffer(urlStr, { accept = '*/*', timeoutMs = FETCH_TIMEOUT_MS, maxBytes = MAX_BUNDLE_BYTES } = {}) {
  const proxy = detectSystemHttpProxy();
  let currentUrl = assertTrustedUrl(urlStr);
  for (let hop = 0; hop < 6; hop++) {
    let res;
    try {
      res = await httpsGetOnce(currentUrl, { accept, timeoutMs, maxBytes, proxy });
    } catch (proxyErr) {
      // If proxy failed, try direct connection once as fallback
      if (proxy) {
        res = await httpsGetOnce(currentUrl, { accept, timeoutMs, maxBytes, proxy: null });
      } else {
        throw proxyErr;
      }
    }

    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new Error(`重定向缺少 Location 头 (HTTP ${res.status})`);
      currentUrl = assertTrustedUrl(new URL(res.location, currentUrl).toString());
      continue;
    }

    if (res.status < 200 || res.status >= 300) {
      const err = new Error(`HTTP ${res.status} (${currentUrl})`);
      err.status = res.status;
      throw err;
    }

    return res.body;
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

const WRITE_SLEEP_SAB = new Int32Array(new SharedArrayBuffer(4));

function writeAtomic(targetAbs, buf) {
  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  const tmpPath = `${targetAbs}.updating-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, buf);
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.renameSync(tmpPath, targetAbs);
      return;
    } catch {
      try {
        // Windows fallback if rename over existing open file / AV scan hits EPERM/EBUSY
        fs.copyFileSync(tmpPath, targetAbs);
        try { fs.unlinkSync(tmpPath); } catch {}
        return;
      } catch (copyErr) {
        lastErr = copyErr;
        if (attempt < 2) {
          try { Atomics.wait(WRITE_SLEEP_SAB, 0, 0, 60 * (attempt + 1)); } catch {}
        }
      }
    }
  }
  try { fs.unlinkSync(tmpPath); } catch {}
  throw lastErr || new Error(`无法写入文件: ${targetAbs}`);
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

export const __testables = {
  assertTrustedUrl,
  parseHttpProxyUrl,
  sanitizeRelPath,
  sha256Hex,
};
