import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'cli.mjs');

test('cli.mjs handles --version, --help, status --json, and export --format html cleanly', () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-cli-test-'));
  const env = { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome, NO_COLOR: '1' };
  try {
    const ver = execFileSync(process.execPath, [CLI_PATH, '--version'], { env, encoding: 'utf8' }).trim();
    assert.match(ver, /^\d+\.\d+\.\d+$/);

    const help = execFileSync(process.execPath, [CLI_PATH, '--help'], { env, encoding: 'utf8' });
    assert.ok(help.includes('AGY Context CLI'));
    assert.ok(help.includes('doctor'));

    const statusJson = JSON.parse(
      execFileSync(process.execPath, [CLI_PATH, 'status', '--json'], { env, encoding: 'utf8' })
    );
    assert.equal(statusJson.active, false);

    const outHtml = path.join(fakeHome, 'report.html');
    execFileSync(process.execPath, [CLI_PATH, 'export', '--format', 'html', '--out', outHtml], { env, encoding: 'utf8' });
    const html = fs.readFileSync(outHtml, 'utf8');
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('AGY CONTEXT CLI'));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});
