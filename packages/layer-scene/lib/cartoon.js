// Canvas 2D cartoon kit: rigged token characters, jars, ribbons, camera and a kitchen set.
// Every function is a pure function of its arguments. `t` is always the wall clock (idle motion);
// staged motion comes in through poses and 0..1 amounts, so narration can hold a beat without a freeze.
import { clamp, drift, lerp, rng, smooth, spring } from "./motion.js";

const TAU = Math.PI * 2;
const INK = "#1d2440";
const PAPER = "#fff8e8";
const FONT = "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold'";
const SINHALA = "'Sinhala Sangam MN', 'Noto Sans Sinhala', sans-serif";

// ---------- time ----------

/** Rises over `rise` from `a`, falls over `fall` from `b`. */
export const between = (t, a, b, rise = 0.2, fall = 0.3) => smooth(t, a, rise) * (1 - smooth(t, b, fall));

/** Maps the wall clock to story time. Beat i starts at second `cues[i]` and holds `lengths[i]` seconds of
 * staging: a longer gap waits at the end of the beat, a shorter one plays it faster. */
export function storyTime(t, cues, lengths) {
  let start = 0, i = 0;
  while (i + 1 < cues.length && t >= cues[i + 1]) start += lengths[i++];
  const u = Math.max(0, t - cues[i]);
  if (i + 1 === cues.length) return start + u;
  return start + Math.min(lengths[i], u * Math.max(1, lengths[i] / (cues[i + 1] - cues[i])));
}

/** Closed lids 0..1, a short blink every few seconds. */
export function blinkAt(t, seed) {
  const every = 2.6 + (seed % 3) * 0.55, u = (t + seed * 0.83) % every;
  return u < 0.2 ? Math.sin((u / 0.2) * Math.PI) : 0;
}

/** Where a character is at `t`. Moves, in time order: `{ k: "hop" | "run", t, d, to: [x, y], h, s, in }`.
 * h = arc height, s = scale to reach, in = share of the hop after which it is inside something. */
export function pose(from, moves, t) {
  let [x, y] = from, s = 1, sq = 1, rot = 0, run = 0, dir = 0, air = 0, ground = y, inside = false, shadow = true;
  for (const m of moves) {
    if (m.k === "hop") sq *= 1 - 0.2 * smooth(t, m.t - 0.2, 0.17) * (1 - smooth(t, m.t - 0.02, 0.1)); // anticipation
    if (t < m.t) continue;
    const u = t - m.t, p = clamp(u / m.d), x0 = x, y0 = y, dx = m.to[0] - x0;
    if (m.k === "hop") {
      x = lerp(x0, m.to[0], p); y = lerp(y0, m.to[1], p) - 4 * m.h * p * (1 - p);
      const a = Math.sin(Math.PI * p), landed = u - m.d;
      air = Math.max(air, a); sq *= 1 + 0.15 * a;
      rot += clamp(dx / 900, -0.4, 0.4) * Math.sin(TAU * p) * 0.8;
      if (landed > 0) sq *= 1 - 0.3 * Math.exp(-9 * landed) * Math.sin(21 * landed);
      shadow = a < 0.1 || y0 === m.to[1];
    } else {
      x = lerp(x0, m.to[0], smooth(t, m.t, m.d)); run = Math.sin(Math.PI * p) ** 0.7; dir = Math.sign(dx);
      rot += 0.2 * (Math.sin(TAU * p) * 0.6 + run * 0.4) * dir; y -= Math.abs(Math.sin(x / 52)) * 18 * run;
    }
    ground = m.to[1]; inside = m.in !== undefined && p >= m.in;
    if (m.s) s = lerp(s, m.s, smooth(t, m.t, m.d));
  }
  return { x, y, s, sq, rot, run, dir, air, ground, inside, shadow };
}

/** Point that eases from one target to the next. Path: `[[time, () => [x, y]], ...]`. */
export function follow(path, t, d = 0.32) {
  let f = path[0][1]();
  for (const [a, target] of path.slice(1)) if (t > a) { const n = target(), e = smooth(t, a, d); f = [lerp(f[0], n[0], e), lerp(f[1], n[1], e)]; }
  return f;
}
/** Pupil direction from (x, y) to a point, each axis -1..1. */
export function lookAt(x, y, [fx, fy]) {
  const dx = fx - x, dy = fy - y, m = Math.hypot(dx, dy) + 90;
  return [dx / m, dy / m];
}

// ---------- camera ----------

/** Camera `[x, y, zoom]`. `moves`: `[start, seconds, x, y, zoom]`. `kicks`: `[time, pixels]` impact shakes. */
export function camera(from, moves, kicks, story, t) {
  let c = from;
  for (const [a, d, ...to] of moves) { const e = smooth(story, a, d); c = c.map((v, i) => lerp(v, to[i], e)); }
  let [x, y, z] = c;
  for (const [a, k] of kicks) { const u = story - a; if (u > 0) y += k * Math.exp(-7 * u) * Math.sin(30 * u); }
  return [x + drift(t, 1, 7), y + drift(t, 3, 5), z];
}
/** Parallax layer: depth 1 is the action, less is further away, more is nearer. */
export function layer(g, [cx, cy, z], depth = 1) {
  const k = 1 + (z - 1) * depth;
  g.setTransform(k, 0, 0, k, 960 - k * (985 + (cx - 985) * depth), 540 - k * (440 + (cy - 440) * depth));
}
/** Back to screen pixels. */
export const screen = (g) => g.setTransform(1, 0, 0, 1, 0, 0);

// ---------- colour ----------

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, p) => { const B = hex(b); return toHex(hex(a).map((v, i) => lerp(v, B[i], p))); };
export const dark = (c, p = 0.25) => mix(c, "#2a1650", p);
export const light = (c, p = 0.3) => mix(c, "#fff6dc", p);
/** Weighted mix of colours. A plain mean of bright colours is mud, so the result is stretched back to full
 * brightness and saturation with its hue kept. */
