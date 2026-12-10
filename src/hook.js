// Claude Code "PreToolUse" hook. Before Claude runs a shell command, Claude Code sends this program
// a description of the command on standard input. If the command installs a high-risk package,
// we exit with code 2: Claude Code then blocks the command and shows Claude our explanation.
// Anything else (no install, network trouble, a bug in VibeCheck) lets the command through.
import { readFileSync } from 'node:fs';
import { packagesInCommand } from './install-command.js';
import { checkPackages } from './scan.js';

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

export async function runHook({ input, fetchFn, now, writeError = (text) => process.stderr.write(text) } = {}) {
  try {
    const text = (input ?? readFileSync(0, 'utf8')).replace(/^\uFEFF/, ''); // PowerShell may add a BOM
    const event = JSON.parse(text);
    const command = event?.tool_input?.command;
    if (!SHELL_TOOLS.has(event?.tool_name) || typeof command !== 'string') return 0;

    const deps = packagesInCommand(command);
    if (deps.length === 0) return 0; // installs nothing: let it through without any network call

    const packages = await checkPackages(deps, { fetchFn, now });
    const risky = packages.filter((p) => p.findings.some((f) => f.level === 'high'));
    if (risky.length === 0) return 0;

    const reasons = risky.flatMap((p) => [
      `- ${p.ecosystem} package "${p.name}":`,
      ...p.findings.map((f) => `    ${f.message}`),
    ]);
    writeError(
      `VibeCheck blocked this command because:\n${reasons.join('\n')}\n` +
        'Check the package name. If it really is the right package, ask the user to confirm and install it themselves.\n',
    );
    return 2;
  } catch {
    return 0; // never block someone's work because of a problem inside VibeCheck
  }
}
