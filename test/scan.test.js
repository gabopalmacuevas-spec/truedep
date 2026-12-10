import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runScan } from '../src/scan.js';
import { formatText } from '../src/report/text.js';

const NOW = new Date('2026-12-10T00:00:00Z');

// A pretend internet: these tests never touch the real network.
function fakeFetch(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(body), { status: 200 });
  };
}

const fetchFn = fakeFetch({
  'https://registry.npmjs.org/express': {
    versions: { '4.19.2': {} },
    time: { created: '2010-12-29T19:38:25.450Z' },
    'dist-tags': { latest: '4.19.2' },
  },
  'https://api.npmjs.org/downloads/point/last-week/express': { downloads: 40_000_000 },
  'https://registry.npmjs.org/expresss': {
    versions: { '0.0.0': {} },
    time: { created: '2016-08-15T00:00:00.000Z' },
    'dist-tags': { latest: '0.0.0' },
  },
  'https://api.npmjs.org/downloads/point/last-week/expresss': { downloads: 830 },
  // "ghost-pkg-xyz" is not listed, so it answers 404: missing.
});

// Makes a throwaway project folder, runs fn on it, then deletes it.
async function withProject(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'vibecheck-'));
  try {
    const deps = { express: '^4.19.2', expresss: '^1.0.0', 'ghost-pkg-xyz': '^1.0.0' };
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: deps }));
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('runScan: gives each package a status and the whole scan a verdict', async () => {
  await withProject(async (dir) => {
    const result = await runScan(dir, { fetchFn, now: NOW });
    assert.deepEqual(result.packages.map((p) => [p.name, p.status]), [
      ['express', 'ok'],
      ['expresss', 'warn'],
      ['ghost-pkg-xyz', 'missing'],
    ]);
    assert.equal(result.verdict, 'fail');
    assert.equal(result.summary.high, 2); // ghost-pkg-xyz missing + expresss lookalike
    assert.equal(result.summary.medium, 1); // expresss 0.0.0 placeholder
    assert.equal(result.packages[0].downloadsLastWeek, 40_000_000);
  });
});

test('runScan offline: registries are not asked', async () => {
  await withProject(async (dir) => {
    const result = await runScan(dir, { offline: true });
    assert.deepEqual(result.packages.map((p) => p.status), ['unchecked', 'warn', 'unchecked']);
    assert.equal(result.summary.packages.unchecked, 2);
  });
});

test('formatText: verdict on top, statuses and summary below', async () => {
  await withProject(async (dir) => {
    const result = await runScan(dir, { fetchFn, now: NOW });
    const text = formatText({ version: '0.1.0', target: 'demo', offline: false, ...result });
    const lines = text.split('\n');
    assert.equal(lines[0], 'VibeCheck 0.1.0: demo');
    assert.equal(lines[2], 'FAIL: 2 high-risk problems, 1 warning');
    assert.match(text, /MISSING\s+\[npm\] ghost-pkg-xyz/);
    assert.match(text, /No secrets found\./);
    assert.match(text, /Summary: 1 OK, 1 missing, 1 with warnings, 0 could not be checked, 0 skipped, 0 possible secrets/);
  });
});
