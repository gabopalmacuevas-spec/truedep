// How many times was a package downloaded last week? Returns a number, or null if unknown.
import { fetchJson } from './fetch-json.js';

export function downloadsUrl(dep) {
  if (dep.ecosystem === 'npm') return `https://api.npmjs.org/downloads/point/last-week/${dep.name}`;
  return `https://pypistats.org/api/packages/${encodeURIComponent(dep.name)}/recent`;
}

export async function weeklyDownloads(dep, opts) {
  const { data, error } = await fetchJson(downloadsUrl(dep), opts);
  if (error || !data) return null;
  const n = dep.ecosystem === 'npm' ? data.downloads : data.data?.last_week;
  return typeof n === 'number' ? n : null;
}
