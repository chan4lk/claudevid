// Pure functions of time: every scene must give the same picture for the same t, in any order.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
// Quintic smootherstep: zero velocity and acceleration at both ends.
export const smooth = (t, start = 0, dur = 1) => { const p = clamp((t - start) / dur); return p * p * p * (p * (p * 6 - 15) + 10); };
// Closed-form damped spring from 0 to 1. bounce 0 = critically damped.
export function spring(t, start = 0, { dur = 0.7, bounce = 0.25 } = {}) {
  const x = t - start; if (x <= 0) return 0;
  const zeta = clamp(1 - bounce, 0.05, 1), w = (2 * Math.PI) / dur;
  if (zeta >= 1) return 1 - Math.exp(-w * x) * (1 + w * x);
  const wd = w * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w * x) * (Math.cos(wd * x) + ((zeta * w) / wd) * Math.sin(wd * x));
}
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
// Slow idle drift so that nothing is ever fully still.
export const drift = (t, seed = 0, amp = 1) => amp * (Math.sin(t * 0.9 + seed * 12.9) * 0.6 + Math.sin(t * 1.7 + seed * 7.3) * 0.4);
function checkWords(name, list, min, max) {
  if (!Array.isArray(list) || !list.every((word) => typeof word === "string" && word.trim())) throw new Error(`params.${name} must be a list of words, none of them empty`);
  if (list.length < min || list.length > max) throw new Error(`params.${name} must have ${min} to ${max} words, not ${list.length}`);
}
/** Attention weights as given, once they are known to fit the tokens. */
export function checkWeights(weights, count) {
  if (!Array.isArray(weights) || weights.length !== count) throw new Error(`params.weights must have one number per token: ${count} tokens, ${weights?.length ?? 0} weights`);
  if (!weights.every((w) => typeof w === "number" && w >= 0 && w <= 1)) throw new Error("params.weights must be numbers from 0 to 1");
  const sum = weights.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 0.01) throw new Error(`params.weights must sum to 1, not ${sum.toFixed(3)}`);
  return weights;
}

/** Reads the values that every version of the prefill, attention and decode explainer shares, so that a spec means the
 * same in each style. `labels` are the page's own texts; `{token}` in any label becomes the last prompt word. A page
 * that reads marks in a label takes it from `marked` and calls `say` on each part, so a mark in a word stays as it is.
 * `beats` are [cue, usual seconds after the beat before, least seconds]: a cue that is not given keeps its usual gap. */
export function promptInput({ params = {}, cues = {} } = {}, { labels, beats }) {
  const { tokens = ["The", "cat", "sat", "on", "the"], output = ["mat", "."], fontFamily } = params;
  checkWords("tokens", tokens, 3, 8);
  checkWords("output", output, 1, 4);
  const weights = checkWeights(params.weights ?? (tokens.length === 5 ? [0.05, 0.3, 0.3, 0.25, 0.1] : tokens.map(() => 1 / tokens.length)), tokens.length);
  const say = (text) => text.replaceAll("{token}", () => tokens.at(-1)), marked = { ...labels, ...params.labels };
  for (const [name, text] of Object.entries(marked)) if (typeof text !== "string") throw new Error(`params.labels.${name} must be text`);
  const spoken = Object.fromEntries(Object.entries(marked).map(([name, text]) => [name, say(text)]));
  const at = {}; let before = 0;
  for (const [name, gap, least] of beats) {
    at[name] = cues[name] ?? before + gap;
    if (at[name] < before + least - 1e-6) throw new Error(`cues.${name} is ${at[name]} s, but must be at least ${(before + least).toFixed(2)} s`);
    before = at[name];
  }
  return { tokens, output, weights, labels: spoken, marked, say, cues: at, fontFamily };
}
