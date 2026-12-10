// Turns scan results into the human-readable report printed in the terminal.
const LABELS = { ok: 'OK', warn: 'WARN', missing: 'MISSING', error: 'ERROR', skipped: 'SKIPPED', unchecked: 'UNCHECKED' };
const VERDICTS = { fail: 'FAIL', warn: 'WARN', pass: 'PASS' };

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function verdictLine({ verdict, summary }) {
  if (verdict === 'pass') return 'PASS: nothing risky found';
  const parts = [];
  if (summary.high) parts.push(plural(summary.high, 'high-risk problem'));
  if (summary.medium) parts.push(plural(summary.medium, 'warning'));
  return `${VERDICTS[verdict]}: ${parts.join(', ')}`;
}

export function formatText(report) {
  const out = [];
  out.push(`VibeCheck ${report.version}: ${report.target}`, '', verdictLine(report), '');

  // Packages
  if (report.files.length === 0) {
    out.push('Packages: no package.json or requirements.txt found.');
  } else {
    const offline = report.offline ? ', offline: npm and PyPI were not checked' : '';
    out.push(`Packages (from ${report.files.join(', ')}${offline})`);
    for (const p of report.packages) {
      const note = p.status === 'skipped' ? '  (not from a registry)' : '';
      out.push(`  ${LABELS[p.status].padEnd(9)} [${p.ecosystem}] ${p.name} ${p.spec}${note}`);
      for (const f of p.findings) out.push(`              - [${f.level}] ${f.message}`);
    }
  }

  // Secrets
  out.push('', 'Secrets');
  if (report.secrets.length === 0) out.push('  No secrets found.');
  for (const s of report.secrets) {
    const where = s.line ? `${s.file}:${s.line}` : s.file;
    const preview = s.preview ? `  ${s.preview}` : '';
    out.push(`  SECRET    ${where}  ${s.name}${preview}  [${s.level}]`);
  }
  if (report.secrets.length > 0) {
    out.push('', '  Move secrets out of the code (for example into a .env file listed in .gitignore),');
    out.push('  then revoke or rotate each key: anyone who has seen the code can use it.');
  }

  // Summary
  const c = report.summary.packages;
  const unchecked = c.unchecked ? `, ${c.unchecked} unchecked` : '';
  out.push(
    '',
    `Summary: ${c.ok} OK, ${c.missing} missing, ${c.warn} with warnings, ${c.error} could not be checked, ` +
      `${c.skipped} skipped${unchecked}, ${plural(report.summary.secrets, 'possible secret')}`,
  );
  return out.join('\n');
}
