// `claudevid init` (spec.md FR1/AC1). Scaffolds claudevid.config.json, .claudevid/.gitignore, and
// specs/example.json in the current directory, plus specs/attention.json with its scene page in each style. Refuses to overwrite an existing
// claudevid.config.json unless --force (mirrors tools/motion-preview's no-clobber pattern).

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

import { ArgError, SCENE_STYLES, hasFlag } from "../args.js";

export interface InitOptions {
  force?: boolean;
}

export interface InitDeps {
  cwd: string;
  exists: (path: string) => boolean;
  readFile: (path: string) => string; // reads the template source files
  writeFile: (path: string, content: string) => void;
  mkdir: (path: string) => void; // recursive mkdir
}

// Logical names for the two repo-root `templates/` source files this command copies. These are
// not real filesystem paths — `deps.readFile` is responsible for resolving them (the real
// resolution, relative to this package's own installed location, happens in `runInitFromCli`
// below; tests supply their own fakes keyed by these same names).
const CONFIG_TEMPLATE = "claudevid.config.json";
const EXAMPLE_SPEC_TEMPLATE = "example-spec.json";
const STYLED_SPEC_TEMPLATE = "scenes/attention-3d.json";

/**
 * Pure scaffolding logic, testable with fully injected fakes (no real disk I/O). Throws an
 * `ArgError` and writes nothing if any file it would write already exists under `deps.cwd` and
 * `opts.force` is not set.
 */
export function runInit(opts: InitOptions, deps: InitDeps): void {
  const files: [target: string, template: string][] = [
    ["claudevid.config.json", CONFIG_TEMPLATE],
    ["specs/example.json", EXAMPLE_SPEC_TEMPLATE],
    // One animated spec with its page in every style, so `--style` works from the start.
    ["specs/attention.json", STYLED_SPEC_TEMPLATE],
    ...SCENE_STYLES.map((style): [string, string] => [`specs/attention-${style}.html`, `scenes/attention-${style}.html`]),
  ];
  const taken = files.map(([target]) => join(deps.cwd, target)).filter((path) => deps.exists(path));
  if (!opts.force && taken.length > 0) {
    throw new ArgError(`refusing to overwrite existing ${taken.map((path) => `"${path}"`).join(", ")} without --force`);
  }
  const contents = files.map(([target, template]) => [join(deps.cwd, target), deps.readFile(template)] as const);

  deps.mkdir(join(deps.cwd, ".claudevid"));
  deps.writeFile(join(deps.cwd, ".claudevid", ".gitignore"), "*\n");

  deps.mkdir(join(deps.cwd, "specs"));
  for (const [target, content] of contents) deps.writeFile(target, content);
}

/** Locates the `templates/` directory relative to this bundle's own installed location — never
 * `process.cwd()`, since the CLI runs from an arbitrary user project directory.
 *
 * Two layouts have to work, so the depth cannot be hardcoded. In this monorepo the bundle sits
 * at `packages/cli/dist/cli.js` and `templates/` is three levels up at the repo root; in the
 * published package the bundle sits at `dist/cli.js` with `templates/` one level up beside it.
 * Both candidates are probed in order and the first that actually exists wins, so a packaged
 * install doesn't silently resolve to a path outside the package.
 */
function resolveTemplatesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../templates"), // published package: <pkg>/dist/cli.js -> <pkg>/templates
    resolve(here, "../../../templates"), // this monorepo: packages/cli/dist/cli.js -> <root>/templates
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      `Could not locate the templates/ directory. Looked in:\n  ${candidates.join("\n  ")}\n` +
        "This usually means the claudevid package was installed without its templates/ directory.",
    );
  }
  return found;
}

/**
 * Real (non-DI) entry point. Resolves the actual `templates/` source paths relative to this
 * package's own installed location (via `import.meta.url` — never `process.cwd()`, since the CLI
 * runs from an arbitrary user project directory, not this repo), wires up real fs functions, and
 * runs `runInit`. Called by `cli.ts`'s command dispatch.
 */
export function runInitFromCli(argv: string[]): void {
  const force = hasFlag(argv, "--force");
  const templatesDir = resolveTemplatesDir();

  const deps: InitDeps = {
    cwd: process.cwd(),
    exists: existsSync,
    readFile: (path) => readFileSync(join(templatesDir, path), "utf-8"),
    writeFile: (path, content) => writeFileSync(path, content, "utf-8"),
    mkdir: (path) => mkdirSync(path, { recursive: true }),
  };

  runInit({ force }, deps);
}
