// Reads a package.json file and returns its dependencies as a list.
const SECTIONS = {
  dependencies: 'prod',
  devDependencies: 'dev',
  optionalDependencies: 'optional',
  peerDependencies: 'peer',
};

export function parsePackageJson(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`package.json is not valid JSON: ${err.message}`);
  }
  const deps = [];
  for (const [section, kind] of Object.entries(SECTIONS)) {
    const block = data[section];
    if (!block || typeof block !== 'object') continue;
    for (const [name, rawSpec] of Object.entries(block)) {
      const spec = String(rawSpec);
      deps.push({ name, spec, ecosystem: 'npm', kind, fromRegistry: isRegistrySpec(spec) });
    }
  }
  return deps;
}

// Local folders, git repos and URLs do not come from the npm registry.
function isRegistrySpec(spec) {
  if (/^(file:|link:|workspace:|git\+|git:|github:|https?:|npm:)/.test(spec)) return false;
  if (/^[\w.-]+\/[\w.-]+(#.*)?$/.test(spec)) return false; // "user/repo" GitHub shorthand
  return true;
}
