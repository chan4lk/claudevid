// The input that the three example pages share (AC16).
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript, shipped to the browser as it is
import { promptInput } from "../lib/motion.js";

const names = ["tokens", "prefill", "attention", "blend", "decode", "cache", "model", "weights"];
const page = {
  labels: Object.fromEntries(names.map((name) => [name, name])),
  beats: [["prefill", 5, 4], ["attention", 4, 1], ["blend", 3, 1], ["decode", 2, 1]],
};
const read = (params: object, cues: object = {}) => promptInput({ params, cues }, page);

describe("promptInput", () => {
  it.each(names)("puts the last prompt word into the label %s, as often as it is named", (name) => {
    const { labels } = read({ tokens: ["a", "b", "$&"], labels: { [name]: "{token} and {token}" } });
    expect(labels[name]).toBe("$& and $&");
  });
  it("leaves marks in a word alone when the page splits a label first", () => {
    const { marked, say } = read({ tokens: ["a", "b", "x*y"], labels: { prefill: "*Now* {token}" } });
    expect(marked.prefill.split("*").map(say)).toEqual(["", "Now", " x*y"]);
  });
  it.each([
    [{}, [5, 9, 12, 14]],
    [{ attention: 20 }, [5, 20, 23, 25]],
    [{ prefill: 10 }, [10, 14, 17, 19]],
    [{ prefill: 4, decode: 30 }, [4, 8, 11, 30]],
  ])("keeps the usual gap for a cue missing from %j", (cues, want) => {
    expect(Object.values(read({}, cues).cues)).toEqual(want);
  });
  it.each([
    [{ tokens: "hi there" }, {}, /params\.tokens must be a list/],
    [{ output: 7 }, {}, /params\.output must be a list/],
    [{ labels: { cache: 3 } }, {}, /params\.labels\.cache must be text/],
    [{ weights: [1] }, {}, /params\.weights must/],
    [{}, { attention: 5.5 }, /cues\.attention is 5\.5 s, but must be at least 6\.00 s/],
  ])("refuses %j with cues %j", (params, cues, message) => {
    expect(() => read(params, cues)).toThrow(message);
  });
});
