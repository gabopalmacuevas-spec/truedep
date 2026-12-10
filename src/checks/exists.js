// Check 1: does the package exist at all? A missing package may have been invented by an AI.
export function checkExists(dep, info) {
  const registry = dep.ecosystem === 'npm' ? 'npm' : 'PyPI';
  if (info.status === 'missing') {
    const why = info.note ? ` (${info.note})` : '';
    return {
      id: 'missing-package',
      level: 'high',
      message: `does not exist on ${registry}${why}. An AI may have made it up. Do not install it.`,
    };
  }
  if (info.status === 'error') {
    return { id: 'lookup-failed', level: 'unknown', message: `could not check ${registry} (${info.error}). Try again.` };
  }
  return null;
}
