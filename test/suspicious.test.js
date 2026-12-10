import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSuspicious } from '../src/checks/suspicious.js';
import { weeklyDownloads, downloadsUrl } from '../src/registry/downloads.js';
import { mapLimit } from '../src/registry/limit.js';

// A fixed "today", so these tests give the same answer on any date.
const NOW = new Date('2026-12-10T00:00:00Z');
const dep = { name: 'some-pkg', ecosystem: 'npm' };
const ids = (findings) => findings.map((f) => f.id);

test('an old, popular package has no findings', () => {
  const info = { status: 'exists', created: '2015-01-01T00:00:00Z', latest: '4.19.2' };
  assert.deepEqual(checkSuspicious(dep, info, 5_000_000, NOW), []);
});

test('a brand-new package with almost no downloads is high risk', () => {
  const info = { status: 'exists', created: '2026-12-07T00:00:00Z', latest: '1.0.0' };
  const findings = checkSuspicious(dep, info, 3, NOW);
  assert.deepEqual(ids(findings), ['new-and-unpopular']);
  assert.equal(findings[0].level, 'high');
  assert.match(findings[0].message, /created 3 days ago with only 3 downloads/);
});

test('new but popular is only a medium warning', () => {
  const info = { status: 'exists', created: '2026-12-01T00:00:00Z', latest: '1.0.0' };
  const findings = checkSuspicious(dep, info, 50_000, NOW);
  assert.deepEqual(ids(findings), ['new-package']);
  assert.equal(findings[0].level, 'medium');
});

test('old but barely downloaded is a medium warning', () => {
  const info = { status: 'exists', created: '2019-01-01T00:00:00Z', latest: '1.0.0' };
  assert.deepEqual(ids(checkSuspicious(dep, info, 12, NOW)), ['low-downloads']);
});

test('unknown download count is not treated as low', () => {
  const info = { status: 'exists', created: '2019-01-01T00:00:00Z', latest: '1.0.0' };
  assert.deepEqual(checkSuspicious(dep, info, null, NOW), []);
});

test('placeholder versions are flagged', () => {
  const old = '2016-01-01T00:00:00Z';
  assert.deepEqual(ids(checkSuspicious(dep, { status: 'exists', created: old, latest: '0.0.0' }, 800, NOW)), ['placeholder-version']);
  const sec = checkSuspicious(dep, { status: 'exists', created: old, latest: '0.0.1-security' }, 800, NOW);
  assert.deepEqual(ids(sec), ['security-placeholder']);
  assert.equal(sec[0].level, 'high');
});

test('missing packages are not checked here', () => {
  assert.deepEqual(checkSuspicious(dep, { status: 'missing' }, null, NOW), []);
});

// A pretend internet: these tests never touch the real network.
function fakeFetch(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(body), { status: 200 });
  };
}

test('downloads: reads npm and PyPI download counts', async () => {
  const fetchFn = fakeFetch({
    'https://api.npmjs.org/downloads/point/last-week/@types/node': { downloads: 1234 },
    'https://pypistats.org/api/packages/requests/recent': { data: { last_week: 999 } },
  });
  assert.equal(downloadsUrl({ name: '@types/node', ecosystem: 'npm' }), 'https://api.npmjs.org/downloads/point/last-week/@types/node');
  assert.equal(await weeklyDownloads({ name: '@types/node', ecosystem: 'npm' }, { fetchFn }), 1234);
  assert.equal(await weeklyDownloads({ name: 'requests', ecosystem: 'pypi' }, { fetchFn }), 999);
});

test('downloads: unknown counts come back as null', async () => {
  assert.equal(await weeklyDownloads({ name: 'nope', ecosystem: 'pypi' }, { fetchFn: fakeFetch({}) }), null);
});

test('mapLimit keeps order and never runs more than the limit at once', async () => {
  let running = 0;
  let peak = 0;
  const out = await mapLimit([30, 10, 20, 5], async (ms) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, ms));
    running--;
    return ms * 2;
  }, 2);
  assert.deepEqual(out, [60, 20, 40, 10]);
  assert.equal(peak, 2);
});
