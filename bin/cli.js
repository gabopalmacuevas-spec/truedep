#!/usr/bin/env node
// The "vibecheck" command: reads the options, runs the scan, prints the report, sets the exit code.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { runScan } from '../src/scan.js';
import { formatText } from '../src/report/text.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `Usage: vibecheck [folder] [options]

Checks a project for made-up or suspicious packages and for leaked secrets.
The folder defaults to the current folder.

Options:
  --json             print the results as JSON (for scripts and CI)
  --offline          do not contact npm or PyPI (only lookalike and secret checks run)
  --fail-on <level>  when to exit with code 1: high (default), medium, or never
  --version          print the version
  -h, --help         print this help

Exit codes:
  0  no problems at the --fail-on level
  1  problems found at the --fail-on level
  2  bad input (unknown option, folder not found, broken package.json)

Silence a line on purpose by adding the comment: vibecheck:ignore`;

function usageError(message) {
  console.error(`VibeCheck: ${message}`);
  console.error('Run "vibecheck --help" for usage.');
  process.exit(2);
}

let parsed;
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      offline: { type: 'boolean' },
      'fail-on': { type: 'string', default: 'high' },
      version: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
} catch (err) {
  usageError(err.message);
}
const { values: opts, positionals } = parsed;

if (opts.help) {
  console.log(HELP);
  process.exit(0);
}
if (opts.version) {
  console.log(`${pkg.name} ${pkg.version}`);
  process.exit(0);
}

const failOn = opts['fail-on'];
if (!['high', 'medium', 'never'].includes(failOn)) usageError(`--fail-on must be high, medium or never (got "${failOn}")`);
if (positionals.length > 1) usageError('give at most one folder');

const target = resolve(positionals[0] ?? '.');
if (!existsSync(target) || !statSync(target).isDirectory()) usageError(`folder not found: ${target}`);

let result;
try {
  result = await runScan(target, { offline: Boolean(opts.offline) });
} catch (err) {
  usageError(err.message);
}

const report = {
  tool: 'vibecheck',
  version: pkg.version,
  target: relative(process.cwd(), target).replaceAll('\\', '/') || '.',
  offline: Boolean(opts.offline),
  ...result,
};
console.log(opts.json ? JSON.stringify(report, null, 2) : formatText(report));

const { high, medium } = result.summary;
const failed = failOn === 'high' ? high > 0 : failOn === 'medium' ? high + medium > 0 : false;
// exitCode (not process.exit) lets long JSON output finish printing first.
process.exitCode = failed ? 1 : 0;
