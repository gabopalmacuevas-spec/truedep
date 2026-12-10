import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('--version prints name and version', () => {
  const out = execFileSync('node', ['bin/cli.js', '--version'], { encoding: 'utf8' });
  assert.match(out, /^vibecheck-cli 0\.1\.0/);
});
