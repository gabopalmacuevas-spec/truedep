import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePackageJson } from '../src/parse/package-json.js';
import { parseRequirements, normalizePypiName } from '../src/parse/requirements.js';
import { findDependencies } from '../src/parse/index.js';

test('package.json: reads all dependency sections', () => {
  const text = JSON.stringify({
    dependencies: { a: '^1.0.0' },
    devDependencies: { b: '2.0.0' },
    peerDependencies: { c: '*' },
  });
  const deps = parsePackageJson(text);
  assert.deepEqual(deps.map((d) => [d.name, d.kind]), [['a', 'prod'], ['b', 'dev'], ['c', 'peer']]);
});

test('package.json: local and git dependencies are not from the registry', () => {
  const text = JSON.stringify({
    dependencies: { x: 'file:../x', y: 'github:me/y', z: 'me/z', ok: '^1.0.0' },
  });
  const deps = parsePackageJson(text);
  assert.deepEqual(deps.map((d) => d.fromRegistry), [false, false, false, true]);
});

test('package.json: broken JSON gives a clear error', () => {
  assert.throws(() => parsePackageJson('{ not json'), /not valid JSON/);
});

test('requirements: handles versions, extras, markers, comments and options', () => {
  const text = [
    '# comment',
    'requests==2.31.0',
    'Django>=4.2,<5.0  # inline comment',
    'uvicorn[standard]>=0.30 ; python_version >= "3.9"',
    '-r other.txt',
    '--index-url https://example.com/simple',
    'git+https://github.com/a/b.git',
    '',
    'flask',
  ].join('\r\n');
  const deps = parseRequirements(text);
  assert.deepEqual(deps.map((d) => [d.name, d.spec]), [
    ['requests', '==2.31.0'],
    ['django', '>=4.2,<5.0'],
    ['uvicorn', '>=0.30'],
    ['flask', '*'],
  ]);
});

test('requirements: "name @ url" is not from the registry', () => {
  const [d] = parseRequirements('mylib @ https://example.com/mylib.zip');
  assert.equal(d.name, 'mylib');
  assert.equal(d.fromRegistry, false);
});

test('PyPI names are normalized', () => {
  assert.equal(normalizePypiName('Foo_Bar.baz'), 'foo-bar-baz');
});

test('example bad-project: finds all 10 dependencies', () => {
  const { files, deps } = findDependencies('examples/bad-project');
  assert.deepEqual(files, ['package.json', 'requirements.txt']);
  assert.equal(deps.length, 10);
});
