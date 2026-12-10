import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editDistance, squash, buildIndex, findLookalike, checkLookalike, loadPopular } from '../src/checks/lookalike.js';

// A small, made-up "popular packages" list, so these tests do not depend on the data files.
const index = buildIndex(['express', 'requests', 'lodash', '@aws-sdk/client-s3', 'python-dateutil', 'duplexer2']);
const target = (name) => findLookalike(name, index)?.target ?? null;

test('editDistance counts typos, including two swapped letters', () => {
  assert.equal(editDistance('express', 'express'), 0);
  assert.equal(editDistance('expresss', 'express'), 1); // extra letter
  assert.equal(editDistance('reqeusts', 'requests'), 1); // swapped letters
  assert.equal(editDistance('kitten', 'sitting'), 3);
});

test('squash ignores case and punctuation', () => {
  assert.equal(squash('Python-Date_Util.x'), 'pythondateutilx');
});

test('catches common typos of popular packages', () => {
  assert.equal(target('expresss'), 'express');
  assert.equal(target('expres'), 'express');
  assert.equal(target('reqeusts'), 'requests');
  assert.equal(target('pythondateutil'), 'python-dateutil');
});

test('does not flag the popular package itself, short names, or unrelated names', () => {
  assert.equal(target('express'), null);
  assert.equal(target('lods'), null); // too short to compare safely
  assert.equal(target('react'), null);
  assert.equal(target('somethingelse'), null);
});

test('does not flag names that differ only by a number', () => {
  assert.equal(target('duplexer3'), null);
});

test('does not flag packages inside a scope owned by a popular package', () => {
  assert.equal(target('@aws-sdk/client-s4'), null);
});

test('checkLookalike: popular packages are trusted, suspicious ones are high risk', () => {
  const dep = { name: 'expresss', ecosystem: 'npm' };
  assert.equal(checkLookalike(dep, 50_000, { index }), null);
  assert.equal(checkLookalike(dep, null, { index }).level, 'medium');
  const high = checkLookalike(dep, 830, { index, alsoSuspicious: true });
  assert.equal(high.level, 'high');
  assert.match(high.message, /Did you mean "express"\?/);
});

test('the real data files are present and look right', () => {
  const npm = loadPopular('npm');
  const pypi = loadPopular('pypi');
  assert.ok(npm.names.length >= 1000, 'run "npm run update-popular" first');
  assert.ok(pypi.names.length >= 1000, 'run "npm run update-popular" first');
  assert.ok(npm.set.has('express'));
  assert.ok(pypi.set.has('requests'));
});