export function blend(colours, weights) {
  const mean = [0, 1, 2].map((k) => weights.reduce((s, w, i) => s + w * hex(colours[i])[k], 0));
  const lo = Math.min(...mean), span = Math.max(...mean) - lo;
  return span < 6 ? PAPER : toHex(mean.map((v) => 62 + (193 * (v - lo)) / span));
}

// ---------- shapes ----------

/** 2D context of a 1920x1080 canvas, carrying the font for every kit text. */
export function stage(canvas, fontFamily) {
  const g = canvas.getContext("2d");
  g.fontFamily = `${fontFamily ?? FONT}, ${SINHALA}`;
  return g;
}
const fill = (g, c) => { g.fillStyle = c; g.fill(); };
const el = (g, x, y, rx, ry, c, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); if (c) fill(g, c); };
const rr = (g, x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (c) fill(g, c); };
const at = (g, x, y, fn, rot = 0, sx = 1, sy = sx) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(sx, sy); fn(); g.restore(); };
const faded = (g, a, fn) => { g.save(); g.globalAlpha *= clamp(a); fn(); g.restore(); };
const lin = (g, x0, y0, x1, y1, ...stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
function line(g, pts, w, c) {
  g.beginPath(); g.moveTo(...pts[0]);
  if (pts.length === 3) g.quadraticCurveTo(...pts[1], ...pts[2]); else g.lineTo(...pts[1]);
  g.lineWidth = w; g.lineCap = "round"; g.strokeStyle = c; g.stroke();
}
/** Text centred on (x, y) that shrinks to stay inside maxW x maxH, tall vowel signs included. */
export function fitText(g, s, x, y, size, maxW, maxH, c) {
  const mark = /^[^\p{L}\p{N}]+$/u.test(s); // a lone "." must still be seen
  if (mark) size *= 1.8;
  g.textAlign = "center"; g.fillStyle = c; g.font = `900 ${size}px ${g.fontFamily}`;
  let m = g.measureText(s);
  const k = Math.min(1, maxW / m.width, maxH / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  if (k < 1) { size *= k; g.font = `900 ${size}px ${g.fontFamily}`; }
  const up = m.actualBoundingBoxAscent * k, down = m.actualBoundingBoxDescent * k;
  // Words share a baseline; marks sit in the middle; nothing leaves the box.
  g.fillText(s, x, mark ? y + (up - down) / 2 : clamp(y + size * 0.33, y - maxH / 2 + up, y + maxH / 2 - down));
}
/** Soft additive light. */
export function glow(g, x, y, r, c, a) {
  if (a <= 0) return;
  faded(g, a, () => {
    g.globalCompositeOperation = "lighter";
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c + "00");
    g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  });
}
/** Ring of impact lines, `u` seconds after the hit. */
export function burst(g, u, x, y, c, R = 90, n = 9) {
  const p = u / 0.55; if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) ** 3, r1 = R * e, r0 = R * Math.max(0.72 * e, e * 1.5 - 0.6);
  if (r0 < r1) for (let k = 0; k < n; k++) { const a = (k / n) * TAU + x, cx = Math.cos(a), cy = Math.sin(a); line(g, [[x + cx * r0, y + cy * r0], [x + cx * r1, y + cy * r1]], 9 * (1 - p), c); }
}
/** Landing dust, `u` seconds after touch-down. */
export function puffs(g, u, x, y, n = 6, R = 90) {
  const p = u / 0.7; if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) ** 3;
  faded(g, 0.55 * (1 - p), () => { for (let k = 0; k < n; k++) { const s = (k - (n - 1) / 2) / (n / 2); el(g, x + s * R * (0.5 + e), y - 8 - 24 * e * (1 - Math.abs(s)), 9 + 16 * e, 8 + 13 * e, "#fff1dc"); } });
}

// ---------- faces ----------

/** Eye. look = pupil direction, lid = closed 0..1, low = smiling lower lid 0..1. */
export function eye(g, x, y, rx, ry, look, lid, skin, low = 0) {
  el(g, x, y, rx, ry, "#fff"); g.save(); g.clip();
  const px = x + look[0] * rx * 0.42, py = y + look[1] * ry * 0.42;
  el(g, px, py, rx * 0.56, ry * 0.56, INK); el(g, px - rx * 0.18, py - ry * 0.2, rx * 0.19, rx * 0.19, "#fff");
  if (lid > 0) {
    g.fillStyle = dark(skin, 0.07); g.fillRect(x - rx - 1, y - ry - 1, 2 * rx + 2, (2 * ry + 2) * lid);
    const ly = y - ry + 2 * ry * Math.min(lid, 0.93); line(g, [[x - rx, ly], [x, ly + ry * 0.12], [x + rx, ly]], 4, dark(skin, 0.6));
  }
  if (low > 0) el(g, x, y + ry * (2 - low * 0.75), rx * 1.5, ry, skin);
  g.restore();
}
/** Mouth: a smile line when closed, a tongue when open. */
export function mouth(g, x, y, w, open, c = INK) {
  g.beginPath(); g.moveTo(x - w / 2, y);
  if (open < 0.08) { g.quadraticCurveTo(x, y + w * 0.5, x + w / 2, y); g.lineWidth = 5; g.lineCap = "round"; g.strokeStyle = c; g.stroke(); return; }
  g.quadraticCurveTo(x, y + 3, x + w / 2, y); g.bezierCurveTo(x + w / 2, y + w * open * 1.1, x - w / 2, y + w * open * 1.1, x - w / 2, y); fill(g, c);
  g.save(); g.clip(); el(g, x, y + w * open * 0.95, w * 0.3, w * open * 0.4, "#ff7d8f"); g.restore();
}

// ---------- characters ----------

