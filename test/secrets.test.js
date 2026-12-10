import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanText, scanFolder, checkEnvFile, mask } from '../src/secrets/scan.js';

// Fake keys are glued together at run time, so this file never contains a full
// key-shaped string (GitHub refuses pushes that contain things that look like real keys).
const FAKE = {
  aws: 'AKIA' + 'ABCDEFGHIJKLMNOP',
  github: 'ghp_' + 'A1b2'.repeat(9),
  anthropic: 'sk-' + 'ant-' + 'Ab1'.repeat(10),
  openai: 'sk-' + 'proj-' + 'Ab1'.repeat(12),
  stripe: 'sk_' + 'live_' + 'Ab1'.repeat(8),
  google: 'AI' + 'za' + 'B1'.repeat(17) + 'C',
  slack: 'xo' + 'xb-' + '1234567890-abcdef',
  huggingface: 'hf_' + 'Ab1'.repeat(12),
};
const ids = (findings) => findings.map((f) => f.id);

test('finds each kind of provider key', () => {
  const expected = {
    aws: 'aws-access-key', github: 'github-token', anthropic: 'anthropic-key', openai: 'openai-key',
    stripe: 'stripe-live-key', google: 'google-api-key', slack: 'slack-token', huggingface: 'huggingface-token',
  };
  for (const [kind, id] of Object.entries(expected)) {
    assert.deepEqual(ids(scanText(`const k = "${FAKE[kind]}";`)), [id], kind);
  }
});

test('finds private keys and database URLs with passwords', () => {
  assert.deepEqual(ids(scanText('-----BEGIN RSA PRIVATE KEY-----')), ['private-key']);  // vibecheck:ignore
  assert.deepEqual(ids(scanText('DB = "postgres://admin:S3cretPass99@db.host:5432/app"')), ['database-url']);  // vibecheck:ignore
});

test('finds generic passwords and KEY=value lines', () => {
  assert.deepEqual(ids(scanText('password: "hunter2hunter2"')), ['generic-secret']);  // vibecheck:ignore
  assert.deepEqual(ids(scanText('API_TOKEN=abc123def456ghi789')), ['env-secret']);
});

test('ignores placeholders and values read from the environment', () => {
  const text = [
    'password = "your_password_here"',
    'apiKey: process.env.API_KEY',
    'DB = "postgres://admin:${DB_PASS}@db.host/app"',
    'TOKEN=${GITHUB_TOKEN}',
    'secret = "correcthorsebattery"', // no digits: probably not a key
    'const stripeKey = "sk_live_your_key_here";',
  ].join('\n');
  assert.deepEqual(scanText(text), []);
});

test('a line with vibecheck:ignore is skipped', () => {
  assert.deepEqual(scanText(`const k = "${FAKE.aws}"; // vibecheck:ignore`), []);
});

test('reports the right line and never the full secret', () => {
  const [f] = scanText(`line one\nline two\nconst k = "${FAKE.aws}";`, 'app.js');
  assert.equal(f.file, 'app.js');
  assert.equal(f.line, 3);
  assert.equal(f.preview, 'AKIA' + '*'.repeat(16));
  assert.ok(!f.preview.includes(FAKE.aws));
  assert.equal(mask('hunter2hunter2'), 'hun' + '*'.repeat(11));
});

test('a specific match is not reported twice by the generic rule', () => {
  assert.deepEqual(ids(scanText(`api_key = "${FAKE.openai}"`)), ['openai-key']);
});

test('scanFolder: finds the planted secrets in the example project', () => {
  const found = scanFolder('examples/bad-project');
  assert.deepEqual(found.map((f) => `${f.file}:${f.line}:${f.id}`).sort(), [
    'app.py:4:generic-secret',
    'config.js:3:aws-access-key',
    'config.js:4:database-url',
    'config.js:5:generic-secret',
  ]);
});

test('scanFolder: skips node_modules, and .env must be in .gitignore', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vibecheck-'));
  try {
    mkdirSync(join(dir, 'node_modules'));
    writeFileSync(join(dir, 'node_modules', 'lib.js'), `const k = "${FAKE.aws}";`);
    writeFileSync(join(dir, '.env'), 'DEBUG=true\n');
    assert.deepEqual(ids(scanFolder(dir)), ['env-not-ignored']);
    writeFileSync(join(dir, '.gitignore'), 'node_modules/\n.env\n');
    assert.deepEqual(checkEnvFile(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
