// Finds the dependency files in a folder and reads them all.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parsePackageJson } from './package-json.js';
import { parseRequirements } from './requirements.js';

const PARSERS = [
  { file: 'package.json', parse: parsePackageJson },
  { file: 'requirements.txt', parse: parseRequirements },
];

export function findDependencies(dir) {
  const files = [];
  const deps = [];
  for (const { file, parse } of PARSERS) {
    const path = join(dir, file);
    if (!existsSync(path)) continue;
    files.push(file);
    for (const dep of parse(readFileSync(path, 'utf8'))) deps.push({ ...dep, file });
  }
  return { files, deps };
}
