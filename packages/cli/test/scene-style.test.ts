// `--style` (014 AC16): one spec, any style.
import { describe, expect, it } from "vitest";
import type { VideoSpec } from "@claudevid/core";
import { findStyle, SCENE_STYLES, type SceneStyle } from "../src/args.js";
import { resolveSceneAudioPaths } from "../src/scene-audio-paths.js";

const page = (src: string, blur = 2) => ({ type: "scene", src, width: 10, height: 10, blur });
const pick = (style: SceneStyle | undefined, layers: object[], missing = "") => {
  const spec = { version: 1, width: 10, height: 10, fps: 10, scenes: [{ id: "a", duration: 1, layers }] } as unknown as VideoSpec;
  const realpathFn = (path: string) => {
    if (missing && path.endsWith(missing)) throw new Error("ENOENT");
    return path;
  };
  return resolveSceneAudioPaths(spec, { specDir: "/deck", style, realpathFn, statFn: () => ({ isFile: () => true }) });
};
const layersOf = (result: ReturnType<typeof pick>) => {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.spec.scenes[0]!.layers as unknown as { src: string; blur: number; children?: { src: string }[] }[];
};

describe("--style", () => {
  it.each(SCENE_STYLES.flatMap((from) => SCENE_STYLES.map((to) => [from, to] as const)))("turns %s into %s", (from, to) => {
    const [layer] = layersOf(pick(to, [page(`a-${from}.html`, from === "realistic" ? 1 : 2)]));
    expect(layer).toMatchObject({ src: `/deck/a-${to}.html`, blur: to === "realistic" ? 1 : 2 });
  });
  it("reaches groups, and leaves other pages and the spec's own blur alone", () => {
    const layers = layersOf(pick("cartoon", [
      { type: "group", children: [page("x-3d.htm")] }, page("logo.html", 5), page("b-cartoon.html", 7), page("my-3d-notes.html", 4),
    ]));
    expect(layers[0]!.children![0]!.src).toBe("/deck/x-cartoon.htm");
    expect(layers.slice(1).map((l) => [l.src, l.blur])).toEqual([
      ["/deck/logo.html", 5], ["/deck/b-cartoon.html", 7], ["/deck/my-3d-notes.html", 4],
    ]);
  });
  it("changes nothing when it is not given", () => {
    expect(layersOf(pick(undefined, [page("a-3d.html", 3)]))[0]).toMatchObject({ src: "/deck/a-3d.html", blur: 3 });
  });
  it.each([
    ["the page has no version in that style", [page("a-3d.html")], "/scenes/0/layers/0/src", /not found.*a-cartoon\.html/],
    ["no page has a style in its name", [page("logo.html")], "/scenes", /changes nothing/],
  ])("says so when %s", (_name, layers, path, message) => {
    const result = pick("cartoon", layers, "a-cartoon.html");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]!.path).toBe(path);
      expect(result.diagnostics[0]!.message).toMatch(message);
    }
  });
  it("accepts only the known names", () => {
    expect(findStyle(["a.json", "--style", "cartoon"])).toBe("cartoon");
    expect(findStyle(["a.json"])).toBeUndefined();
    for (const argv of [["--style", "2d"], ["--style", ""], ["--style"]]) expect(() => findStyle(argv)).toThrow(/--style/);
  });
});
