#!/usr/bin/env node
// Read-only research scan of public GitHub repositories that say they were built with AI tools.
//
// Safety rules this script follows:
//  - Per repository it downloads only two files, as plain text: package.json and requirements.txt.
//  - Nothing is cloned, installed or run. The files are only read by VibeCheck's own parsers.
//  - GitHub is searched slowly (one search every 7 seconds) to stay inside its free limits.
//  - Results stay on this computer in research/out/ (ignored by git). Repos get anonymous ids.
//
// Run it with: node research/scan-public.js --max 40
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runScan } from '../src/scan.js';

const { values } = parseArgs({ options: { max: { type: 'string', default: '40' } } });
const MAX = Math.min(Math.max(Number.parseInt(values.max, 10) || 40, 1), 50);

const UA = 'vibecheck-research';
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
const MAX_FILE_BYTES = 200_000;
const SINCE = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
// Searches for projects whose README or topics say an AI tool built them.
const QUERIES = [
  '"lovable project" in:readme',
  '"vibe coded" in:readme',
  '"bolt.new" in:readme',
  '"built with cursor" in:readme',
  'topic:vibe-coding',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pct = (n, total) => (total ? `${Math.round((100 * n) / total)}%` : '-');

async function search(query) {
  const q = encodeURIComponent(`${query} fork:false pushed:>${SINCE}`);
  const url = `https://api.github.com/search/repositories?q=${q}&sort=updated&per_page=30`;
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/vnd.github+json' } });
    if (!res.ok) {
      console.log(`  search failed (HTTP ${res.status}) for: ${query}`);
      return [];
    }
    const data = await res.json();
    return (data.items ?? []).map((r) => ({ fullName: r.full_name, branch: r.default_branch, url: r.html_url, query }));
  } catch (err) {
    console.log(`  search failed (${err.message}) for: ${query}`);
    return [];
  }
}

// Downloads one file as text. Returns null if it does not exist, fails, or is suspiciously large.
async function downloadText(url) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > MAX_FILE_BYTES ? null : text;
  } catch {
    return null;
  }
}

// One shared memory for npm/PyPI answers, so a package used by many repos (like "react") is asked about once.
// Failures (network errors, "slow down" answers, server errors) are never remembered.
const cache = new Map();
async function cachedFetch(url, init) {
  if (!cache.has(url)) {
    const res = await fetch(url, init);
    const body = await res.text();
    if (res.status === 429 || res.status >= 500) return new Response(body, { status: res.status });
    cache.set(url, { status: res.status, body });
  }
  const { status, body } = cache.get(url);
  return new Response(body, { status });
}

// ---- Step 1: find candidate repositories ----
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'repos'), { recursive: true });

console.log(`Step 1/3: searching GitHub (${QUERIES.length} searches, 7 seconds apart)...`);
const lists = [];
for (const [i, query] of QUERIES.entries()) {
  if (i > 0) await sleep(7000);
  const found = await search(query);
  console.log(`  ${found.length} results for ${query}`);
  lists.push(found);
}
// Take one repo from each search in turn, skipping duplicates, so no single search dominates.
const candidates = [];
const seen = new Set();
for (let i = 0; lists.some((list) => i < list.length); i++) {
  for (const list of lists) {
    const repo = list[i];
    if (repo && !seen.has(repo.fullName)) {
      seen.add(repo.fullName);
      candidates.push(repo);
    }
  }
}

// ---- Step 2: download only package.json and requirements.txt ----
console.log(`\nStep 2/3: downloading package.json / requirements.txt until ${MAX} repos have one...`);
const repos = [];
let tried = 0;
for (const cand of candidates) {
  if (repos.length >= MAX) break;
  tried++;
  const branch = cand.branch.split('/').map(encodeURIComponent).join('/');
  const base = `https://raw.githubusercontent.com/${cand.fullName}/${branch}/`;
  const files = {};
  for (const name of ['package.json', 'requirements.txt']) {
    const text = await downloadText(base + name);
    if (text !== null) files[name] = text;
    await sleep(300); // be gentle
  }
  if (Object.keys(files).length === 0) continue;
  const id = `repo-${String(repos.length + 1).padStart(3, '0')}`;
  const dir = join(OUT, 'repos', id);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  repos.push({ id, dir, ...cand, files: Object.keys(files) });
  console.log(`  ${id}: ${Object.keys(files).join(', ')}`);
}
console.log(`  ${repos.length} repos had a dependency file (${tried} checked).`);

// ---- Step 3: run VibeCheck on each downloaded folder ----
console.log('\nStep 3/3: checking the packages against npm and PyPI...');
const results = [];
for (const repo of repos) {
  let report;
  try {
    report = await runScan(repo.dir, { fetchFn: cachedFetch });
  } catch (err) {
    report = { error: err.message }; // for example a broken package.json
  }
  results.push({ id: repo.id, query: repo.query, files: repo.files, report });
  const line = report.error
    ? `could not read: ${report.error}`
    : `${report.verdict.toUpperCase()} (${report.summary.high} high, ${report.summary.medium} medium)`;
  console.log(`  ${repo.id}: ${line}`);
}