const COLOURS = ["#4f86f7", "#ff8636", "#f7c12f", "#35bd83", "#ee4f7c", "#9a68f5", "#2fc4dc"];
// One silhouette each. back / front draw the feature behind / on top of the body; `lag` trails the body's motion.
const LOOKS = [
  { w: 146, h: 176, r: 62, front(g, c) { // cap
    rr(g, -50, -6, 100, 17, 9, dark(c, 0.55)); rr(g, -34, -50, 68, 52, [16, 16, 4, 4], dark(c, 0.36)); g.fillStyle = "#ffd25e"; g.fillRect(-34, -14, 68, 9);
  } },
  { w: 150, h: 162, r: 58, back(g, c, f, lag, W, top, base) { // ears and tail
    for (const k of [-1, 1]) at(g, k * W * 0.31, top + 20, () => {
      g.beginPath(); g.moveTo(-24, 6); g.quadraticCurveTo(k * 8 - 4, -62, k * 12, -48); g.quadraticCurveTo(26, -20, 24, 6); fill(g, dark(c, 0.1));
      g.beginPath(); g.moveTo(-12, 4); g.quadraticCurveTo(k * 6, -40, k * 8, -34); g.quadraticCurveTo(14, -10, 13, 4); fill(g, light(c, 0.6));
    }, k * lag * 0.5, f);
    g.beginPath(); g.moveTo(W * 0.4, base - 24); g.bezierCurveTo(W * 0.85, base, W * (0.65 + lag), base - 70, W * (0.86 + lag * 0.7), base - 100);
    g.lineWidth = 17 * f; g.lineCap = "round"; g.strokeStyle = dark(c, 0.14); g.stroke();
  } },
  { w: 160, h: 150, r: 70, front(g, c) { // curls
    el(g, -20, -4, 21, 19, dark(c, 0.16)); el(g, 18, -7, 25, 22, dark(c, 0.1)); el(g, 0, -21, 19, 17, light(c, 0.1));
  } },
  { w: 132, h: 192, r: 60, front(g, c, lag) { // sprout
    line(g, [[0, 6], [lag * 14, -16], [lag * 40, -32]], 7, dark(c, 0.45));
    for (const k of [-1, 1]) el(g, lag * 40 + k * 17, -38, 19, 9, light(c, k > 0 ? 0.3 : 0.12), k * -0.45 + lag);
  } },
  { w: 148, h: 166, r: 64, front(g) { // chef's hat
    rr(g, -37, -20, 74, 30, 8, "#fff"); el(g, -27, -34, 24, 21, "#fff"); el(g, 26, -34, 24, 21, "#fff"); el(g, 0, -45, 29, 26, "#fff");
    faded(g, 0.5, () => rr(g, -37, -6, 74, 16, 8, "#d8d6ee"));
  } },
  { w: 176, h: 142, r: 34, stripes: true, back(g, c, f, lag, W, top) { // fringe
    for (const k of [-1, 1]) for (let n = 0; n < 5; n++) line(g, [[k * W * 0.47, top + 28 + n * 22], [k * (W * 0.47 + 20 * f), top + 32 + n * 22 + lag * 30]], 9, light(c, 0.45));
  } },
  { w: 134, h: 146, r: 66, front(g, c, lag) { line(g, [[0, 5], [6, -14], [15 + lag * 25, -20]], 8, dark(c, 0.3)); } }, // drop
];
/** Character `i`: look and colour come from cycled lists, so any word works. The colour list is offset on each
 * round so that a repeated look gets another colour. */
export function castMember(word, i) {
  const n = LOOKS.length;
  return { word, i, look: LOOKS[i % n], col: COLOURS[(i + 3 * Math.floor(i / n)) % n] };
}
/** Tip of the raised left hand. */
export const hand = (who, p) => [p.x - (who.look.w / 2 + 24) * p.s, p.y - (who.look.h + 6) * p.s];

/** Token character. `o`: p (pose), look, form 0..1 (paper ticket or syrup drop to character), limb 0..1,
 * syrup (drop colour; none = paper ticket), armL, armR, wow, joy, lid 0..1, tilt. */
