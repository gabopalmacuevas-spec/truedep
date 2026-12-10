#!/usr/bin/env node
// Downloads lists of the most popular npm and PyPI packages into the data/ folder.
// VibeCheck compares every dependency against these lists to catch lookalike names.
// Run it with: npm run update-popular
import { writeFileSync, mkdirSync } from 'node:fs';
import { normalizePypiName } from '../src/parse/requirements.js';

const TOP_N = 5000;
// npm has no official "most popular" list. npm-high-impact (MIT licence) is a well-known one, sorted by downloads.
const NPM_SOURCE = 'https://cdn.jsdelivr.net/npm/npm-high-impact@1.14.0/lib/top-download.js';
// The most downloaded PyPI packages of the last 30 days, sorted by downloads.
const PYPI_SOURCE = 'https://hugovk.dev/top-pypi-packages/top-pypi-packages-30-days.min.json';

async function download(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'vibecheck-cli/0.1' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

function save(ecosystem, source, names) {
  const unique = [...new Set(names)].slice(0, TOP_N);
  if (unique.length < 1000) throw new Error(`only got ${unique.length} ${ecosystem} names, something is wrong`);
  const file = new URL(`../data/popular-${ecosystem}.json`, import.meta.url);
  const updated = new Date().toISOString().slice(0, 10);
  writeFileSync(file, JSON.stringify({ source, updated, count: unique.length, names: unique }, null, 1) + '\n');
  console.log(`Saved ${unique.length} ${ecosystem} names to data/popular-${ecosystem}.json (top 3: ${unique.slice(0, 3).join(', ')})`);
}

mkdirSync(new URL('../data/', import.meta.url), { recursive: true });

// The npm list is a JavaScript file. We only read the quoted names out of it as text; we never run it.
const npmText = await download(NPM_SOURCE);
save('npm', NPM_SOURCE, [...npmText.matchAll(/'([^']+)'/g)].map((m) => m[1]));

const pypiData = JSON.parse(await download(PYPI_SOURCE));
save('pypi', PYPI_SOURCE, pypiData.rows.map((row) => normalizePypiName(row.project)));