// ---- Totals (no repository names anywhere in these) ----
const ok = results.filter((r) => !r.report.error);
const pkgs = ok.flatMap((r) => r.report.packages.map((p) => ({ ...p, repo: r.id })));
const reposWith = (findingIds) =>
  ok.filter((r) => r.report.packages.some((p) => p.findings.some((f) => findingIds.includes(f.id)))).length;
const verdicts = { fail: 0, warn: 0, pass: 0 };
for (const r of ok) verdicts[r.report.verdict]++;

const missingBy = new Map(); // "npm:name" -> set of repo ids
for (const p of pkgs.filter((p) => p.status === 'missing')) {
  const key = `${p.ecosystem}:${p.name}`;
  if (!missingBy.has(key)) missingBy.set(key, new Set());
  missingBy.get(key).add(p.repo);
}
const repeatedMissing = [...missingBy].filter(([, ids]) => ids.size >= 2).sort((a, b) => b[1].size - a[1].size);

const n = ok.length;
const rows = [
  ['At least one package that does not exist on npm/PyPI', reposWith(['missing-package'])],
  ['At least one lookalike name (one typo from a popular package)', reposWith(['lookalike'])],
  ['At least one brand-new, barely downloaded package', reposWith(['new-and-unpopular'])],
  ['At least one empty 0.0.0 or security placeholder package', reposWith(['placeholder-version', 'security-placeholder'])],
  ['At least one possible secret in these files', ok.filter((r) => r.report.secrets.length > 0).length],
  ['FAIL (any high-risk finding)', verdicts.fail],
  ['WARN (only warnings)', verdicts.warn],
  ['PASS (nothing found)', verdicts.pass],
];
const today = new Date().toISOString().slice(0, 10);
const summary = `# VibeCheck research scan (${today})

Read-only scan of ${n} public GitHub repositories whose README or topics say they were built with AI tools.
Searches used: ${QUERIES.map((q) => `\`${q}\``).join(', ')} (non-forks, updated since ${SINCE}).
Only \`package.json\` and \`requirements.txt\` were downloaded. Nothing was cloned, installed or run.
Repositories are anonymous here (repo-001, repo-002, ...).

## Results

| Repositories with... | Count | Share of ${n} |
|---|---|---|
${rows.map(([label, count]) => `| ${label} | ${count} | ${pct(count, n)} |`).join('\n')}

- Dependencies checked: ${pkgs.filter((p) => p.status !== 'skipped').length} (${new Set(pkgs.map((p) => `${p.ecosystem}:${p.name}`)).size} different packages)
- Different dependency lists: ${new Set(ok.map((r) => r.report.packages.map((p) => p.name + p.spec).join(','))).size} of ${n} (AI tools often start every project from the same template, so lists repeat)
- Lookups that failed (network or rate limit): ${pkgs.filter((p) => p.status === 'error').length}
- Repositories whose dependency file could not be read: ${results.length - n}

## Missing package names seen in 2 or more repositories

${repeatedMissing.length ? repeatedMissing.map(([key, ids]) => `- \`${key}\`: ${ids.size} repositories`).join('\n') : 'None in this sample.'}

## Before quoting any number

1. **Check every "missing" package by hand** (see details.json). Some are private company packages or
   packages inside a monorepo, not AI inventions. Only count the ones you have checked.
2. **This is a small sample picked by search, not at random.** Say "in our sample of ${n} repositories",
   never "${pct(reposWith(['missing-package']), n)} of AI projects".
3. **Never name repositories or owners.** If you find a real leaked key or a missing package name an attacker
   could register, tell the owner privately (repo-map.json has the links). That is Palma's decision, not Jarvis's.
`;

const csv = [
  'id,search,files,verdict,high,medium,missing,lookalike,secrets',
  ...results.map((r) => {
    if (r.report.error) return `${r.id},"${r.query}",${r.files.join('+')},error,,,,,`;
    const has = (id) => r.report.packages.filter((p) => p.findings.some((f) => f.id === id)).length;
    const s = r.report.summary;
    return `${r.id},"${r.query.replaceAll('"', "'")}",${r.files.join('+')},${r.report.verdict},${s.high},${s.medium},${has('missing-package')},${has('lookalike')},${s.secrets}`;
  }),
].join('\n');

writeFileSync(join(OUT, 'summary.md'), summary);
writeFileSync(join(OUT, 'results.csv'), csv + '\n');
writeFileSync(join(OUT, 'details.json'), JSON.stringify(results, null, 2) + '\n');
// The only file with real repository names. Private: for checking findings by hand and private contact.
writeFileSync(
  join(OUT, 'repo-map.json'),
  JSON.stringify(Object.fromEntries(repos.map((r) => [r.id, { repository: r.fullName, url: r.url }])), null, 2) + '\n',
);

console.log(`\nDone. ${n} repositories scanned: ${verdicts.fail} FAIL, ${verdicts.warn} WARN, ${verdicts.pass} PASS.`);
console.log('Results saved in research/out/: summary.md, results.csv, details.json, repo-map.json (private).');
