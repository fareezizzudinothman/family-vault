import path from 'node:path';

/** True when `target` is `parent` itself or somewhere below it. */
export function isInside(parent: string, target: string): boolean {
  const relative = path.relative(parent, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
