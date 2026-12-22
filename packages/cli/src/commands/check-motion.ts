// `claudevid check-motion <video>`: how much of a finished video stands still, measured with FFmpeg's
// freezedetect. Reads the file only.
import { spawn } from "node:child_process";
import { statSync } from "node:fs";

import { ArgError, findFlagValue } from "../args.js";

const NOISE = "-60dB";

export interface CheckMotionArgs {
  videoPath: string;
  maxFrozenPercent: number;
  minHoldSeconds: number;
}

export interface MotionReport {
  durationSeconds: number;
  frozenSeconds: number;
  frozenPercent: number;
  longestHoldSeconds: number;
  longestHoldAt: number;
}

function numberFlag(argv: string[], flag: string, fallback: number, max: number): number {
  const raw = findFlagValue(argv, flag);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (raw.trim() === "" || !(value >= 0 && value <= max)) {
    throw new ArgError(`${flag} must be a number from 0 to ${max}, got "${raw}"`);
  }
  return value;
}

export function parseCheckMotionArgs(argv: string[]): CheckMotionArgs {
  const videoPath = argv[0];
  if (!videoPath || videoPath.startsWith("--")) throw new ArgError("check-motion requires a video file path");
  for (let i = 1; i < argv.length; i += 2) {
    if (argv[i] !== "--max-frozen" && argv[i] !== "--min-hold") throw new ArgError(`check-motion does not know "${argv[i]}"`);
  }
  return {
    videoPath,
    maxFrozenPercent: numberFlag(argv, "--max-frozen", 10, 100),
    minHoldSeconds: numberFlag(argv, "--min-hold", 0.5, 3600),
  };
}

/** Reads FFmpeg's log and progress report. The length is that of the decoded picture: the file's own
 * `Duration:` also covers audio that outlasts it. A hold still open at the end of the file has a start but no reported duration. */
export function parseMotionLog(log: string): MotionReport {
  const clock = [...log.matchAll(/^out_time=(\d+):(\d+):([\d.]+)/gm)].at(-1);
  if (!clock) throw new Error("FFmpeg reported no duration for the picture in this file");
  const durationSeconds = Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);

  const holds: { at: number; seconds: number }[] = [];
  let openAt: number | undefined;
  for (const [, key, value] of log.matchAll(/freeze_(start|duration): (-?[\d.]+)/g)) {
    if (key === "start") openAt = Math.max(0, Number(value));
    else {
      holds.push({ at: openAt ?? 0, seconds: Number(value) });
      openAt = undefined;
    }
  }
  if (openAt !== undefined) holds.push({ at: openAt, seconds: Math.max(0, durationSeconds - openAt) });

  const frozenSeconds = Math.min(durationSeconds, holds.reduce((sum, hold) => sum + hold.seconds, 0));
  const longest = holds.reduce((a, b) => (b.seconds > a.seconds ? b : a), { at: 0, seconds: 0 });
  return {
    durationSeconds,
    frozenSeconds,
    frozenPercent: durationSeconds > 0 ? (100 * frozenSeconds) / durationSeconds : 0,
    longestHoldSeconds: longest.seconds,
    longestHoldAt: longest.at,
  };
}

function runFreezeDetect(args: CheckMotionArgs): Promise<string> {
  return new Promise((resolve, reject) => {
    const filter = `setpts=PTS-STARTPTS,freezedetect=n=${NOISE}:d=${args.minHoldSeconds}`;
    // Without -xerror FFmpeg exits 0 on a damaged file, and the part it never read would count as moving.
    const child = spawn(
      "ffmpeg",
      ["-nostdin", "-hide_banner", "-nostats", "-xerror", "-i", args.videoPath, "-map", "0:v:0", "-vf", filter, "-progress", "pipe:1", "-f", "null", "-"],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let log = "";
    let progress = "";
    child.stdout.on("data", (chunk) => (progress += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve(`${log}\n${progress}`) : reject(new Error(`ffmpeg could not read the whole of "${args.videoPath}": ${log.trim().split("\n").at(-1)}`)),
    );
  });
}

export async function runCheckMotionFromCli(argv: string[]): Promise<void> {
  const args = parseCheckMotionArgs(argv);
  // A pipe or a URL could keep FFmpeg waiting for ever.
  if (!statSync(args.videoPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`"${args.videoPath}" is not a video file on disk`);
  }
  const log = await runFreezeDetect(args);
  const report = parseMotionLog(log);
  // freezedetect takes every frame of a moving picture for a hold when a hold may be as short as one frame.
  const frames = Number([...log.matchAll(/^frame=\s*(\d+)/gm)].at(-1)?.[1]), frameSeconds = report.durationSeconds / frames;
  if (!(args.minHoldSeconds > frameSeconds * 1.005)) {
    throw new ArgError(`--min-hold is ${args.minHoldSeconds} s, but must be longer than one frame of this video, ${frameSeconds.toFixed(3)} s`);
  }
  const ok = report.frozenPercent <= args.maxFrozenPercent;
  const longest = report.longestHoldSeconds
    ? `, longest hold ${report.longestHoldSeconds.toFixed(1)}s at ${report.longestHoldAt.toFixed(1)}s`
    : "";
  console.log(
    `${ok ? "ok" : "too still"}: frozen ${report.frozenSeconds.toFixed(1)}s of ${report.durationSeconds.toFixed(1)}s ` +
      `(${report.frozenPercent.toFixed(1)}%, limit ${args.maxFrozenPercent}%)${longest}`,
  );
  process.exitCode = ok ? 0 : 1;
}
