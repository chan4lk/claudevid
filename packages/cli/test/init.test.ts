// `claudevid init` scaffolding tests (spec.md FR1/AC1). No filesystem access — exists/readFile/
// writeFile/mkdir are injected fakes backed by in-memory maps, following tools/motion-preview's
// dependency-injection test style (see test/config.test.ts).

import { describe, expect, it } from "vitest";

import { ArgError } from "../src/args.js";
import { runInit, type InitDeps } from "../src/commands/init.js";

const TEMPLATE_CONTENT: Record<string, string> = {
  "claudevid.config.json": JSON.stringify({ brand: { palette: ["#111111", "#f5f5f5"] } }),
  "example-spec.json": JSON.stringify({ version: 1, scenes: [] }),
};

function makeDeps(existingFiles: Set<string> = new Set()): InitDeps & {
  writes: Map<string, string>;
  dirs: Set<string>;
} {
  const writes = new Map<string, string>();
  const dirs = new Set<string>();
  return {
    cwd: "/project",
    exists: (path) => existingFiles.has(path),
    readFile: (path) => TEMPLATE_CONTENT[path] ?? "",
    writeFile: (path, content) => writes.set(path, content),
    mkdir: (path) => dirs.add(path),
    writes,
    dirs,
  };
}

describe("runInit (FR1/AC1)", () => {
  it("scaffolds config, .claudevid/.gitignore, and specs/example.json in a fresh directory", () => {
    const deps = makeDeps();

    runInit({}, deps);

    expect(deps.writes.get("/project/claudevid.config.json")).toBe(
      TEMPLATE_CONTENT["claudevid.config.json"],
    );
    expect(deps.writes.get("/project/.claudevid/.gitignore")).toBe("*\n");
    expect(deps.writes.get("/project/specs/example.json")).toBe(
      TEMPLATE_CONTENT["example-spec.json"],
    );
    expect(deps.dirs.has("/project/.claudevid")).toBe(true);
    expect(deps.dirs.has("/project/specs")).toBe(true);
  });

  it("scaffolds one animated spec with its page in every style (014 AC16)", () => {
    const deps = makeDeps();
    deps.readFile = (path) => `content of ${path}`;

    runInit({}, deps);

    expect(deps.writes.get("/project/specs/attention.json")).toBe("content of scenes/attention-3d.json");
    for (const page of ["attention-3d.html", "attention-cartoon.html", "attention-realistic.html"]) {
      expect(deps.writes.get(`/project/specs/${page}`)).toBe(`content of scenes/${page}`);
    }
  });

  it("refuses to overwrite an existing claudevid.config.json without --force", () => {
    const deps = makeDeps(new Set(["/project/claudevid.config.json"]));

    expect(() => runInit({}, deps)).toThrow(ArgError);
    expect(deps.writes.size).toBe(0);
  });

  it.each([
    "specs/example.json", "specs/attention.json", "specs/attention-3d.html", "specs/attention-cartoon.html", "specs/attention-realistic.html",
  ])("refuses to overwrite an edited %s without --force", (file) => {
    const deps = makeDeps(new Set([`/project/${file}`]));

    expect(() => runInit({}, deps)).toThrow(file);
    expect(deps.writes.size).toBe(0);
    runInit({ force: true }, deps);
    expect(deps.writes.has(`/project/${file}`)).toBe(true);
  });

  it("overwrites an existing claudevid.config.json when --force is set", () => {
    const deps = makeDeps(new Set(["/project/claudevid.config.json"]));

    runInit({ force: true }, deps);

    expect(deps.writes.get("/project/claudevid.config.json")).toBe(
      TEMPLATE_CONTENT["claudevid.config.json"],
    );
    expect(deps.writes.get("/project/.claudevid/.gitignore")).toBe("*\n");
    expect(deps.writes.get("/project/specs/example.json")).toBe(
      TEMPLATE_CONTENT["example-spec.json"],
    );
  });
});
