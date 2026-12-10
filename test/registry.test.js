import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupNpm, npmUrl } from '../src/registry/npm.js';
import { lookupPypi } from '../src/registry/pypi.js';
import { lookupAll } from '../src/registry/index.js';
import { checkExists } from '../src/checks/exists.js';

// A pretend internet: these tests never touch the real network.
function fakeFetch(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return new Response('not found', { status: 404 });
    if (body instanceof Error) throw body;
    if (typeof body === 'number') return new Response('oops', { status: body });
    return new Response(JSON.stringify(body), { status: 200 });
  };
}

test('npm: scoped names are encoded in the URL', () => {
  assert.equal(npmUrl('@types/node'), 'https://registry.npmjs.org/@types%2Fnode');
});

test('npm: an existing package returns its creation date and latest version', async () => {
  const fetchFn = fakeFetch({
    'https://registry.npmjs.org/left-pad': {
      versions: { '1.3.0': {} },
      time: { created: '2014-03-01T00:00:00.000Z' },
      'dist-tags': { latest: '1.3.0' },
    },
  });
  const info = await lookupNpm('left-pad', { fetchFn });
  assert.deepEqual(info, { status: 'exists', created: '2014-03-01T00:00:00.000Z', latest: '1.3.0' });
});

test('npm: a 404 means the package is missing', async () => {
  const info = await lookupNpm('made-up-thing', { fetchFn: fakeFetch({}) });
  assert.equal(info.status, 'missing');
});

test('npm: an unpublished package counts as missing', async () => {
  const fetchFn = fakeFetch({ 'https://registry.npmjs.org/gone': { time: { unpublished: { time: '2020-01-01' } } } });
  const info = await lookupNpm('gone', { fetchFn });
  assert.deepEqual(info, { status: 'missing', note: 'it was unpublished' });
});

test('pypi: creation date is the earliest upload', async () => {
  const fetchFn = fakeFetch({
    'https://pypi.org/pypi/requests/json': {
      info: { version: '2.32.0' },
      releases: {
        '2.0.0': [{ upload_time_iso_8601: '2013-09-24T00:00:00Z' }],
        '0.2.0': [{ upload_time_iso_8601: '2011-02-14T00:00:00Z' }],
      },
    },
  });
  const info = await lookupPypi('requests', { fetchFn });
  assert.deepEqual(info, { status: 'exists', created: '2011-02-14T00:00:00Z', latest: '2.32.0' });
});

test('a network failure is an error, never "missing"', async () => {
  const fetchFn = fakeFetch({ 'https://pypi.org/pypi/flask/json': new Error('getaddrinfo ENOTFOUND') });
  const info = await lookupPypi('flask', { fetchFn });
  assert.equal(info.status, 'error');
  assert.match(info.error, /ENOTFOUND/);
});

test('a server error (HTTP 500) is an error, never "missing"', async () => {
  const fetchFn = fakeFetch({ 'https://registry.npmjs.org/express': 500 });
  const info = await lookupNpm('express', { fetchFn });
  assert.deepEqual(info, { status: 'error', error: 'HTTP 500' });
});

test('lookupAll keeps results in the same order as the input', async () => {
  const fetchFn = fakeFetch({ 'https://registry.npmjs.org/b': { versions: { '1.0.0': {} }, time: {} } });
  const deps = [
    { name: 'a', ecosystem: 'npm' },
    { name: 'b', ecosystem: 'npm' },
    { name: 'c', ecosystem: 'npm' },
  ];
  const infos = await lookupAll(deps, { fetchFn, concurrency: 2 });
  assert.deepEqual(infos.map((i) => i.status), ['missing', 'exists', 'missing']);
});

test('checkExists: explains missing packages and ignores existing ones', () => {
  const dep = { name: 'x', ecosystem: 'pypi' };
  assert.equal(checkExists(dep, { status: 'exists' }), null);
  assert.match(checkExists(dep, { status: 'missing' }).message, /does not exist on PyPI/);
  assert.equal(checkExists(dep, { status: 'error', error: 'timeout' }).level, 'unknown');
});
