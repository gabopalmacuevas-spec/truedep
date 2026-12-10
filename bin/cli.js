#!/usr/bin/env node
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { findDependencies } from '../src/parse/index.js';
import { lookupAll } from '../src/registry/index.js';
import { weeklyDownloads } from '../src/registry/downloads.js';
import { mapLimit } from '../src/registry/limit.js';
import { checkExists } from '../src/checks/exists.js';
import { checkSuspicious } from '../src/checks/suspicious.js';
import { checkLookalike } from '../src/checks/lookalike.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2);

if (args.includes('--version')) {
  console.log(`${pkg.name} ${pkg.version}`);
  process.exit(0);
}

const target = resolve(args.find((a) => !a.startsWith('-')) ?? '.');
if (!existsSync(target) || !statSync(target).isDirectory()) {
  console.error(`VibeCheck: folder not found: ${target}`);
  process.exit(2);
}

let result;
try {
  result = findDependencies(target);
} catch (err) {
  console.error(`VibeCheck: ${err.message}`);
  process.exit(2);
}

const { files, deps } = result;
if (files.length === 0) {
  console.log(`VibeCheck: no package.json or requirements.txt found in ${target}`);
  process.exit(0);
}

const toCheck = deps.filter((d) => d.fromRegistry);
console.log(`VibeCheck: checking ${toCheck.length} packages from ${files.join(', ')} against npm and PyPI...\n`);

// 1. Ask the registries about every package. 2. Get download counts for the ones that exist.
const infos = await lookupAll(toCheck);
const downloads = await mapLimit(toCheck, (d, i) => (infos[i].status === 'exists' ? weeklyDownloads(d) : null));
const infoFor = new Map(toCheck.map((d, i) => [d, { info: infos[i], downloads: downloads[i] }]));

const counts = { ok: 0, missing: 0, warn: 0, error: 0, skipped: 0 };
let highFindings = 0;

for (const d of deps) {
  const label = `[${d.ecosystem}] ${d.name} ${d.spec}`;
  if (!d.fromRegistry) {
    counts.skipped++;
    console.log(`  SKIPPED  ${label}  (not from a registry)`);
    continue;
  }
  const { info, downloads: weekly } = infoFor.get(d);
  const existsFinding = checkExists(d, info);
  const findings = existsFinding ? [existsFinding] : checkSuspicious(d, info, weekly);
  // A lookalike name is worse when the package also looks suspicious in other ways.
  const lookalike = checkLookalike(d, weekly, { alsoSuspicious: !existsFinding && findings.length > 0 });
  if (lookalike) findings.push(lookalike);
  highFindings += findings.filter((f) => f.level === 'high').length;

  let status = 'OK';
  if (existsFinding?.id === 'missing-package') status = 'MISSING';
  else if (existsFinding) status = 'ERROR';
  else if (findings.length > 0) status = 'WARN';
  counts[status === 'OK' ? 'ok' : status.toLowerCase()]++;

  console.log(`  ${status.padEnd(8)} ${label}`);
  for (const f of findings) console.log(`             - [${f.level}] ${f.message}`);
}

console.log(
  `\nSummary: ${counts.ok} OK, ${counts.missing} missing, ${counts.warn} with warnings, ` +
    `${counts.error} could not be checked, ${counts.skipped} skipped`,
);
process.exit(highFindings > 0 ? 1 : 0);