export function token(g, who, t, o) {
  const { p } = o, { col: base0, look: L, i } = who, paper = !o.syrup;
  const f = clamp(o.form ?? 1, 0, 1.15), f1 = clamp(f), limb = clamp(o.limb ?? 1, 0, 1.2), wow = o.wow ?? 0, joy = o.joy ?? 0;
  const W = lerp(paper ? 188 : 74, L.w, f), H = lerp(paper ? 170 : 74, L.h, f), R = lerp(paper ? 8 : 37, L.r, f1), base = lerp(0, -20, f1), top = base - H;
  const col = light(mix(paper ? "#fff3d6" : o.syrup, base0, f1), paper ? 0 : 0.45 * Math.sin(Math.PI * f1)), breathe = 1 + 0.018 * Math.sin(t * 3.1 + i * 1.7);
  const lag = -p.rot * 0.9 + 0.07 * Math.sin(t * 2.7 + i) + (1 - p.sq) * 0.9, grown = f1 * limb;
  if (p.shadow) { const h = clamp((p.ground - p.y) / 260); faded(g, 0.28 * (1 - h) * f1, () => el(g, p.x, p.ground + 4, W * 0.52 * p.s * (1 - h * 0.4), 13 * p.s, "#0b1230")); }
  at(g, p.x, p.y, () => {
    if (!paper) glow(g, 0, -40, 150, light(o.syrup, 0.4), 0.8 * (1 - f1));
    const step = p.x / 34;
    if (limb > 0.02) for (const k of [-1, 1]) { // legs
      const phase = step + (k > 0 ? Math.PI : 0), a = p.run ? Math.sin(phase) : 0, up = p.run ? Math.max(0, Math.cos(phase)) : 0;
      const fx = k * W * 0.2 + a * 26 * p.run + p.air * k * 7, fy = -5 - up * 20 * p.run + p.air * 9;
      line(g, [[k * W * 0.2, base - 12], [k * W * 0.2 + a * 8, base * 0.5], [fx, fy]], 15 * limb, dark(base0, 0.38));
      el(g, fx + 5 * (p.dir || k), fy + 1, 17 * limb, 10 * limb, INK);
    }
    if (grown > 0.02) L.back?.(g, base0, grown, lag, W, top, base);
    if (limb > 0.02) for (const k of [-1, 1]) { // arms
      const up = (k < 0 ? o.armL : o.armR) ?? 0, sw = p.run ? Math.sin(step + (k > 0 ? 0 : Math.PI)) * 34 * p.run : 5 * Math.sin(t * 2.3 + i + k);
      const sx = k * (W / 2 - 8), sy = base - H * 0.44, hx = lerp(sx, sx + k * lerp(27, 30, up) + sw * 0.8, limb), hy = lerp(sy, sy + lerp(38, -72, up) - p.air * 34 * (1 - up) - Math.abs(sw) * 0.3, limb);
      line(g, [[sx, sy], [sx + k * lerp(34, 40, up), sy + lerp(16, 4, up)], [hx, hy]], 14 * limb, dark(base0, 0.16)); el(g, hx, hy, 13 * limb, 13 * limb, light(base0, 0.35));
    }
    rr(g, -W / 2, top, W, H, [R, R, R * 0.72, R * 0.72], col); g.save(); g.clip();
    faded(g, f1, () => rr(g, -W / 2 - 40, top - 26, W + 18, H + 12, R, light(col, 0.12))); // lit side, so the shade stays right and low
    if (L.stripes) faded(g, 0.5 * f1, () => { g.fillStyle = light(base0, 0.35); for (const k of [-1, 0, 1]) g.fillRect(k * 60 - 7, top, 14, H); });
    if (!paper) faded(g, 0.6 * (1 - f1), () => el(g, -14, base - H * 0.68, 12, 9, "#fff"));
    g.restore();
    faded(g, 0.5 * f1, () => el(g, -W * 0.3, top + H * 0.13, W * 0.11, H * 0.045, "#fff", -0.6));
    // The apron carries the word; the word on the ticket grows into it.
    const aw = W * 0.8 * f1, ah = H * 0.43, ay = base - ah - 8;
    if (f1 > 0.03) faded(g, f1, () => { line(g, [[-W / 2 + 5, ay + 14], [W / 2 - 5, ay + 14]], 6, PAPER); rr(g, -aw / 2, ay, aw, ah, 20, PAPER); });
    faded(g, paper ? 1 : f1 * 2 - 1, () => fitText(g, who.word, 0, lerp(-H / 2, ay + ah / 2, f1), lerp(74, 55, f1), W * lerp(0.86, 0.72, f1), lerp(110, ah - 6, f1), INK));
    const e = clamp(limb);
    if (e > 0.02) {
      const ey = top + H * 0.29, lx = o.look[0] * 5, big = (1 + 0.16 * wow) * e;
      for (const k of [-1, 1]) eye(g, k * 23 + lx, ey + o.look[1] * 3, 19 * big, 23 * big, o.look, clamp(Math.max(o.lid ?? 0, blinkAt(t, i))), col, joy * 0.8);
      faded(g, 0.55 * e, () => { for (const k of [-1, 1]) el(g, k * 47 + lx, ey + 21, 10, 6, mix(base0, "#ff3f6c", 0.55)); });
      if (e > 0.5) mouth(g, lx * 1.3, ey + 23, 24, Math.max(wow, joy * 0.75) * 0.9);
      for (const k of [-1, 1]) line(g, [[k * 13 + lx, ey - 29 - 7 * wow], [k * 32 + lx, ey - 30 - 9 * wow + k * 2]], 5 * e, dark(base0, 0.5));
    }
    if (grown > 0.02 && L.front) at(g, 0, top, () => L.front(g, base0, lag), lag * 0.25, grown);
  }, p.rot + (o.tilt ?? 0), p.s * (2 - p.sq) * (2 - breathe), p.s * p.sq * breathe);
}

// ---------- jar, ribbon, pot ----------

