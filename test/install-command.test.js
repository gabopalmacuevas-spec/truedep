import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packagesInCommand, packageFromSpec } from '../src/install-command.js';

const names = (command) => packagesInCommand(command).map((d) => `${d.ecosystem}:${d.name}`);

test('npm, yarn, pnpm and bun installs', () => {
  assert.deepEqual(names('npm install expresss'), ['npm:expresss']);
  assert.deepEqual(names('npm i -D typescript @types/node@^20'), ['npm:typescript', 'npm:@types/node']);
  assert.deepEqual(names('yarn add left-pad@1.3.0'), ['npm:left-pad']);
  assert.deepEqual(names('pnpm add --save-dev vitest'), ['npm:vitest']);
  assert.deepEqual(names('bun add zod'), ['npm:zod']);
});

test('pip, uv and poetry installs', () => {
  assert.deepEqual(names('pip install reqeusts'), ['pypi:reqeusts']);
  assert.deepEqual(names('python -m pip install --upgrade "requests[socks]>=2.31"'), ['pypi:requests']);
  assert.deepEqual(names('uv add Django_Rest'), ['pypi:django-rest']);
  assert.deepEqual(names('poetry add fastapi uvicorn'), ['pypi:fastapi', 'pypi:uvicorn']);
});

test('runners: only the first word is a package, unless -p / --from is used', () => {
  assert.deepEqual(names('npx create-react-app my-app'), ['npm:create-react-app']);
  assert.deepEqual(names('npx -p typescript tsc --init'), ['npm:typescript']);
  assert.deepEqual(names('uvx --from httpie http GET example.com'), ['pypi:httpie']);
  assert.deepEqual(names('pipx run black .'), ['pypi:black']);
});

test('several commands in one line, with sudo and environment variables', () => {
  assert.deepEqual(names('cd app && npm install axios; sudo pip install flask || echo failed'), ['npm:axios', 'pypi:flask']);
  assert.deepEqual(names('NODE_ENV=dev npm install chalk'), ['npm:chalk']);
});

test('installs from files, folders, git and URLs are not package names', () => {
  assert.deepEqual(names('npm install'), []);
  assert.deepEqual(names('pip install -r requirements.txt'), []);
  assert.deepEqual(names('pip install -e .'), []);
  assert.deepEqual(names('npm install ./local-lib ../other.tgz github:user/repo user/repo'), []);
  assert.deepEqual(names('pip install git+https://github.com/a/b.git ./dist/pkg.whl'), []);
});

test('commands that install nothing are ignored', () => {
  assert.deepEqual(names('ls -la'), []);
  assert.deepEqual(names('npm test'), []);
  assert.deepEqual(names('git commit -m "npm install expresss"'), []);
});

test('packageFromSpec understands versions and registry prefixes', () => {
  assert.equal(packageFromSpec('@scope/pkg@1.0.0').name, '@scope/pkg');
  assert.equal(packageFromSpec('pypi:Requests').ecosystem, 'pypi');
  assert.equal(packageFromSpec('pypi:Requests').name, 'requests');
  assert.equal(packageFromSpec('npm:react', 'pypi').ecosystem, 'npm');
  assert.equal(packageFromSpec('not a name'), null);
});
