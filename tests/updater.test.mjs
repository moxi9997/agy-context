import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { __testables, compareSemver, getLocalVersion } from '../updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const { assertTrustedUrl, parseHttpProxyUrl, sanitizeRelPath, sha256Hex } = __testables;

test('compareSemver orders semantic versions accurately', () => {
  assert.equal(compareSemver('1.4.0', '1.3.4'), 1);
  assert.equal(compareSemver('v1.3.10', 'v1.3.2'), 1);
  assert.equal(compareSemver('1.3.4', '1.3.4'), 0);
  assert.equal(compareSemver('1.2.9', '1.3.0'), -1);
  assert.equal(compareSemver('2.0.0', '1.99.99'), 1);
});

test('assertTrustedUrl enforces HTTPS + GitHub host allowlist', () => {
  assert.equal(
    assertTrustedUrl('https://github.com/moxi9997/agy-context/releases/latest/download/manifest.json'),
    'https://github.com/moxi9997/agy-context/releases/latest/download/manifest.json',
  );
  assert.ok(assertTrustedUrl('https://release-assets.githubusercontent.com/some/file.gz'));
  assert.throws(() => assertTrustedUrl('http://github.com/moxi9997/agy-context'), /HTTPS/);
  assert.throws(() => assertTrustedUrl('https://evil.example.com/bundle.gz'), /白名单/);
  assert.throws(() => assertTrustedUrl('not a url'), /非法/);
});

test('sanitizeRelPath blocks traversal, drive letters, hidden paths, and null bytes', () => {
  const ok1 = sanitizeRelPath('ui.html');
  assert.equal(ok1.rel, 'ui.html');
  const ok2 = sanitizeRelPath('mcp\\server.mjs');
  assert.equal(ok2.rel, 'mcp/server.mjs');

  assert.throws(() => sanitizeRelPath('../outside.js'), /非法/);
  assert.throws(() => sanitizeRelPath('mcp/../../etc/passwd'), /非法/);
  assert.throws(() => sanitizeRelPath('.git/config'), /非法/);
  assert.throws(() => sanitizeRelPath('C:\\Windows\\win.ini'), /非法/);
  assert.throws(() => sanitizeRelPath('ui.html\0.png'), /非法/);
  assert.throws(() => sanitizeRelPath(''), /空文件路径/);
});

test('parseHttpProxyUrl parses standard proxy strings and rejects non-HTTP schemes', () => {
  assert.deepEqual(parseHttpProxyUrl('127.0.0.1:7890'), { host: '127.0.0.1', port: 7890, auth: '' });
  assert.deepEqual(parseHttpProxyUrl('http://alice:s3cr3t@proxy.corp:8080'), {
    host: 'proxy.corp',
    port: 8080,
    auth: 'alice:s3cr3t',
  });
  assert.equal(parseHttpProxyUrl('socks5://127.0.0.1:1080'), null);
  assert.equal(parseHttpProxyUrl(''), null);
});

test('getLocalVersion matches plugin.json & sha256Hex hashes deterministically', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  assert.equal(getLocalVersion(), pkg.version);
  assert.equal(sha256Hex(Buffer.from('agy-context', 'utf8')).length, 64);
});
