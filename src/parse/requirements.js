// Reads a Python requirements.txt file and returns its dependencies as a list.

// PyPI treats "Foo_Bar", "foo-bar" and "foo.bar" as the same name.
export function normalizePypiName(name) {
  return name.toLowerCase().replace(/[-_.]+/g, '-');
}

export function parseRequirements(text) {
  const deps = [];
  const joined = text.replace(/^\uFEFF/, '').replace(/\\\r?\n/g, ' '); // join "\" line continuations
  for (const raw of joined.split(/\r?\n/)) {
    let line = raw.replace(/(^|\s)#.*$/, '').trim(); // remove comments
    if (!line || line.startsWith('-')) continue; // blank lines and options like -r, -e, --index-url
    if (/^(git\+|https?:|file:|\.{0,2}\/)/.test(line)) continue; // direct URLs and local paths
    line = line.split(';')[0].trim(); // remove markers like ; python_version >= "3.9"
    line = line.split(/\s+--/)[0].trim(); // remove per-line options like --hash=...

    const atUrl = line.match(/^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(\[[^\]]*\])?\s*@\s*\S+/);
    if (atUrl) {
      deps.push({ name: normalizePypiName(atUrl[1]), spec: '(url)', ecosystem: 'pypi', kind: 'prod', fromRegistry: false });
      continue;
    }
    const m = line.match(/^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(\[[^\]]*\])?\s*(.*)$/);
    if (!m) continue;
    deps.push({ name: normalizePypiName(m[1]), spec: m[3].trim() || '*', ecosystem: 'pypi', kind: 'prod', fromRegistry: true });
  }
  return deps;
}
