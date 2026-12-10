import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runHook } from '../src/hook.js';

const NOW = new Date('2026-12-10T00:00:00Z');

// A pretend internet that also counts how many requests were made.
function fakeFetch(routes) {
  const fn = async (url) => {
    fn.calls++;
    const body = routes[url];
    if (body === undefined) return new Response('not found', { status: 404 });
    if (body instanceof Error) throw body;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  fn.calls = 0;
  return fn;
}

const ROUTES = {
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
};

const event = (command, tool = 'Bash') => JSON.stringify({ tool_name: tool, tool_input: { command } });

async function hook(input, routes = ROUTES) {
  const fetchFn = fakeFetch(routes);
  let message = '';
  const code = await runHook({ input, fetchFn, now: NOW, writeError: (t) => (message += t) });
  return { code, message, calls: fetchFn.calls };
}

test('blocks a lookalike package and explains why', async () => {
  const r = await hook(event('npm install expresss'));
  assert.equal(r.code, 2);
  assert.match(r.message, /npm package "expresss"/);
  assert.match(r.message, /Did you mean "express"\?/);
});

test('blocks a package that does not exist (also for the PowerShell tool)', async () => {
  const r = await hook(event('npm install made-up-helper-xyz; npm test', 'PowerShell'));
  assert.equal(r.code, 2);
  assert.match(r.message, /does not exist on npm/);
});

test('lets a safe install through', async () => {
  assert.equal((await hook(event('npm install express'))).code, 0);
});

test('commands that install nothing pass without any network request', async () => {
  const r = await hook(event('git status && npm test'));
  assert.equal(r.code, 0);
  assert.equal(r.calls, 0);
});

test('other tools, broken input and network failures never block', async () => {
  assert.equal((await hook(JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'x' } }))).code, 0);
  assert.equal((await hook('this is not json')).code, 0);
  const offline = { 'https://registry.npmjs.org/expresss': new Error('ENOTFOUND') };
  // expresss is still a lookalike, but without registry data it is only "medium", so it is not blocked.
  assert.equal((await hook(event('npm install expresss'), offline)).code, 0);
});

test('input starting with a byte-order mark (as PowerShell sends it) still works', async () => {
  assert.equal((await hook('\uFEFF' + event('npm install expresss'))).code, 2);
});