/** Jar flying up to its shelf place, `u` seconds after launch. */
export function jarPose(u, d, x, y, from, spin = 1) {
  const p = clamp(u / d), landed = Math.max(0, u - d);
  return { x, y: lerp(from, y, p) - 520 * p * (1 - p), sq: (1 + 0.16 * Math.sin(Math.PI * p)) * (1 - 0.26 * Math.exp(-8 * landed) * Math.sin(20 * landed)), rot: 0.16 * Math.sin(TAU * p) * spin };
}
/** Labelled jar of syrup: label = key, syrup = value. `o`: p, look, wake, key, value 0..1, scale. */
export function jar(g, who, t, { p, look, wake = 0, key = 0, value = 0, scale = 1 }) {
  const { col: c, i } = who, w = 142, h = 176, bob = 1 + 0.012 * Math.sin(t * 2.2 + i * 2) + 0.03 * wake * Math.sin(t * 9 + i);
  glow(g, p.x, p.y - 85 * scale, 175 * scale, c, value * 0.55);
  at(g, p.x, p.y, () => {
    rr(g, -w / 2, -h, w, h, [40, 40, 24, 24], "#bfe6ee"); g.save(); g.clip();
    const s = Math.sin(t * 2.4 + i) * 4 + p.rot * 60;
    g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h * 0.84 - s); g.quadraticCurveTo(0, -h * 0.84 + s * 2, w, -h * 0.84 + s); g.lineTo(w, 0); fill(g, c);
    rr(g, w / 2 - 24, -h, 40, h, 0, dark(c, 0.2)); faded(g, 0.55, () => rr(g, -w / 2 + 11, -h + 42, 11, 62, 6, "#fff"));
    for (let n = 0; n < 4; n++) { const u = (t * 0.24 + n * 0.27 + i * 0.13) % 1; faded(g, 0.5 * Math.sin(Math.PI * u), () => el(g, -40 + n * 27, -10 - u * 125, 5, 5, light(c, 0.7))); }
    g.restore();
    rr(g, -49, -h - 19, 98, 30, 11, "#ffe2a4"); rr(g, -49, -h - 1, 98, 12, 7, "#dda84e");
    const ey = -h + 58, lid = clamp(Math.max(0.62 * (1 - clamp(wake * 1.6)), blinkAt(t, i + 11)));
    for (const k of [-1, 1]) eye(g, k * 21, ey, 15 + 3 * wake, 17 + 4 * wake, look, lid, c);
    mouth(g, 0, ey + 21, 18, wake > 0.35 ? wake * 0.8 : 0);
    at(g, 0, -39, () => {
      g.save(); g.shadowColor = "#4fdcff"; g.shadowBlur = 34 * key; rr(g, -59, -30, 118, 60, 13, mix(PAPER, "#7deaff", clamp(key))); g.restore();
      fitText(g, who.word, 0, 0, 53, 104, 54, INK);
    }, -0.02 * (i % 2 ? 1 : -1), 1 + 0.07 * key);
  }, p.rot, scale * (2 - p.sq) * (2 - bob), scale * p.sq * bob);
}
/** Tapered strip along `path(u) -> [x, y]`, drawn from u = a to b, w0 wide at 0 and w1 at 1. */
export function ribbon(g, path, a, b, w0, w1, c, wobble = 0) {
  if (b - a < 0.004) return;
  const n = 34, left = [], right = [];
  for (let k = 0; k <= n; k++) {
    const u = lerp(a, b, k / n), [x, y] = path(u), [x2, y2] = path(u + 0.01), m = Math.hypot(x2 - x, y2 - y) || 1;
    const w = (lerp(w0, w1, u) / 2) * (1 + wobble * Math.sin(u * 16)), nx = ((y2 - y) / m) * w, ny = ((x2 - x) / m) * w;
    left.push([x - nx, y + ny]); right.push([x + nx, y - ny]);
  }
  g.beginPath(); left.concat(right.reverse()).forEach((q, k) => (k ? g.lineTo(...q) : g.moveTo(...q))); fill(g, c);
  const end = path(b), r = lerp(w0, w1, b) / 2; el(g, ...end, r, r, c);
}
/** Query ribbon from a hand to a label. out / gone 0..1 = drawn / pulled in, w = weight, thick 0..1 = weight shown. */
export function queryRibbon(g, [hx, hy], [x1, y1], w, out, gone, thick, t) {
  if (out <= 0 || gone >= 1) return;
  const mx = (hx + x1) / 2, my = (hy + y1) / 2 + 22 + Math.abs(hx - x1) * 0.03, W = lerp(6, 4 + 58 * w, thick);
  const path = (u) => [(1 - u) ** 2 * hx + 2 * u * (1 - u) * mx + u * u * x1, (1 - u) ** 2 * hy + 2 * u * (1 - u) * my + u * u * y1 + Math.sin(u * 9 - t * 6) * 3 * Math.sin(u * Math.PI)];
  faded(g, 0.95, () => { ribbon(g, path, gone, out, 6, W, "#ffd84a"); ribbon(g, path, gone, out, 2, W * 0.35, "#fff7c4"); });
  if (out > 0.98 && gone < 0.02) for (let n = 0; n < 2; n++) el(g, ...path((t * 0.9 + n / 2) % 1), 5 + 12 * w, 5 + 12 * w, "#fffbe0");
}
/** Syrup stream from a tap into a pot. a / b = tail / head of the stream 0..1, w = weight. */
export function pour(g, [x0, y0], [x1, y1], w, a, b, c, t) {
  if (b <= 0 || a >= 1) return;
  const path = (u) => [lerp(x0, x1, u), lerp(y0, y1, u * u)];
  ribbon(g, path, a, b, 7 + 74 * w, 5 + 60 * w, dark(c, 0.1), 0.05);
  ribbon(g, (u) => { const q = path(u); return [q[0], q[1] - 5 * w - 1]; }, a, b, 5 + 48 * w, 3 + 40 * w, light(c, 0.12), 0.05);
  for (let n = 0; n < 5; n++) { const u = (t * 1.5 + n / 5 + x0 * 0.007) % 1; if (u > a && u < b) { const q = path(u); faded(g, 0.75, () => el(g, q[0], q[1] - 12 * w, 3 + 13 * w, 2 + 6 * w, "#fff", 0.2)); } }
}
/** Glass mixing pot. level 0..1, col = mixed colour, swirls `[[colour, weight], ...]` seen while stir > 0. */
export function pot(g, x, y, t, { level = 0, col = PAPER, stir = 0, swirls = [], shake = 0 }) {
  rr(g, x - 13, y + 80, 26, 90, 4, "#c98235"); rr(g, x + 3, y + 80, 10, 90, 4, "#9c5d28"); rr(g, x - 58, y + 133, 116, 20, 8, "#e9a34c");
  const wob = 1 + 0.03 * Math.sin(t * 17) * shake; glow(g, x, y + 40, 210, col, level * (1 - stir) * 0.45);
  at(g, x, y, () => {
    g.beginPath(); g.moveTo(-98, 0); g.bezierCurveTo(-96, 118, 96, 118, 98, 0); g.closePath(); fill(g, "#a9dbe6"); g.save(); g.clip();
    const top = lerp(98, 14, level); g.beginPath(); g.moveTo(-110, 130); g.lineTo(-110, top);
    for (let k = -110; k <= 110; k += 11) g.lineTo(k, top + Math.sin(k * 0.05 + t * 7) * (2 + 4 * stir));
    g.lineTo(110, 130); fill(g, col); g.clip();
    if (level > 0.02) {
      swirls.forEach(([c, w], i) => { const a = t * 3.4 + (i * TAU) / swirls.length; faded(g, 0.95 * stir, () => el(g, Math.cos(a) * 42, 58 + Math.sin(a) * 24, 20 + 95 * w, 9 + 30 * w, c, a)); });
      faded(g, 0.5 * (1 - stir), () => el(g, 0, top + 4, 92, 9, light(col, 0.6)));
    }
    g.restore();
    faded(g, 0.6, () => line(g, [[-76, 22], [-70, 56], [-44, 76]], 9, "#fff")); rr(g, -107, -9, 214, 17, 9, "#e9a34c"); rr(g, -101, -7, 130, 5, 3, "#ffd48a");
  }, 0, wob, 2 - wob);
}

