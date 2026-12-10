#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2);

if (args.includes('--version')) {
  console.log(`${pkg.name} ${pkg.version}`);
  process.exit(0);
}

console.log('VibeCheck: scanner not built yet. Try --version');
