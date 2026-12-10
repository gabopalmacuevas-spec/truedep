// Runs VibeCheck's checks and returns the results as plain data.
// It prints nothing: turning results into text or JSON is the report's job.
import { findDependencies } from './parse/index.js';
import { lookupAll } from './registry/index.js';
import { weeklyDownloads } from './registry/downloads.js';
import { mapLimit } from './registry/limit.js';
import { checkExists } from './checks/exists.js';
import { checkSuspicious } from './checks/suspicious.js';
import { checkLookalike } from './checks/lookalike.js';
import { scanFolder } from './secrets/scan.js';

function checkPackage(dep, checked, now) {
  const base = { ecosystem: dep.ecosystem, name: dep.name, spec: dep.spec, file: dep.file, kind: dep.kind };
  if (!dep.fromRegistry) return { ...base, status: 'skipped', findings: [] };

  const { info, downloads } = checked;
  if (!info) {
    // Offline: the registries were not asked, so only the lookalike check can run.
    const lookalike = checkLookalike(dep, null);
    return { ...base, status: lookalike ? 'warn' : 'unchecked', findings: lookalike ? [lookalike] : [] };
  }

  const existsFinding = checkExists(dep, info);
  const findings = existsFinding ? [existsFinding] : checkSuspicious(dep, info, downloads, now);
  // A lookalike name is worse when the package also looks suspicious in other ways.
  const lookalike = checkLookalike(dep, downloads, { alsoSuspicious: !existsFinding && findings.length > 0 });
  if (lookalike) findings.push(lookalike);

  let status = 'ok';
  if (existsFinding?.id === 'missing-package') status = 'missing';
  else if (existsFinding) status = 'error';
  else if (findings.length > 0) status = 'warn';

  return {
    ...base,
    status,
    created: info.created ?? null,
    latest: info.latest ?? null,
    downloadsLastWeek: downloads ?? null,
    findings,
  };
}

// Checks a list of packages (from a project's files, or typed by a person or an AI).
export async function checkPackages(deps, { offline = false, fetchFn, now = new Date() } = {}) {
  const net = fetchFn ? { fetchFn } : {};
  const toCheck = deps.filter((d) => d.fromRegistry);

  // 1. Ask the registries about every package. 2. Get download counts for the ones that exist.
  const infos = offline ? toCheck.map(() => null) : await lookupAll(toCheck, net);
  const downloads = offline
    ? toCheck.map(() => null)
    : await mapLimit(toCheck, (d, i) => (infos[i].status === 'exists' ? weeklyDownloads(d, net) : null));
  const checked = new Map(toCheck.map((d, i) => [d, { info: infos[i], downloads: downloads[i] }]));

  return deps.map((d) => checkPackage(d, checked.get(d), now));
}

// Counts the results and gives the overall verdict.
export function summarize(packages, secrets = []) {
  const counts = { ok: 0, warn: 0, missing: 0, error: 0, skipped: 0, unchecked: 0 };
  for (const p of packages) counts[p.status]++;
  const allFindings = [...packages.flatMap((p) => p.findings), ...secrets];
  const high = allFindings.filter((f) => f.level === 'high').length;
  const medium = allFindings.filter((f) => f.level === 'medium').length;
  return {
    summary: { packages: counts, secrets: secrets.length, high, medium },
    verdict: high > 0 ? 'fail' : medium > 0 ? 'warn' : 'pass',
  };
}

// Scans a whole project folder: its dependency files and its code (for secrets).
export async function runScan(dir, opts = {}) {
  const { files, deps } = findDependencies(dir);
  const packages = await checkPackages(deps, opts);
  const secrets = scanFolder(dir);
  return { files, packages, secrets, ...summarize(packages, secrets) };
}
