/**
 * Build AGY Context release artifacts:
 *   - dist/agy-context-bundle.json.gz  (cross-platform zero-dependency self-update bundle)
 *   - dist/manifest.json               (release metadata + SHA-256 checksums)
 *   - dist/agy-context.zip             (human-friendly manual install archive)
 *
 * Usage: node scripts/build-release.mjs [--tag v1.0.0] [--notes "..."] [--out dist]
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { assembleUiHtml } from './build-ui.mjs';
import { assembleInsightsHtml } from './build-insights.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GITHUB_REPO = 'moxi9997/agy-context';

// Keep ui.html and mcp/insights_app.html freshly assembled from modular sources before packaging
if (fs.existsSync(path.join(REPO_ROOT, 'ui', 'styles.css'))) {
  fs.writeFileSync(path.join(REPO_ROOT, 'ui.html'), assembleUiHtml(), 'utf8');
}
if (fs.existsSync(path.join(REPO_ROOT, 'insights', 'styles.css'))) {
  fs.writeFileSync(path.join(REPO_ROOT, 'mcp', 'insights_app.html'), assembleInsightsHtml(), 'utf8');
}

// Runtime plugin files distributed to end-users (explicit allowlist — never ships .git/.github/scripts/dist)
const RUNTIME_FILES = [
  'plugin.json',
  'README.md',
  'mcp_config.json',
  'reader.mjs',
  'updater.mjs',
  'cli.mjs',
  'core/config.mjs',
  'core/sqlite.mjs',
  'core/protobuf.mjs',
  'core/pricing.mjs',
  'core/diff.mjs',
  'core/cache-attribution.mjs',
  'core/health.mjs',
  'core/burn-rate.mjs',
  'core/compare.mjs',
  'core/notes.mjs',
  'core/adapters/index.mjs',
  'core/adapters/antigravity.mjs',
  'core/adapters/jsonl-agent.mjs',
  'ui.html',
  'assets/logo.svg',
  'mcp/server.mjs',
  'mcp/insights_app.html',
  'rules/AGENTS.md',
  'sidecars/panel/sidecar.json',
  'sidecars/panel/main.mjs',
];

const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff2']);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      out[k] = v;
    }
  }
  return out;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

const args = parseArgs(process.argv.slice(2));
const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
const version = String(pkgJson.version || '1.0.0').replace(/^v/i, '').trim();
const tag = args.tag || `v${version}`;
const notes = args.notes || process.env.RELEASE_NOTES || `AGY Context ${tag}`;
const outDir = path.resolve(REPO_ROOT, args.out || 'dist');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. Assemble verified bundle JSON
const filesObj = {};
for (const rel of RUNTIME_FILES) {
  const abs = path.join(REPO_ROOT, rel);
  if (!fs.existsSync(abs)) {
    throw new Error(`Missing required plugin file: ${rel}`);
  }
  const buf = fs.readFileSync(abs);
  const ext = path.extname(rel).toLowerCase();
  const isBin = BINARY_EXTS.has(ext);
  filesObj[rel] = {
    encoding: isBin ? 'base64' : 'utf8',
    sha256: sha256(buf),
    size: buf.length,
    content: buf.toString(isBin ? 'base64' : 'utf8'),
  };
}

const publishedAt = new Date().toISOString();
const bundlePayload = {
  schema_version: 1,
  name: 'agy-context',
  version,
  tag,
  published_at: publishedAt,
  files: filesObj,
};

const gzBuf = zlib.gzipSync(Buffer.from(JSON.stringify(bundlePayload), 'utf8'), { level: 9 });
const bundlePath = path.join(outDir, 'agy-context-bundle.json.gz');
fs.writeFileSync(bundlePath, gzBuf);
const bundleSha = sha256(gzBuf);

// 2. Build clean human-install zip with top-level `agy-context/` folder
const stageRoot = path.join(outDir, '_stage');
const stagePlugin = path.join(stageRoot, 'agy-context');
for (const rel of RUNTIME_FILES) {
  const dst = path.join(stagePlugin, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, rel), dst);
}
const zipPath = path.join(outDir, 'agy-context.zip');
execFileSync('zip', ['-r', '-X', zipPath, 'agy-context'], {
  cwd: stageRoot,
  env: { ...process.env, COPYFILE_DISABLE: '1' },
  stdio: 'inherit',
});
fs.rmSync(stageRoot, { recursive: true, force: true });
const zipBuf = fs.readFileSync(zipPath);
const zipSha = sha256(zipBuf);

// 3. Emit manifest.json
const baseDownload = `https://github.com/${GITHUB_REPO}/releases/download/${tag}`;
const manifest = {
  schema_version: 1,
  name: 'agy-context',
  version,
  tag,
  published_at: publishedAt,
  notes,
  files_count: RUNTIME_FILES.length,
  bundle_url: `${baseDownload}/agy-context-bundle.json.gz`,
  bundle_sha256: bundleSha,
  bundle_bytes: gzBuf.length,
  zip_url: `${baseDownload}/agy-context.zip`,
  zip_sha256: zipSha,
  zip_bytes: zipBuf.length,
  html_url: `https://github.com/${GITHUB_REPO}/releases/tag/${tag}`,
};

const manifestPath = path.join(outDir, 'manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log('Release artifacts built successfully:');
console.log(`  version : ${version} (${tag})`);
console.log(`  bundle  : ${bundlePath} (${gzBuf.length} bytes, sha256=${bundleSha.slice(0, 16)}...)`);
console.log(`  zip     : ${zipPath} (${zipBuf.length} bytes, sha256=${zipSha.slice(0, 16)}...)`);
console.log(`  manifest: ${manifestPath}`);
