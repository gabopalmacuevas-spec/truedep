import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Runs the real "vibecheck" command and returns { status, stdout, stderr }.
// These tests use --offline, so they never touch the network.
const run = (...args) => spawnSync(process.execPath, ['bin/cli.js', ...args], { encoding: 'utf8' });

test('--version prints name and version', () => {
  const r = run('--version');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^vibecheck-cli 0\.1\.0/);
});

test('--help explains the options and exit codes', () => {
  const r = run('--help');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--fail-on/);
  assert.match(r.stdout, /Exit codes/);
});

test('bad input exits with code 2', () => {
  assert.equal(run('--bogus').status, 2);
  assert.equal(run('no-such-folder').status, 2);
  assert.equal(run('--fail-on', 'sometimes').status, 2);
  assert.equal(run('a', 'b').status, 2);
});

test('--offline --json on the example project gives a FAIL report', () => {
  const r = run('examples/bad-project', '--offline', '--json');
  assert.equal(r.status, 1);
  const report = JSON.parse(r.stdout);
  assert.equal(report.tool, 'vibecheck');
  assert.equal(report.target, 'examples/bad-project');
  assert.equal(report.offline, true);
  assert.equal(report.verdict, 'fail');
  assert.equal(report.summary.secrets, 4);
  const expresss = report.packages.find((p) => p.name === 'expresss');
  assert.deepEqual(expresss.findings.map((f) => f.id), ['lookalike']);
});

test('--fail-on never always exits 0, --fail-on medium is stricter', () => {
  assert.equal(run('examples/bad-project', '--offline', '--fail-on', 'never').status, 0);
  assert.equal(run('examples/bad-project', '--offline', '--fail-on', 'medium').status, 1);
});

test('a clean folder passes with exit code 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vibecheck-'));
  try {
    writeFileSync(join(dir, 'index.js'), 'console.log("hello");\n');
    const r = run(dir, '--offline');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /PASS: nothing risky found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('"check" mode: names before installing (offline)', () => {
  const r = run('check', 'expresss', 'react', '--offline');
  assert.equal(r.status, 0); // offline, a lookalike is only a warning
  assert.match(r.stdout, /checking 2 packages before installing/);
  assert.match(r.stdout, /WARN\s+\[npm\] expresss/);
  assert.equal(run('check').status, 2);
  assert.equal(run('check', 'not/a/valid/name').status, 2);
});

test('"hook" mode: reads a tool call on standard input', () => {
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls -la' } });
  const r = spawnSync(process.execPath, ['bin/cli.js', 'hook'], { input, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});
