#!/usr/bin/env node
// The "vibecheck" command: reads the options, runs the right mode, prints the report, sets the exit code.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { runScan, checkPackages, summarize } from '../src/scan.js';
import { packageFromSpec } from '../src/install-command.js';
import { runHook } from '../src/hook.js';
import { formatText, formatCheck } from '../src/report/text.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `Usage:
  vibecheck [folder] [options]      scan a project folder (default: the current folder)
  vibecheck check <package...>      check package names BEFORE installing them
  vibecheck hook                    Claude Code hook: reads a tool call on standard input (see README)

Checks for made-up or suspicious packages and for leaked secrets.

Options:
  --json             print the results as JSON (for scripts and CI)
  --offline          do not contact npm or PyPI (only lookalike and secret checks run)
  --fail-on <level>  when to exit with code 1: high (default), medium, or never
  --pypi             with "check": the names are Python packages (or write pypi:name)
  --version          print the version
  -h, --help         print this help

Exit codes:
  0  no problems at the --fail-on level
  1  problems found at the --fail-on level
  2  bad input (unknown option, folder not found, broken package.json)
     ("vibecheck hook" uses 2 to tell Claude Code to block the command)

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
      pypi: { type: 'boolean' },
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
const offline = Boolean(opts.offline);
const shouldFail = ({ high, medium }) => (failOn === 'high' ? high > 0 : failOn === 'medium' ? high + medium > 0 : false);

if (positionals[0] === 'hook') {
  // ---- Mode 3: Claude Code hook ----
  process.exitCode = await runHook();
} else if (positionals[0] === 'check') {
  // ---- Mode 2: check names before installing ----
  const specs = positionals.slice(1);
  if (specs.length === 0) usageError('give at least one package name, for example: vibecheck check expresss');
  const deps = specs.map((spec) => packageFromSpec(spec, opts.pypi ? 'pypi' : 'npm') ?? usageError(`"${spec}" is not a package name`));
  const packages = await checkPackages(deps, { offline });
  const report = { tool: 'vibecheck', version: pkg.version, mode: 'check', offline, packages, ...summarize(packages) };
  console.log(opts.json ? JSON.stringify(report, null, 2) : formatCheck(report));
  process.exitCode = shouldFail(report.summary) ? 1 : 0;
} else {
  // ---- Mode 1: scan a project folder ----
  if (positionals.length > 1) usageError('give at most one folder');
  const target = resolve(positionals[0] ?? '.');
  if (!existsSync(target) || !statSync(target).isDirectory()) usageError(`folder not found: ${target}`);

  let result;
  try {
    result = await runScan(target, { offline });
  } catch (err) {
    usageError(err.message);
  }
  const report = {
    tool: 'vibecheck',
    version: pkg.version,
    target: relative(process.cwd(), target).replaceAll('\\', '/') || '.',
    offline,
    ...result,
  };
  console.log(opts.json ? JSON.stringify(report, null, 2) : formatText(report));
  // exitCode (not process.exit) lets long JSON output finish printing first.
  process.exitCode = shouldFail(result.summary) ? 1 : 0;
}
