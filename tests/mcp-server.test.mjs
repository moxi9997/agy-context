import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function runMcpRequests(requests, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(REPO_ROOT, 'mcp/server.mjs')], {
      cwd: REPO_ROOT,
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const responses = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`MCP server timed out. stderr=${stderr}`));
    }, 8000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
      let nl;
      while ((nl = stdout.indexOf('\n')) !== -1) {
        const line = stdout.slice(0, nl).trim();
        stdout = stdout.slice(nl + 1);
        if (!line) continue;
        try {
          responses.push(JSON.parse(line));
        } catch {}
        if (responses.length >= requests.length) {
          clearTimeout(timer);
          child.stdin.end();
          child.kill();
          resolve(responses);
        }
      }
    });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('exit', () => {
      clearTimeout(timer);
      if (responses.length < requests.length) {
        reject(new Error(`MCP server exited early (${responses.length}/${requests.length}). stderr=${stderr}`));
      }
    });

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
  });
}

test('MCP stdio server handles initialize, tools/list, resources/list, and search_sessions cleanly', async () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-mcp-test-'));
  try {
    const responses = await runMcpRequests(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
        },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'search_sessions', arguments: { query: 'test', kind: 'all', range: '7d', limit: 10 } },
        },
      ],
      { HOME: fakeHome, USERPROFILE: fakeHome }
    );

    const byId = new Map(responses.map((r) => [r.id, r]));
    assert.equal(byId.get(1)?.result?.serverInfo?.name, 'agy-context');

    const tools = byId.get(2)?.result?.tools || [];
    const toolNames = tools.map((t) => t.name);
    assert.ok(toolNames.includes('open_agy_context'), 'Missing open_agy_context tool');
    assert.ok(toolNames.includes('get_global_insights'), 'Missing get_global_insights tool');
    assert.ok(toolNames.includes('get_session_detail'), 'Missing get_session_detail tool');
    assert.ok(toolNames.includes('search_sessions'), 'Missing search_sessions tool');
    assert.ok(toolNames.includes('compare_sessions'), 'Missing compare_sessions tool');

    const resources = byId.get(3)?.result?.resources || [];
    assert.ok(resources.some((r) => r.uri === 'ui://agy-context/insights.html'), 'Missing MCP App HTML resource');

    const searchRes = byId.get(4)?.result?.structuredContent;
    assert.equal(searchRes?.ok, true);
    assert.deepEqual(searchRes?.items, []);
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('Release allowlist includes only runtime files and excludes dev/test/docs assets', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'scripts/build-release.mjs'), 'utf8');
  const m = src.match(/const RUNTIME_FILES = \[([\s\S]*?)\];/);
  assert.ok(m, 'RUNTIME_FILES not found in build-release.mjs');
  const entries = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(entries.includes('ui.html'));
  assert.ok(entries.includes('reader.mjs'));
  assert.ok(entries.includes('mcp/insights_app.html'));
  for (const rel of entries) {
    assert.ok(!rel.startsWith('tests/'), `Dev test file leaked into RUNTIME_FILES: ${rel}`);
    assert.ok(!rel.startsWith('ui/'), `Dev ui/ source leaked into RUNTIME_FILES: ${rel}`);
    assert.ok(!rel.startsWith('insights/'), `Dev insights/ source leaked into RUNTIME_FILES: ${rel}`);
    assert.ok(!rel.startsWith('docs/'), `Docs asset leaked into RUNTIME_FILES: ${rel}`);
    assert.ok(fs.existsSync(path.join(REPO_ROOT, rel)), `Missing runtime file on disk: ${rel}`);
  }
});
