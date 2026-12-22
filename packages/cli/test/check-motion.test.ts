import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { parseCheckMotionArgs, parseMotionLog, runCheckMotionFromCli } from "../src/commands/check-motion.js";

// The file is longer than its picture, as when the audio outlasts it.
const HEAD = "  Duration: 00:00:30.00, start: 0.000000\nout_time=00:00:07.000000\nout_time=00:00:20.000000\n";

describe("parseMotionLog", () => {
  it.each([
    ["no holds", "", 0, 0],
    ["two holds", "freeze_start: 1\nfreeze_duration: 4\nfreeze_end: 5\nfreeze_start: 8\nfreeze_duration: 6\n", 10, 6],
    ["a hold open at the end", "freeze_start: 15\n", 5, 5],
  ])("adds up %s", (_name, log, frozen, longest) => {
    const report = parseMotionLog(HEAD + log);
    expect([report.frozenSeconds, report.longestHoldSeconds]).toEqual([frozen, longest]);
  });
  it("refuses a log without a duration", () => {
    expect(() => parseMotionLog("")).toThrow(/no duration/);
  });
});

describe("parseCheckMotionArgs", () => {
  it.each([[[]], [["--max-frozen", "5"]], [["a.mp4", "--max-frozen", "x"]], [["a.mp4", "--max-frozen", "101"]], [["a.mp4", "--max-frozn", "5"]], [["a.mp4", "b.mp4"]]])(
    "rejects %j",
    (argv) => expect(() => parseCheckMotionArgs(argv)).toThrow(),
  );
});

describe.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("check-motion on real clips (AC9)", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-motion-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  afterEach(() => {
    process.exitCode = undefined;
  });
  it.each([
    ["frozen", "color=c=red:s=64x64:r=10:d=3", 1],
    ["moving", "testsrc2=s=64x64:r=10:d=3", 0],
  ])("%s", async (name, source, exit) => {
    const file = join(dir, `${name}.mp4`);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", source, "-pix_fmt", "yuv420p", file]);
    await runCheckMotionFromCli([file]);
    expect(process.exitCode).toBe(exit);
  });
  const still = "color=c=red:s=64x64:r=10:d=2", moving = "testsrc2=s=64x64:r=10:d=2";
  const inTurn = "[0][1]concat=n=2:v=1:a=0[v]";
  it.each([
    ["a closed hold", [still, moving], inTurn, "frozen 2.0s of 4.0s"],
    ["a hold open at the end", [moving, still], inTurn, "frozen 2.0s of 4.0s"],
    ["a picture that starts late", [still, moving], "[0][1]concat=n=2:v=1:a=0,setpts=PTS+1/TB[v]", "frozen 2.0s of 4.0s"],
  ])("measures the picture, not longer audio, with %s", async (name, [a, b], graph, message) => {
    const file = join(dir, `${name}.mkv`);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", a!, "-f", "lavfi", "-i", b!, "-f", "lavfi", "-i", "sine=d=9",
      "-filter_complex", graph, "-map", "[v]", "-map", "2:a", "-pix_fmt", "yuv420p", file]);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await runCheckMotionFromCli([file]);
      expect(log.mock.calls[0]![0]).toContain(message);
    } finally {
      log.mockRestore();
    }
  });
  it.each([
    ["no hold at all", 10, ["--min-hold", "0"]],
    ["one frame", 10, ["--min-hold", "0.1"]],
    ["one frame at a frame rate with a rounded interval", 30, ["--min-hold", "0.033333"]],
    ["the default at 2 fps", 2, []],
    ["the default at 1 fps", 1, []],
  ])("refuses a hold too short to tell from motion: %s", async (_name, fps, flags) => {
    const file = join(dir, `moving-${fps}.mp4`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=64x64:r=${fps}:d=6`, "-pix_fmt", "yuv420p", file]);
    await expect(runCheckMotionFromCli([file, ...flags])).rejects.toThrow(/must be longer than one frame/);
    await runCheckMotionFromCli([file, "--min-hold", String(1.2 / fps)]);
    expect(process.exitCode).toBe(0);
  });
  it.each(["none.mp4", "", "pipe.mp4"])("refuses %j, which is not a file", async (name) => {
    if (name === "pipe.mp4") execFileSync("mkfifo", [join(dir, name)]);
    await expect(runCheckMotionFromCli([join(dir, name)])).rejects.toThrow(/not a video file/);
  });
  it.each([
    ["cut short", (bytes: Buffer) => bytes.subarray(0, Math.floor(bytes.length * 0.6))],
    ["overwritten in the middle", (bytes: Buffer) => bytes.fill(0xff, Math.floor(bytes.length * 0.4), Math.floor(bytes.length * 0.6))],
    ["missing its first frames", (bytes: Buffer) => bytes.fill(0, Math.floor(bytes.length * 0.1), Math.floor(bytes.length * 0.4))],
  ])("refuses to judge a video %s", async (name, damage) => {
    const file = join(dir, `${name}.mp4`);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:r=30:d=4",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
    writeFileSync(file, damage(readFileSync(file)));
    await expect(runCheckMotionFromCli([file])).rejects.toThrow(/could not read the whole/);
  });
  it("fails on a file that is not a video", async () => {
    const file = join(dir, "text.mp4");
    writeFileSync(file, "hello");
    await expect(runCheckMotionFromCli([file])).rejects.toThrow(/could not read/);
  });
});
