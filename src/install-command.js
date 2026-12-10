// Finds the packages a shell command would download.
// "npm install -D expresss && pip install reqeusts" -> npm:expresss, pypi:reqeusts
import { parseRequirements } from './parse/requirements.js';

// [command words, ecosystem, mode]
// mode "all":   every word after the command is a package          (npm install a b c)
// mode "first": only the first word is; the rest are its arguments  (npx create-app my-folder)
const INSTALLERS = [
  [['npm', 'install'], 'npm', 'all'], [['npm', 'i'], 'npm', 'all'], [['npm', 'add'], 'npm', 'all'],
  [['npm', 'exec'], 'npm', 'first'], [['npx'], 'npm', 'first'],
  [['yarn', 'add'], 'npm', 'all'], [['yarn', 'dlx'], 'npm', 'first'],
  [['pnpm', 'add'], 'npm', 'all'], [['pnpm', 'install'], 'npm', 'all'], [['pnpm', 'i'], 'npm', 'all'], [['pnpm', 'dlx'], 'npm', 'first'],
  [['bun', 'add'], 'npm', 'all'], [['bun', 'install'], 'npm', 'all'], [['bun', 'i'], 'npm', 'all'], [['bunx'], 'npm', 'first'],
  [['pip', 'install'], 'pypi', 'all'], [['pip3', 'install'], 'pypi', 'all'],
  [['python', '-m', 'pip', 'install'], 'pypi', 'all'], [['python3', '-m', 'pip', 'install'], 'pypi', 'all'],
  [['py', '-m', 'pip', 'install'], 'pypi', 'all'],
  [['uv', 'add'], 'pypi', 'all'], [['uv', 'pip', 'install'], 'pypi', 'all'], [['poetry', 'add'], 'pypi', 'all'],
  [['pipx', 'install'], 'pypi', 'all'], [['pipx', 'run'], 'pypi', 'first'], [['uvx'], 'pypi', 'first'],
];
// Options followed by a value that is NOT a package (a file, a folder, a URL...).
const VALUE_FLAGS = new Set([
  '-r', '--requirement', '-c', '--constraint', '-e', '--editable', '-i', '--index-url', '--extra-index-url',
  '-t', '--target', '--prefix', '--registry', '-w', '--workspace', '--tag', '--cwd', '-C', '--python',
]);
// Options followed by a value that IS a package (npx -p pkg command, uvx --from pkg command).
const PACKAGE_FLAGS = new Set(['-p', '--package', '--from', '--with']);
const NPM_NAME = /^(?:@[a-z0-9][\w.~-]*\/)?[a-z0-9][\w.~-]*$/i;

function makeDep(name, ecosystem) {
  return { name, ecosystem, spec: '', kind: 'install', fromRegistry: true, file: null };
}

// Turns one word like "express@4", "@types/node@^20" or "requests[socks]>=2" into a package, or null.
// "pypi:requests" and "npm:express" choose the registry explicitly.
export function packageFromSpec(spec, ecosystem = 'npm') {
  let s = String(spec).trim();
  const prefixed = s.match(/^(npm|pypi):(.+)$/i);
  if (prefixed) {
    ecosystem = prefixed[1].toLowerCase();
    s = prefixed[2];
  }
  // Local folders, files, git repos and URLs are not registry packages.
  if (!s || /^(\.|\/|~|[a-z]:[\\/]|git\+|git:|https?:|file:|github:|link:|workspace:)/i.test(s)) return null;
  if (/\.(tgz|tar\.gz|whl|zip)$/i.test(s)) return null;

  if (ecosystem === 'npm') {
    const at = s.indexOf('@', s.startsWith('@') ? 1 : 0); // the "@" that starts a version
    const name = at > 0 ? s.slice(0, at) : s;
    return NPM_NAME.test(name) ? makeDep(name, 'npm') : null; // also rejects "user/repo" shorthand
  }
  const [parsed] = parseRequirements(s);
  return parsed && parsed.fromRegistry ? makeDep(parsed.name, 'pypi') : null;
}

export function packagesInCommand(command) {
  const found = new Map();
  for (const segment of String(command).split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/).filter(Boolean).map((t) => t.replace(/^['"]+|['"]+$/g, ''));
    while (tokens.length && (tokens[0] === 'sudo' || /^\w+=/.test(tokens[0]))) tokens.shift(); // "sudo", "FOO=bar"
    if (tokens.length === 0) continue;
    tokens[0] = tokens[0].split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|cmd|ps1)$/, '');

    const match = INSTALLERS
      .filter(([words]) => words.every((w, i) => tokens[i]?.toLowerCase() === w))
      .sort((a, b) => b[0].length - a[0].length)[0];
    if (!match) continue;
    const [words, ecosystem, mode] = match;

    const rest = tokens.slice(words.length);
    const specs = [];
    let packageFlagUsed = false;
    for (let i = 0; i < rest.length; i++) {
      const t = rest[i];
      if (mode === 'first') {
        const withEquals = t.match(/^(--package|--from|--with)=(.+)$/);
        if (withEquals) {
          specs.push(withEquals[2]);
          packageFlagUsed = true;
          continue;
        }
        if (PACKAGE_FLAGS.has(t)) {
          if (rest[i + 1]) specs.push(rest[++i]);
          packageFlagUsed = true;
          continue;
        }
      }
      if (t.startsWith('-')) {
        if (VALUE_FLAGS.has(t)) i++; // skip the option's value too
        continue;
      }
      if (mode === 'first') {
        if (!packageFlagUsed) specs.push(t); // with -p, the first word is the command to run, not a package
        break;
      }
      specs.push(t);
    }

    for (const spec of specs) {
      const dep = packageFromSpec(spec, ecosystem);
      if (dep) found.set(`${dep.ecosystem}:${dep.name}`, dep);
    }
  }
  return [...found.values()];
}
