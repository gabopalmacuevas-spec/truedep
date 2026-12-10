// Asks the npm registry about one package.
import { fetchJson } from './fetch-json.js';

// Scoped names like "@types/node" must be sent as "@types%2Fnode".
export function npmUrl(name) {
  return `https://registry.npmjs.org/${name.replace('/', '%2F')}`;
}

export async function lookupNpm(name, opts) {
  const { status, data, error } = await fetchJson(npmUrl(name), opts);
  if (status === 404) return { status: 'missing' };
  if (error || !data) return { status: 'error', error: error ?? 'empty response' };
  const time = data.time ?? {};
  if (!data.versions || Object.keys(data.versions).length === 0) {
    return { status: 'missing', note: time.unpublished ? 'it was unpublished' : 'it has no versions' };
  }
  return { status: 'exists', created: time.created ?? null, latest: data['dist-tags']?.latest ?? null };
}
