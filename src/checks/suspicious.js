// Check 2: the package exists, but does it look like a trap?
// Attackers register names that AI tools invent. Those packages are usually brand new,
// barely downloaded, or empty placeholders.
export const NEW_PACKAGE_DAYS = 30;
export const LOW_DOWNLOADS_PER_WEEK = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function checkSuspicious(dep, info, downloads, now = new Date()) {
  if (info?.status !== 'exists') return [];
  const findings = [];

  const ageDays = info.created ? Math.floor((now - new Date(info.created)) / DAY_MS) : null;
  const isNew = ageDays !== null && ageDays < NEW_PACKAGE_DAYS;
  const isUnpopular = typeof downloads === 'number' && downloads < LOW_DOWNLOADS_PER_WEEK;

  if (isNew && isUnpopular) {
    findings.push({
      id: 'new-and-unpopular',
      level: 'high',
      message: `created ${plural(ageDays, 'day')} ago with only ${plural(downloads, 'download')} last week. Fake packages that grab AI-invented names look like this. Check it carefully before installing.`,
    });
  } else if (isNew) {
    findings.push({
      id: 'new-package',
      level: 'medium',
      message: `created only ${plural(ageDays, 'day')} ago. Make sure it is the package you meant.`,
    });
  } else if (isUnpopular) {
    findings.push({
      id: 'low-downloads',
      level: 'medium',
      message: `only ${plural(downloads, 'download')} last week. Very few people use it. Make sure it is the package you meant.`,
    });
  }

  if (info.latest === '0.0.1-security') {
    findings.push({
      id: 'security-placeholder',
      level: 'high',
      message: 'npm replaced this package with a security placeholder, which usually means the original was malware. Remove it.',
    });
  } else if (info.latest === '0.0.0') {
    findings.push({
      id: 'placeholder-version',
      level: 'medium',
      message: 'its latest version is 0.0.0, which usually means an empty placeholder or a squatted name.',
    });
  }

  return findings;
}
