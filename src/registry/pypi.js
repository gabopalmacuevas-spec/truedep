// Asks PyPI (the Python package registry) about one package.
import { fetchJson } from './fetch-json.js';

export function pypiUrl(name) {
  return `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;
}

export async function lookupPypi(name, opts) {
  const { status, data, error } = await fetchJson(pypiUrl(name), opts);
  if (status === 404) return { status: 'missing' };
  if (error || !data) return { status: 'error', error: error ?? 'empty response' };
  // The package was created when its first file was uploaded.
  const uploads = Object.values(data.releases ?? {})
    .flat()
    .map((file) => file.upload_time_iso_8601)
    .filter(Boolean)
    .sort();
  return { status: 'exists', created: uploads[0] ?? null, latest: data.info?.version ?? null };
}
