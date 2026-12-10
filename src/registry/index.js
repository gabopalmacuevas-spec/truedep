// Looks up many packages at once, a few at a time, keeping the original order.
import { lookupNpm } from './npm.js';
import { lookupPypi } from './pypi.js';
import { mapLimit } from './limit.js';

export async function lookupDependency(dep, opts) {
  if (dep.ecosystem === 'npm') return lookupNpm(dep.name, opts);
  if (dep.ecosystem === 'pypi') return lookupPypi(dep.name, opts);
  return { status: 'error', error: `unknown ecosystem "${dep.ecosystem}"` };
}

export async function lookupAll(deps, { concurrency = 8, ...opts } = {}) {
  return mapLimit(deps, (dep) => lookupDependency(dep, opts), concurrency);
}
