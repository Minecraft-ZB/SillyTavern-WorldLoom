// Zero-dependency world-key & prefix helpers for WorldLoom M26 Multi-World Convergence.
// Kept separate from world-convergence.ts so lazy-loaded UI bundles (dist/spacetime-3d.mjs)
// never pull pack validators (~800 KB) into the 3D chunk.

export const CONVERGENCE_WORLD_PREFIX_RE = /^w_([a-z0-9]{2,12})__(.+)$/;
export const CONVERGENCE_SYNTH_PREFIX = 'w_conv__';
export const MAX_CONVERGENCE_WORLDS = 8;
export const DEFAULT_WORLD_COLORS = [
  '#38bdf8',
  '#fb923c',
  '#a78bfa',
  '#34d399',
  '#f472b6',
  '#facc15',
  '#22d3ee',
  '#fb7185',
] as const;

export interface MinimalConvergenceWorldRef {
  worldKey: string;
  isPrimary: boolean;
}

export interface MinimalConvergenceConfigRef {
  worlds?: readonly MinimalConvergenceWorldRef[];
}

/** Parse a convergence-prefixed ID (`w_<key>__<origId>` or `w_conv__<origId>`). Returns null for unprefixed primary IDs. */
export function parseWorldPrefix(id: string): { worldKey: string; origId: string; synthetic: boolean } | null {
  if (typeof id !== 'string') return null;
  const m = CONVERGENCE_WORLD_PREFIX_RE.exec(id);
  if (!m) return null;
  return { worldKey: m[1], origId: m[2], synthetic: m[1] === 'conv' };
}

/** True when `id` is a synthetic convergence topology ID (`w_conv__*`). */
export function isSyntheticConvergenceId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(CONVERGENCE_SYNTH_PREFIX);
}

/** Determine which world an ID belongs to: unprefixed -> primary ('main'), `w_<key>__` -> `<key>`, `w_conv__` -> 'cross'. */
export function worldKeyOfId(id: string, config?: MinimalConvergenceConfigRef | null): string {
  const primaryKey = config?.worlds?.find((w) => w.isPrimary)?.worldKey || 'main';
  const parsed = parseWorldPrefix(id);
  if (!parsed) return primaryKey;
  if (parsed.synthetic) return 'cross';
  if (config?.worlds?.length) {
    const known = config.worlds.some((w) => !w.isPrimary && w.worldKey === parsed.worldKey);
    if (!known) return primaryKey;
  }
  return parsed.worldKey;
}
