// Looks up many packages at once, a few at a time, keeping the original order.
import { lookupNpm } from './npm.js';
import { lookupPypi } from './pypi.js';

export async function lookupDependency(dep, opts) {
  if (dep.ecosystem === 'npm') return lookupNpm(dep.name, opts);
  if (dep.ecosystem === 'pypi') return lookupPypi(dep.name, opts);
  return { status: 'error', error: `unknown ecosystem "${dep.ecosystem}"` };
}

export async function lookupAll(deps, { concurrency = 8, ...opts } = {}) {
  const results = new Array(deps.length);
  let next = 0;
  async function worker() {
    while (next < deps.length) {
      const i = next++;
      results[i] = await lookupDependency(deps[i], opts);
    }
  }
  const workers = Math.min(concurrency, deps.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}
