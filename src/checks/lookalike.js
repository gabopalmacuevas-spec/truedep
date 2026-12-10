// Check 3: is the name one typo away from a popular package? ("expresss" vs "express")
import { readFileSync, existsSync } from 'node:fs';

// A package with this many weekly downloads is almost certainly a real package, not a trap.
export const POPULAR_ENOUGH_PER_WEEK = 10_000;
// Very short names are too similar to each other to compare usefully.
const MIN_LENGTH = 5;

// "lodash.merge", "lodash_merge" and "lodashmerge" all squash to "lodashmerge".
export function squash(name) {
  return name.toLowerCase().replace(/[-_.]/g, '');
}

function scopeOf(name) {
  return name.startsWith('@') ? name.split('/')[0] : null;
}

// How many single-letter typos (add, remove, change, or swap two neighbours) turn a into b?
export function editDistance(a, b) {
  let before = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], before[j - 2] + 1);
      }
    }
    before = prev;
    prev = cur;
  }
  return prev[b.length];
}

// "duplexer2" vs "duplexer3" are usually different versions of a real project, not a trap.
function differsOnlyByDigits(a, b) {
  return a.replace(/[0-9]/g, '') === b.replace(/[0-9]/g, '');
}

export function buildIndex(names) {
  return {
    names,
    set: new Set(names),
    squashed: names.map(squash),
    scopes: new Set(names.map(scopeOf).filter(Boolean)),
  };
}

const indexes = new Map();
export function loadPopular(ecosystem) {
  if (!indexes.has(ecosystem)) {
    const file = new URL(`../../data/popular-${ecosystem}.json`, import.meta.url);
    const names = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).names : [];
    indexes.set(ecosystem, buildIndex(names));
  }
  return indexes.get(ecosystem);
}

// Returns the most popular package with a nearly identical name, as { target, reason }, or null.
export function findLookalike(name, index) {
  if (index.set.has(name)) return null; // it IS a popular package
  const scope = scopeOf(name);
  if (scope && index.scopes.has(scope)) return null; // only the real owner can publish in a known @scope
  const s = squash(name);
  if (s.length < MIN_LENGTH) return null;
  for (let i = 0; i < index.names.length; i++) {
    const t = index.squashed[i];
    if (Math.abs(t.length - s.length) > 1) continue;
    if (t === s) return { target: index.names[i], reason: 'only the punctuation is different' };
    if (editDistance(s, t) === 1 && !differsOnlyByDigits(s, t)) {
      return { target: index.names[i], reason: 'one typo away' };
    }
  }
  return null;
}

export function checkLookalike(dep, downloads, { index = loadPopular(dep.ecosystem), alsoSuspicious = false } = {}) {
  if (typeof downloads === 'number' && downloads >= POPULAR_ENOUGH_PER_WEEK) return null;
  const match = findLookalike(dep.name, index);
  if (!match) return null;
  return {
    id: 'lookalike',
    level: alsoSuspicious ? 'high' : 'medium',
    message: `looks like the popular package "${match.target}" (${match.reason}). Did you mean "${match.target}"?`,
  };
}