// ---------- captions ----------

const ROLES = { query: "#ffd84a", key: "#7deaff", value: "#ff8a70" };
/** Caption that pops in word by word (letters would break Sinhala conjuncts). `{query|text}`, `{key|text}` and
 * `{value|text}` colour a phrase. `u` = seconds since it entered, `gone` = seconds since it began to leave. `say` fills
 * in the words of the video after the marks are read, so that marks inside a word are shown as they are. */
export function caption(g, s, u, gone = 0, { y = 118, say = (text) => text } = {}) {
  if (u <= 0 || gone > 0.8) return;
  const words = [...s.matchAll(/\{(\w+)\|((?:\{\w+\}|[^}])*)\}|(?:(?!\{\w+\|)[^])+|\{/g)].flatMap((m) => say(m[2] ?? m[0]).split(/(\s+)/).filter(Boolean).map((w) => [w, ROLES[m[1]] ?? "#fff3d6"]));
  g.font = `900 66px ${g.fontFamily}`;
  const wide = words.map(([w]) => g.measureText(w).width), total = wide.reduce((a, b) => a + b, 0), k = Math.min(1, 1640 / total);
  let x = -total / 2;
  at(g, 960, y, () => words.forEach(([w, c], i) => {
    const p = spring(u, i * 0.07, { dur: 0.5, bounce: 0.35 }), q = smooth(gone, i * 0.03, 0.26);
    faded(g, clamp(p) * (1 - q), () => {
      g.font = `900 66px ${g.fontFamily}`; g.textAlign = "left";
      for (const [dy, ink] of [[5, "#0a1c2a"], [0, c]]) { g.fillStyle = ink; g.fillText(w, x, 46 * (1 - p) - 30 * q + dy); }
    });
    x += wide[i];
  }), 0, k);
}
/** Dark band that keeps captions readable over the set. */
export function captionBand(g) { faded(g, 0.85, () => { g.fillStyle = lin(g, 0, 0, 0, 230, "#0c2433", "#0c243300"); g.fillRect(0, 0, 1920, 230); }); }
/** Weight tag: grows and turns yellow with the weight, relative to `max`. */
export function weightTag(g, x, y, w, max, p, t, scale = 1) {
  if (p < 0.01) return;
  at(g, x, y, () => { rr(g, -46, -27, 92, 52, 16, mix(PAPER, "#ffd84a", w / max)); fitText(g, w.toFixed(2).replace(/^0/, ""), 0, 0, 42, 82, 44, INK); }, 0.05 * Math.sin(t * 2 + x), p * scale * lerp(0.86, 1.12, w / max));
}
/** Darkens the edges around a point of interest, given in world coordinates. */
export function vignette(g, cam, [fx, fy]) {
  screen(g);
  const x = 960 + clamp((fx - cam[0]) * cam[2], -500, 500) * 0.5, y = 540 + clamp((fy - cam[1]) * cam[2], -300, 300) * 0.5;
  const v = g.createRadialGradient(x, y, 480, x, y, 1230); v.addColorStop(0, "#07142400"); v.addColorStop(1, "#071424b0"); g.fillStyle = v; g.fillRect(0, 0, 1920, 1080);
}
export function dim(g, a) { screen(g); faded(g, a, () => { g.fillStyle = "#06182a"; g.fillRect(0, 0, 1920, 1080); }); }

// ---------- kitchen set ----------

/** World positions of the set: tops of the counter, oven and shelf, and the oven's inside floor. */
export const SET = { counter: 880, oven: 452, shelf: 130, inside: 776, centre: 1150, width: 1330 };

/** Oven, the model. door 0 shut..1 open, heat 0..1, squash, look, happy 0..1; `inside()` draws behind the glass. */
export function oven(g, t, { door, heat, squash = 1, look, happy = 0, label }, inside) {
  const sq = squash + 0.004 * Math.sin(t * 2) + heat * Math.sin(t * 24) * 0.012, X = SET.centre;
  at(g, X, 872, () => {
    g.translate(-X, -872); for (const x of [560, 1740]) rr(g, x - 34, 840, 68, 46, 14, "#b46c2c");
    rr(g, 448, 440, 1404, 418, [58, 58, 46, 46], "#d9b98b"); g.save(); g.clip(); rr(g, 430, 420, 1386, 414, 58, "#fbeccd"); rr(g, 448, 440, 1404, 24, 0, "#fff8e6"); g.restore();
    rr(g, 462, 436, 1376, 24, 12, "#e9a34c"); rr(g, 480, 439, 900, 7, 4, "#ffd691");
    g.save(); rr(g, 470, 556, 1360, 250, [58, 58, 106, 106], "#d98a3a");
    rr(g, 486, 572, 1328, 218, [44, 44, 92, 92], lin(g, 0, 572, 0, 790, "#4a1626", "#8a2a2c", "#d9572f")); g.clip();
    glow(g, X, 800, 760, "#ff9a3a", 0.35 + 0.5 * heat + 0.06 * Math.sin(t * 5));
    for (let k = 0; k < 7; k++) el(g, 580 + 190 * k, 786, 78, 14, k % 2 ? "#7c2a31" : "#702531");
    inside();
    for (let n = 0; n < 14; n++) { const u = (t * 0.7 + n * 0.37) % 1; faded(g, heat * Math.sin(Math.PI * u), () => el(g, 520 + ((n * 197) % 1260) + Math.sin(t * 3 + n) * 14, 790 - u * 200, 6, 9, "#ffd35a")); }
    const dy = -230 * door; faded(g, 0.17 + 0.2 * heat, () => { g.fillStyle = "#ffb35b"; g.fillRect(480, 572 + dy, 1340, 222); });
    faded(g, 0.25, () => { for (const x of [600, 690, 1420]) { g.beginPath(); g.moveTo(x, 572 + dy); g.lineTo(x + 46, 572 + dy); g.lineTo(x - 54, 794 + dy); g.lineTo(x - 100, 794 + dy); fill(g, "#fff"); } });
    rr(g, 480, 776 + dy, 1340, 16, 0, "#e9a34c"); g.restore();
    for (const k of [-1, 1]) {
      const x = X + k * 62; el(g, x, 520, 45, 45, "#d98a3a"); el(g, x, 518, 41, 41, "#fbeccd"); eye(g, x, 520, 36, 36, look, Math.max(blinkAt(t, 5.3), heat * 0.45), "#fbeccd", happy * 0.7);
      line(g, [[X + k * 30, 474 - 7 * heat], [x, 456 - 4 * happy], [X + k * 96, 474 + 6 * heat]], 11, "#8b4a22"); faded(g, 0.55, () => el(g, X + k * 148, 532, 27, 14, "#ff8f74"));
    }
    rr(g, 560, 478, 254, 66, 18, "#b46c2c"); rr(g, 566, 482, 242, 56, 15, "#ffd06b"); fitText(g, label, 687, 510, 56, 218, 50, "#5a2b17");
    for (let k = 0; k < 3; k++) { const x = 1520 + k * 96; el(g, x, 512, 31, 31, "#d98a3a"); el(g, x, 509, 27, 27, "#ff7a55"); at(g, x, 509, () => rr(g, -4, -24, 8, 22, 4, "#fff4dd"), 0.5 + k + heat * 2.2 + Math.sin(t + k) * 0.12); }
  }, 0, 2 - sq, sq);
  for (let n = 0; n < 7; n++) { const u = (t * 0.32 + n / 7) % 1; faded(g, (0.16 + 0.3 * heat) * Math.sin(Math.PI * u), () => el(g, 1880 + Math.sin(u * 5 + n) * 26, 450 - u * 330, 18 + 46 * u, 16 + 38 * u, "#fff1dc")); }
}
/** Shelf with a tap under each column. taps = open amount 0..1 per column x, dip = pixels it gives way. */
export function shelf(g, columns, taps, dip = 0, scale = 1) {
  const y = SET.shelf;
  at(g, 0, dip, () => {
    for (const x of [530, 1150, 1770]) rr(g, x - 9, y + 10, 18, 66, 8, "#7d4425");
    faded(g, 0.25, () => rr(g, 476, y + 34, 1360, 22, 10, "#08192a")); rr(g, 470, y - 2, 1360, 32, 12, "#a8602f"); rr(g, 470, y - 2, 1360, 13, 7, "#d98f4c");
    columns.forEach((x, i) => at(g, x, y + 14, () => { rr(g, -15, 0, 30, 31, 8, "#8d98a8"); rr(g, -11, 0, 9, 28, 4, "#d6deea"); at(g, 0, 7, () => rr(g, -21, -5, 42, 10, 5, "#f05a5a"), taps[i] * 1.5); }, 0, scale));
  });
}
/** Hanging sign with a rolling number: `from` turns into `to` as roll goes 0..1. drop 0 = hoisted out of view. */
export function sign(g, x, t, { label, from, to, roll, drop }) {
  if (drop <= 0.001) return;
  at(g, x, -170 - 460 * (1 - drop), () => {
    for (const k of [-1, 1]) line(g, [[k * 80, -400], [k * 88, 110]], 7, "#c98235");
    rr(g, -142, 96, 284, 196, 26, "#7d4425"); rr(g, -132, 104, 264, 178, 20, "#24394a"); fitText(g, label, 0, 146, 53, 240, 58, "#ffe8b8");
    g.save(); g.beginPath(); g.rect(-90, 180, 180, 92); g.clip();
    fitText(g, String(from), 0, 226 - roll * 92, 82, 170, 84, "#ffd84a"); fitText(g, String(to), 0, 318 - roll * 92, 82, 170, 84, "#ffd84a"); g.restore();
  }, 0.018 * Math.sin(t * 1.3));
}
/** Peg rail that holds the paper tickets. pegs = x positions, dy = tickets' drop offset. */
export function rail(g, x, y, w, pegs, dy) {
  rr(g, x - w / 2, y, w, 14, 7, "#c98235"); for (const p of pegs) rr(g, p - 7, y + 3 + dy, 14, 34, 5, "#ef6a4f");
}
/** Dashed tear line between two tickets. */
export function perforation(g, x, y, h) { g.save(); g.setLineDash([9, 9]); line(g, [[x, y], [x, y + h]], 3, "#cdb48a"); g.restore(); }

const R0 = rng(7);
const TOWN = Array.from({ length: 34 }, (_, i) => ({ x: -1500 + i * 95 + R0() * 40, w: 80 + R0() * 60, h: 120 + R0() * 230, win: Array.from({ length: 8 }, () => R0()) }));
const STARS = Array.from({ length: 60 }, () => [R0() * 2600 - 1400, R0() * 420 - 40, 1 + R0() * 2.4, R0() * 9]);
/** Back of the kitchen: wall, night window, tiles, pans, plants, lamps. */
export function kitchen(g, cam, t) {
  const wx = -640, wy = 30, ww = 900, wh = 600, arch = [230, 230, 20, 20];
  screen(g); g.fillStyle = lin(g, 0, 0, 0, 1080, "#1d5566", "#2b7480"); g.fillRect(0, 0, 1920, 1080);
  layer(g, cam, 0.85); const wall = g.getTransform();
  g.save(); rr(g, wx - ww / 2, wy, ww, wh, arch); g.clip();
  g.fillStyle = lin(g, 0, wy, 0, wy + wh, "#16205a", "#4a4a9e", "#f08a7a"); g.fillRect(wx - ww / 2, wy, ww, wh);
  layer(g, cam, 0.5); for (const [x, y, r, s] of STARS) faded(g, 0.5 + 0.4 * Math.sin(t * 1.6 + s), () => el(g, x, y, r, r, "#fff"));
  glow(g, 330, 190, 230, "#ffe9a8", 0.4); el(g, 330, 190, 62, 62, "#fff0c2"); el(g, 312, 176, 12, 12, "#f0d99c"); el(g, 348, 206, 17, 15, "#f0d99c");
  layer(g, cam, 0.6); for (const b of TOWN) { g.fillStyle = "#2c2a68"; g.fillRect(b.x, 640 - b.h, b.w, 500); b.win.forEach((v, k) => { if (v > 0.45) { g.fillStyle = v > 0.7 ? "#ffd27a" : "#e99a6a"; g.fillRect(b.x + 14 + (k % 2) * 34, 660 - b.h + (k >> 1) * 42, 17, 22); } }); }
  g.setTransform(wall); g.restore(); g.setTransform(wall);
  g.lineWidth = 26; g.strokeStyle = "#f4d9ae"; rr(g, wx - ww / 2, wy, ww, wh, arch); g.stroke();
  g.lineWidth = 12; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx, wy + wh); g.moveTo(wx - ww / 2, wy + 330); g.lineTo(wx + ww / 2, wy + 330); g.stroke(); rr(g, wx - ww / 2 - 34, wy + wh - 6, ww + 68, 34, 12, "#e2b777");
  for (let r = 0; r < 5; r++) for (let k = 0; k < 43; k++) rr(g, -1900 + k * 112 + (r % 2) * 56, 672 + r * 58, 104, 50, 9, ["#3f8f97", "#398690", "#469aa0"][(k * 7 + r * 3) % 3]);
  rr(g, -2000, 652, 5000, 14, 7, "#e9a34c");
  for (const [x0, n] of [[2060, 4], [-1560, 3]]) {
    rr(g, x0 - 60, 150, n * 128 + 30, 13, 6, "#c98235");
    for (let k = 0; k < n; k++) at(g, x0 + k * 128, 160, () => {
      const c = ["#e8803f", "#c7d3df", "#d65c5c", "#e9b24c"][k % 4]; rr(g, -6, 0, 12, 118, 6, dark(c, 0.3));
      if (k % 2) el(g, 0, 142, 27, 38, c); else { el(g, 0, 164, 56, 56, dark(c, 0.15)); el(g, -4, 160, 47, 47, c); faded(g, 0.4, () => el(g, -20, 143, 10, 17, "#fff", 0.6)); }
    }, 0.035 * Math.sin(t * 1.2 + k * 1.3 + x0));
  }
  layer(g, cam, 0.93); for (const x of [-150, 1925]) {
    rr(g, x - 105, 470, 210, 17, 7, "#d98f4c"); for (let k = -2; k <= 2; k++) line(g, [[x, 440], [x + k * 22, 370], [x + k * 48 + Math.sin(t * 1.1 + k) * 7, 390 + Math.abs(k) * 26]], 15, k % 2 ? "#4bbf7c" : "#2f9c68");
    rr(g, x - 41, 410, 82, 62, [8, 8, 22, 22], "#ef6a4f"); rr(g, x - 47, 402, 94, 19, 8, "#ff8a68");
  }
  layer(g, cam, 1.08); for (const [x, s] of [[-1500, 0], [-190, 1], [2110, 3]]) at(g, x, -420, () => {
    const shade = (cx, cy, x) => { g.beginPath(); g.moveTo(-90, 408); g.quadraticCurveTo(-80, 316, 0, 312); g.quadraticCurveTo(cx, cy, x, 408); g.closePath(); };
    line(g, [[0, -300], [0, 330]], 7, "#13303c");
    faded(g, 0.1, () => { g.globalCompositeOperation = "lighter"; g.beginPath(); g.moveTo(-70, 410); g.lineTo(70, 410); g.lineTo(380, 1330); g.lineTo(-380, 1330); fill(g, lin(g, 0, 410, 0, 1330, "#ffdf9a", "#00000000")); });
    el(g, 0, 408, 34, 26, "#fff4c9"); shade(80, 316, 90); fill(g, "#ef6a4f"); shade(-36, 330, -44); fill(g, "#ff8d6b"); glow(g, 0, 415, 230, "#ffdf9a", 0.42);
  }, 0.014 * Math.sin(t * 0.9 + s * 2));
}
export function counter(g) {
  rr(g, -3200, 838, 7200, 74, 0, "#f0c48a"); rr(g, -3200, 838, 7200, 10, 0, "#ffe0ae"); rr(g, -3200, 910, 7200, 500, 0, "#8d4a2c"); rr(g, -3200, 910, 7200, 17, 0, "#6d3520");
  for (let k = -10; k < 14; k++) { rr(g, k * 300 + 24, 950, 252, 300, 18, "#a35a35"); rr(g, k * 300 + 120, 978, 60, 13, 6, "#e9a34c"); }
}
let nearPlant; // painted once: canvas blur is slow per frame
/** Blurred plants close to the lens at world `xs`, and floating dust. */
export function foreground(g, cam, t, xs) {
  if (!nearPlant) {
    nearPlant = document.createElement("canvas"); nearPlant.width = 520; nearPlant.height = 620;
    const m = nearPlant.getContext("2d"), c = ["#0f3a44", "#135048", "#0c2f3c"]; m.filter = "blur(9px)";
    for (let k = -3; k <= 3; k++) line(m, [[260, 500], [260 + k * 40, 260], [260 + k * 68, 110 + Math.abs(k) * 52]], 46, c[(k + 3) % 3]);
    rr(m, 150, 430, 220, 170, 30, "#4d2030");
  }
  layer(g, cam, 1.45); xs.forEach((x, i) => at(g, x, 1140, () => g.drawImage(nearPlant, -260, -600), 0.02 * Math.sin(t * 0.8 + i), 1.2));
  layer(g, cam, 1.2); for (let n = 0; n < 40; n++) { const x = -1700 + ((n * 397 + t * (8 + (n % 5) * 4)) % 4200), y = -150 + ((n * 211) % 950) + drift(t, n, 22); faded(g, 0.16 + 0.14 * Math.sin(t * 1.3 + n), () => el(g, x, y, 2 + (n % 3), 2 + (n % 3), "#ffe9b0")); }
}
