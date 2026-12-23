export class ArgError extends Error {}

/** Scans argv for `--flag <value>` and returns the value, or undefined if the flag is absent.
 * Each command writes its own `parseArgs` (per tools/motion-preview/src/args.ts's pattern) —
 * this helper is the one piece truly shared across those parsers. */
export function findFlagValue(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag);
  if (i === -1) return undefined;
  const value = argv[i + 1];
  if (value === undefined) throw new ArgError(`${flag} requires a value`);
  return value;
}

/** Scans argv for a boolean flag (e.g. `--watch`, `--force`) — present or absent, no value. */
export function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}

export const RENDER_PROFILES = ["final", "web"] as const;
export type RenderProfile = (typeof RENDER_PROFILES)[number];

/** `--profile <name>`: which encoder profile `render` uses. */
export function findProfile(argv: string[]): RenderProfile {
  const value = findFlagValue(argv, "--profile") ?? "final";
  const profile = RENDER_PROFILES.find((name) => name === value);
  if (!profile) throw new ArgError(`--profile must be one of ${RENDER_PROFILES.join(", ")}, got "${value}"`);
  return profile;
}

export const SCENE_STYLES = ["3d", "cartoon", "realistic"] as const;
export type SceneStyle = (typeof SCENE_STYLES)[number];

/** `--style <name>`: which version of the spec's scene pages to use. */
export function findStyle(argv: string[]): SceneStyle | undefined {
  const value = findFlagValue(argv, "--style");
  if (value === undefined) return undefined;
  const style = SCENE_STYLES.find((name) => name === value);
  if (!style) throw new ArgError(`--style must be one of ${SCENE_STYLES.join(", ")}, got "${value}"`);
  return style;
}
