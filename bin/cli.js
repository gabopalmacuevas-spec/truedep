#!/usr/bin/env node
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { findDependencies } from '../src/parse/index.js';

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

console.log(`VibeCheck: found ${deps.length} dependencies in ${files.join(', ')}\n`);
for (const d of deps) {
  const note = d.fromRegistry ? '' : '  (not from registry, skipped later)';
  console.log(`  [${d.ecosystem}] ${d.name} ${d.spec}${note}`);
}
