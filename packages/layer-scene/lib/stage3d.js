// Stylized 3D kit: a clay-and-glass set in warm light. Every `seek` is a pure function of time.
// Fixed roles: a query is cyan, a key is gold, a value is a marble in its token's own colour.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { clamp, lerp, smooth, spring, drift, rng } from "./motion.js";

export const FONT_STACK = '"Arial Rounded MT Bold","Avenir Next","Sinhala Sangam MN","Noto Sans Sinhala",sans-serif';
export const TOKEN_COLORS = ["#ff6b57", "#ff7eb6", "#a673ff", "#3fa4ff", "#2fcf9a", "#ff9d4a", "#8fce4a", "#6a78ff"];
const INK = "#2a1838", PAPER = "#fff0dc", CREAM = "#f4dfc6", PLUM = "#4b3563", GOLD = "#ffc24a", QUERY = new T.Color("#8ff2ff");
// Normalised screen area for subjects: the 90% safe area, less the caption strip at the bottom.
const SAFE = { side: 0.9, top: 0.9, bottom: -0.68 };
const TINY = 0.0001; // a scale of exactly 0 makes a singular matrix

export const bump = (x, width) => Math.exp(-(x * x) / (width * width));

/** Weighted mean of colours, with the saturation that averaging loses put back. */
export function mixColors(colors, weights) {
  const sum = new T.Color(0, 0, 0);
  weights.forEach((w, i) => sum.add(new T.Color(colors[i]).multiplyScalar(w)));
  return sum.offsetHSL(0, 0.25, 0.02);
}

// ---------- studio ----------
function gradientTexture(size, stops, [x, y, r0, r1]) {
  const cv = document.createElement("canvas"); [cv.width, cv.height] = size;
  const g = cv.getContext("2d"), fill = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  g.fillStyle = fill; g.fillRect(0, 0, ...size);
  const texture = new T.CanvasTexture(cv); texture.colorSpace = T.SRGBColorSpace; return texture;
}

function dustCloud(scene, count = 70) {
  const random = rng(7);
  const mesh = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: "#ffd9b0", transparent: true, opacity: 0.35 }), count);
  const motes = Array.from({ length: count }, () => [random() * 30 - 15, random() * 11, random() * 16 - 10, 0.012 + random() * 0.03, random() * 50]);
  const matrix = new T.Matrix4(); mesh.frustumCulled = false; scene.add(mesh);
  return (t) => {
    motes.forEach(([x, y, z, size, phase], i) => mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x + Math.sin(t * 0.2 + phase) * 0.8, y + Math.sin(t * 0.31 + phase * 2) * 0.6, z)));
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** The lit set: renderer, camera, lights, floor and post effects, sized to the page. Every other part takes it first. */
export function clayStudio({ fontFamily, width = innerWidth, height = innerHeight } = {}) {
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.setSize(width, height); renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  Object.assign(document.body.style, { margin: 0, overflow: "hidden" });
  renderer.domElement.style.display = "block"; document.body.append(renderer.domElement);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, width / height, 0.1, 120);
  scene.background = gradientTexture([1024, 576], [[0, "#8a5580"], [0.45, "#4d3368"], [1, "#21163a"]], [512, 330, 30, 640]);
  const back = Math.max(1, 16 / 9 / (width / height)); // in a narrow frame the camera stands this much further back
  scene.fog = new T.Fog("#4d3368", 20 * back, 46 * back);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, samples: 4 }));
  const lens = new BokehPass(scene, camera, { focus: 10, aperture: 0.002, maxblur: 0.006 });
  for (const pass of [new RenderPass(scene, camera), lens, new UnrealBloomPass(new T.Vector2(width / 2, height / 2), 0.42, 0.55, 1.0), new OutputPass()]) composer.addPass(pass);

  const key = new T.DirectionalLight("#ffd9ae", 2.7); key.position.set(-6, 14, 11); key.target.position.set(0, 3, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 10, bottom: -9, near: 1, far: 40 });
  const rim = new T.DirectionalLight("#6fa8ff", 2.6); rim.position.set(9, 7, -10);
  const sky = new T.HemisphereLight("#c9b8ff", "#5a3550", 0.55);
  scene.add(key, key.target, rim, sky);

  // The floor fades into the backdrop, so there is no horizon line.
  const fade = gradientTexture([512, 512], [[0.1, "#fff"], [0.5, "#000"]], [256, 256, 0, 256]); fade.colorSpace = T.NoColorSpace;
  const floor = new T.Mesh(new T.CircleGeometry(70, 64), new T.MeshStandardMaterial({ color: "#5b4380", roughness: 0.85, transparent: true, fog: false, alphaMap: fade }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);
  const contact = new T.MeshBasicMaterial({ map: gradientTexture([256, 256], [[0, "#120a20d0"], [1, "#120a2000"]], [128, 128, 20, 128]), transparent: true, depthWrite: false });
  const dust = dustCloud(scene);

  return {
    scene, camera, lens, width, height,
    font: fontFamily ? `${fontFamily},${FONT_STACK}` : FONT_STACK,
    /** Soft dark patch under an object that stands on the floor. */
    contactShadow(w, d, z = 0) {
      const m = new T.Mesh(new T.PlaneGeometry(w, d), contact); m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.01 + 0.002 * (z === 0), z); scene.add(m); // two patches at one height would flicker
    },
    /** Draws the frame for `t`. `dim` 0..1 lowers the lights, so glowing parts become the subject. */
    render(t, dim = 0) {
      key.intensity = lerp(2.7, 1.25, dim); sky.intensity = lerp(0.55, 0.3, dim); scene.environmentIntensity = lerp(0.32, 0.2, dim);
      dust(t); composer.render();
    },
  };
}

// ---------- building blocks ----------
export const clay = (color, more = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new T.Color("#fff"), ...more });

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m;
}
export const box = (parent, [w, h, d], radius, material, x, y, z) => mesh(parent, new RoundedBoxGeometry(w, h, d, 5, radius), material, x, y, z);

const EM = 176; // label texture pixels per em
// Arial Rounded is bold already; the Sinhala fallback needs its bold face to match.
const fontOf = (studio, text, px) => `${/[\u0d80-\u0dff]/.test(text) ? "bold " : ""}${px}px ${studio.font}`;

/** Largest font size up to `px` at which `text` fits the width and the room above and below the baseline. */
function fitFont(studio, g, text, px, width, above, below) {
  g.font = fontOf(studio, text, px); const m = g.measureText(text);
  const ink = Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
  const size = px * Math.min(1, width / ink, above / Math.max(1, m.actualBoundingBoxAscent), below / Math.max(1, m.actualBoundingBoxDescent));
  g.font = fontOf(studio, text, size); return (ink * size) / px;
}

/** Crisp text on a plane. `em` is the font size in world units; a text wider than `maxWidth` shrinks to fit.
 * `wipe(p)` reveals it from the left. */
export function label(studio, text, { em, maxWidth = Infinity, color = INK, background, parent = studio.scene }) {
  const cv = document.createElement("canvas"), g = cv.getContext("2d"), pad = background ? 70 : 12;
  const px = /^\p{P}$/u.test(text) ? EM * 2 : EM; // a lone full stop would vanish at normal size
  const room = (maxWidth * EM) / em - 2 * pad, ink = fitFont(studio, g, text, px, room, 170, 74);
  cv.width = Math.ceil(ink + 2 * pad); cv.height = 256;
  if (background) { g.fillStyle = background; g.beginPath(); g.roundRect(4, 4, cv.width - 8, 248, 110); g.fill(); }
  fitFont(studio, g, text, px, room, 170, 74); g.fillStyle = color; g.textAlign = "center"; g.fillText(text, cv.width / 2, 178);
  const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 16;
  const width = (cv.width / EM) * em, steps = 48;
  const m = mesh(parent, new T.PlaneGeometry(width, (256 / EM) * em, steps, 1), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), 0, 0, 0, false);
  m.renderOrder = 5; m.width = width;
  m.wipe = (p) => m.geometry.setDrawRange(0, Math.round(clamp(p) * steps) * 6);
  return m;
}

/** A clay cube with its word on the front. `throughGlass` draws it over the model's plates, which would wash it out. */
export function token(studio, { word, color, size = 1.25, em = size * 0.43, glow = 0, throughGlass = false }) {
  const g = new T.Group(); g.material = clay(color, { emissive: color, emissiveIntensity: glow, transparent: throughGlass });
  box(g, [size, size * 0.96, size], size * 0.17, g.material).renderOrder = throughGlass ? 4 : 0;
  g.text = label(studio, word, { em, maxWidth: size * 0.92, parent: g }); g.text.position.z = size / 2 + 0.006;
  studio.scene.add(g); return g;
}

/** A tube re-meshed for each frame. `shape(curve, grow, radius, bright)`: radius and brightness are functions of
 * u (0..1 along the curve), so it can grow, swell and carry pulses. */
export function tube(studio, { color, segments = 130, sides = 14 }) {
  const n = (segments + 1) * (sides + 1), index = [], geometry = new T.BufferGeometry();
  const [pos, nor, col] = ["position", "normal", "color"].map((name) => { const a = new Float32Array(n * 3); geometry.setAttribute(name, new T.BufferAttribute(a, 3)); return a; });
  for (let a = 0; a < segments; a++) for (let b = 0; b < sides; b++) { const i = a * (sides + 1) + b, j = i + sides + 1; index.push(i, j, i + 1, j, j + 1, i + 1); }
  geometry.setIndex(index);
  const material = new T.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 1, roughness: 0.3, clearcoat: 0.6, vertexColors: true });
  // Vertex colour drives the glow only, not the base colour.
  material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor;").replace("#include <color_fragment>", ""); };
  const m = mesh(studio.scene, geometry, material); m.receiveShadow = false; m.frustumCulled = false;
  const p = new T.Vector3(), dir = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
  m.shape = (curve, grow, radius, bright) => {
    m.visible = grow > 0.004; if (!m.visible) return;
    for (let a = 0, k = 0; a <= segments; a++) {
      const u = (a / segments) * grow; curve.getPoint(u, p); curve.getTangent(u, dir); side.crossVectors(dir, Z).normalize(); up.crossVectors(side, dir);
      const r = radius(u) * Math.sqrt(clamp((grow - u) / 0.03)), glow = bright(u); // the root rounds off the growing tip
      for (let b = 0; b <= sides; b++, k += 3) {
        const c = Math.cos((b / sides) * Math.PI * 2), s = Math.sin((b / sides) * Math.PI * 2);
        for (let h = 0; h < 3; h++) { const v = side.getComponent(h) * c + up.getComponent(h) * s; nor[k + h] = v; pos[k + h] = p.getComponent(h) + v * r; col[k + h] = glow; }
      }
    }
    for (const name of ["position", "normal", "color"]) geometry.attributes[name].needsUpdate = true;
  };
  return m;
}

// ---------- attention ----------
/** Tubes from one asker to every key: ask up, swell to the weight, send values down, drain into the result.
 * `times` = { ask, askFor, swell, flow, drain, drainFor } in seconds. `percents` shows the numbers; `note` is a tag such
 * as "example weights", placed at `noteAt`. `reach(i, t)` and `give(i, t)` say how hard key i is asked and value i flows. */
export function attentionFan(studio, { from, to, colors, weights, times, stagger = 0.02, percents = false, note, noteAt }) {
  const { ask, askFor, swell, flow, drain, drainFor } = times;
  const tints = colors.map((c) => new T.Color(c)), tubes = weights.map((_, i) => tube(studio, { color: tints[i] }));
  const overlay = (text, em, background) => {
    const m = label(studio, text, { em, color: "#fff4e4", background }); m.renderOrder = 9; m.material.depthTest = false; return m;
  };
  const pills = percents ? weights.map((w) => overlay(`${Math.round(w * 100)}%`, 0.33, INK)) : [];
  const tag = note ? overlay(note, 0.38, "#6b4a86") : undefined; tag?.position.copy(noteAt);
  const curves = to.map((end) => new T.CubicBezierCurve3(from, new T.Vector3(lerp(from.x, end.x, 0.12), from.y + 0.75, from.z), new T.Vector3(end.x, end.y - 1.05, lerp(from.z, end.z, 0.7)), end));
  const show = (m, p) => { m.visible = p > 0.01; m.scale.setScalar(Math.max(TINY, p)); m.quaternion.copy(studio.camera.quaternion); };
  return {
    reach: (i, t) => (weights[i] ?? 0) * smooth(t, ask + askFor * 0.8, 0.3) * (1 - smooth(t, drain, 0.4)),
    give: (i, t) => (weights[i] ?? 0) * smooth(t, flow, 0.2) * (1 - smooth(t, drain - 0.1, 0.3)),
    seek(t) {
      if (tag) show(tag, spring(t, swell + 0.1, { dur: 0.55, bounce: 0.3 }) * (1 - smooth(t, drain - 0.1, 0.35)));
      const asking = 1 - smooth(t, swell, 0.3);
      weights.forEach((w, i) => {
        const late = i * stagger, m = tubes[i];
        const grow = smooth(t, ask + late, askFor) * (1 - smooth(t, drain + late, drainFor));
        const base = 0.03 + spring(t, swell + late, { dur: 0.7, bounce: 0.35 }) * 0.62 * w;
        m.material.emissive.lerpColors(tints[i], QUERY, asking); m.material.color.copy(m.material.emissive);
        const beads = [];
        for (let k = 0; flow + k * 0.42 < drain - 0.2; k++) { const p = 1 - (t - flow - k * 0.42 - i * 0.05) / 0.8; if (p > -0.2 && p < 1.2) beads.push(p); }
        const pulse = (u) => beads.reduce((sum, p) => sum + bump(u - p, 0.075), 0);
        m.shape(curves[i], grow, (u) => base * (1 + 0.38 * pulse(u)) * lerp(0.6, 1, smooth(u, 0, 0.25)), (u) => 0.6 + 1.3 * pulse(u) + 2.2 * asking * bump(u - grow, 0.12));
        if (percents) {
          curves[i].getPoint(0.9, pills[i].position); pills[i].position.z += 0.35;
          show(pills[i], spring(t, swell + 0.25 + late, { dur: 0.55, bounce: 0.3 }) * (1 - smooth(t, drain - 0.35 + late, 0.35)));
        }
      });
    },
  };
}

/** Marbled ball: the colours fill it in proportion to the weights, then `seek(t, stirred)` stirs them into their mean. */
export function blendOrb(studio, { colors, weights }) {
  const n = weights.length, uniforms = { uC: { value: colors.slice(0, n).map((c) => new T.Color(c)) }, uW: { value: weights }, uMean: { value: mixColors(colors, weights) }, uMix: { value: 0 }, uT: { value: 0 } };
  const material = new T.MeshPhysicalMaterial({ roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  material.customProgramCacheKey = () => `blendOrb${n}`; // the colour count is compiled into the shader
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vP;uniform vec3 uC[${n}];uniform float uW[${n}];uniform vec3 uMean;uniform float uMix,uT;`)
      .replace("#include <color_fragment>", `float v=asin(sin(vP.y*3.2+1.3*sin(vP.x*2.6+uT)+1.1*sin(vP.z*2.9-uT*.8+vP.y*2.)))/3.14159+.5;
        vec3 cc=uC[0];float acc=0.;for(int i=0;i<${n};i++){if(uW[i]>0.){cc=mix(cc,uC[i],smoothstep(acc-.02,acc+.02,v));acc+=uW[i];}}
        diffuseColor.rgb=mix(cc,uMean,uMix);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*.45;");
  };
  const m = mesh(studio.scene, new T.SphereGeometry(1, 64, 48), material); m.receiveShadow = false;
  m.seek = (t, stirred) => { m.rotation.set(0.3, t * 0.9, 0.2); uniforms.uT.value = t * 1.6; uniforms.uMix.value = stirred; };
  return m;
}

// ---------- set pieces ----------
const post = (studio, r, length, x, y, z) => mesh(studio.scene, new T.CapsuleGeometry(r, length, 8, 20), clay(CREAM), x, y, z);

/** The model: glass plates at heights `layers`, with one port per column `x`, on clay posts, and a sign on the left.
 * `seek(t, power, heights)`: heights[i] is the height of the token in column i, or null when none is inside. */
export function layerStack(studio, { x, colors, layers, title, port = 0.64 }) {
  const { scene, camera } = studio, half = x.at(-1) + 1.4, depth = 1.35, q = 0.5, shape = new T.Shape(), rims = [], ports = [];
  shape.moveTo(-half + q, -depth); shape.lineTo(half - q, -depth); shape.quadraticCurveTo(half, -depth, half, -depth + q); shape.lineTo(half, depth - q); shape.quadraticCurveTo(half, depth, half - q, depth);
  shape.lineTo(-half + q, depth); shape.quadraticCurveTo(-half, depth, -half, depth - q); shape.lineTo(-half, -depth + q); shape.quadraticCurveTo(-half, -depth, -half + q, -depth);
  const outline = new T.CatmullRomCurve3(shape.getPoints(16).slice(0, -1).map((p) => new T.Vector3(p.x, 0, p.y)), true, "catmullrom", 0.05);
  for (const cx of x) { const hole = new T.Path(); hole.absarc(cx, 0, port, 0, Math.PI * 2, true); shape.holes.push(hole); }
  const plate = new T.ExtrudeGeometry(shape, { depth: 0.17, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 32 }).rotateX(Math.PI / 2);
  const edge = new T.TubeGeometry(outline, 260, 0.05, 10, true), ring = new T.TorusGeometry(port, 0.04, 12, 48).rotateX(Math.PI / 2);
  layers.forEach((y, k) => {
    const glass = new T.MeshPhysicalMaterial({ color: "#a9d4ff", transparent: true, opacity: 0.24, roughness: 0.12, clearcoat: 1, depthWrite: false });
    mesh(scene, plate, glass, 0, y + 0.05, 0, false).renderOrder = 2 + k * 0.1;
    rims.push(mesh(scene, edge, new T.MeshStandardMaterial({ color: "#bfe0ff", emissive: "#8fd0ff", roughness: 0.3 }), 0, y, 0, false));
    ports.push(x.map((cx, i) => mesh(scene, ring, new T.MeshStandardMaterial({ color: "#d8ebff", emissive: colors[i], roughness: 0.35 }), cx, y + 0.05, 0, false)));
  });
  for (const side of [-1, 1]) for (const z of [-0.95, 0.95]) post(studio, 0.2, layers.at(-1) + 0.1, side * (half + 0.1), 2.0, z);

  const sign = new T.Group(), text = label(studio, title, { em: 0.62, maxWidth: 2.4, color: PAPER, parent: sign }), w = text.width + 0.4;
  box(sign, [w, 0.84, 0.24], 0.1, clay(PLUM), -w / 2, 0, 0); text.position.set(-w / 2, 0, 0.13);
  sign.position.set(-half - 0.15, (layers[0] + layers.at(-1)) / 2, 0.95); scene.add(sign);
  const corner = new T.Vector3();
  // A close-up would cut the sign in half, so it folds back to its post before it leaves the safe area.
  const signRoom = () => {
    let over = 0;
    for (const cx of [-w, 0]) for (const cy of [-0.42, 0.42]) {
      corner.copy(sign.position); corner.x += cx; corner.y += cy; corner.project(camera);
      over = Math.max(over, Math.abs(corner.x) - SAFE.side, corner.y - SAFE.top, SAFE.bottom - corner.y);
    }
    return 1 - smooth(over, 0.01, 0.1);
  };
  return {
    left: -half - 0.15 - w, right: half + 0.3,
    seek(t, power, heights) {
      layers.forEach((y, k) => {
        let glow = 0;
        ports[k].forEach((m, i) => { const near = heights[i] == null ? 0 : bump(heights[i] - y, 0.42); glow += near; m.material.emissiveIntensity = 0.12 * power + 0.8 * near; m.scale.setScalar(1 + 0.06 * near); });
        // Capped: a full row of tokens would otherwise bloom enough to wash out their words.
        rims[k].material.emissiveIntensity = 0.22 * power + 0.3 * Math.min(1, glow) + 0.05 * Math.sin(t * 1.3 + k);
      });
      const room = signRoom(); sign.visible = room > 0.01; sign.scale.setScalar(Math.max(TINY, room));
    },
  };
}

/** A sign with a title and a number that rolls; call the returned function with the count, fractions included. */
export function rollingCounter(studio, { title, x = 0, y = 0, z = 0 }) {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 192;
  const g = cv.getContext("2d"), map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 16;
  box(studio.scene, [3.9, 0.78, 0.34], 0.16, clay(PLUM), x, y, z);
  mesh(studio.scene, new T.PlaneGeometry(3.7, (3.7 * 192) / 1024), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), x, y, z + 0.18, false).renderOrder = 5;
  return (n) => {
    g.clearRect(0, 0, 1024, 192); g.textAlign = "left"; g.fillStyle = PAPER; fitFont(studio, g, title, 136, 690, 128, 54); g.fillText(title, 50, 138);
    g.save(); g.beginPath(); g.roundRect(780, 14, 190, 164, 50); g.fillStyle = GOLD; g.fill(); g.clip();
    g.fillStyle = INK; g.textAlign = "center"; g.font = fontOf(studio, "0", 136);
    for (let d = Math.floor(n); d <= Math.ceil(n); d++) g.fillText(String(d), 875, 144 + (d - n) * 170);
    g.restore(); map.needsUpdate = true;
  };
}

/** The cache: one pigeonhole per column `x`, each for a gold key and a value marble, with a rolling count on top.
 * `seek(t, { stored, from, reach, give })`: stored[i] is when pair i leaves height `from` for its hole;
 * reach(i) and give(i) (0..1) light the key and the marble. */
export function cacheRack(studio, { x, words, colors, title, y = 6.15 }) {
  const { scene } = studio, w = x.at(-1) - x[0] + 1.5, cream = clay(CREAM), hole = y + 0.81;
  box(scene, [w + 0.6, 1.95, 0.25], 0.12, clay(PLUM), 0, y + 0.6, -0.62);
  box(scene, [w + 0.8, 0.2, 1.25], 0.1, cream, 0, y + 1.49, -0.1); box(scene, [w + 0.8, 0.72, 1.2], 0.14, cream, 0, y, -0.05);
  for (let i = 0; i <= x.length; i++) box(scene, [0.17, 1.4, 1.15], 0.08, cream, x[0] - 0.75 + i * 1.5, y + 0.83, -0.1);
  for (const side of [-1, 1]) { const px = side * (w / 2 - 0.85); post(studio, 0.15, 7, px, 3, -1.75); box(scene, [0.3, 0.3, 1.5], 0.12, cream, px, y + 0.18, -1.1); }
  const count = rollingCounter(studio, { title, y: y + 1.92, z: 0.1 });
  const parts = [[new T.TorusGeometry(0.15, 0.055, 14, 32), 0, 0.22], [new T.CapsuleGeometry(0.045, 0.42, 6, 14), 0, -0.14]];
  for (const ty of [-0.2, -0.34]) parts.push([new RoundedBoxGeometry(0.17, 0.075, 0.08, 3, 0.03), 0.1, ty]);
  const holes = x.map((cx, i) => {
    const key = new T.Group(), gold = new T.MeshPhysicalMaterial({ color: GOLD, metalness: 0.35, roughness: 0.3, emissive: "#ffb020" });
    for (const [geometry, px, py] of parts) mesh(key, geometry, gold, px, py).receiveShadow = false;
    scene.add(key);
    const marble = mesh(scene, new T.SphereGeometry(0.29, 40, 30), new T.MeshPhysicalMaterial({ color: colors[i], emissive: colors[i], roughness: 0.25, clearcoat: 1 })); marble.receiveShadow = false;
    const plate = box(scene, [1.32, 0.64, 0.08], 0.035, clay(colors[i]), cx, y, 0.57);
    const text = label(studio, words[i], { em: 0.52, maxWidth: 1.28 }); text.position.set(cx, y, 0.62);
    return { key, gold, marble, plate, text };
  });
  const arc = (p) => 0.88 * Math.sin(clamp(p) * Math.PI);
  return {
    top: y + 2.33, lip: y - 0.36, hole,
    seek(t, { stored, from, reach, give }) {
      let total = 0;
      holes.forEach((o, i) => {
        const at = stored[i], a = spring(t, at, { dur: 0.95, bounce: 0.22 }), b = spring(t, at + 0.07, { dur: 0.95, bounce: 0.22 }), pl = spring(t, at + 0.4, { dur: 0.5, bounce: 0.2 });
        const asked = reach(i), giving = give(i); total += smooth(t, at + 0.35, 0.4);
        o.key.visible = a > 0; o.marble.visible = b > 0;
        o.key.position.set(x[i] - 0.34 * a, lerp(from, hole + 0.02, a), 0.1 * a + arc(a)); o.key.scale.setScalar(clamp(a * 1.6, TINY));
        o.key.rotation.set(0, (1 - a) * 4 + drift(t, i, 0.12), 0.45 * asked * Math.sin(t * 5 + i) + drift(t, i + 2, 0.05));
        o.gold.emissiveIntensity = 0.05 + 4.2 * asked;
        o.marble.position.set(x[i] + 0.24 * b, lerp(from, hole - 0.17, b) + 0.02 * Math.sin(t * 1.4 + i), 0.1 * b + arc(b));
        o.marble.scale.setScalar(clamp(b * 1.6, TINY) * (1 + 0.5 * giving * (0.6 + 0.4 * Math.sin(t * 9 + i)))); o.marble.material.emissiveIntensity = 0.12 + 1.6 * giving;
        o.plate.visible = pl > 0.001; o.plate.scale.set(Math.max(TINY, pl), clamp(pl, TINY), 1); o.text.wipe(smooth(t, at + 0.45, 0.35));
      });
      count(total);
    },
  };
}

// ---------- camera and captions ----------
/** Position and target that fit boxes ([min, max] corners) into the safe area above the captions, seen from direction `from`. */
function fitShot(camera, boxes, from) {
  const corners = boxes.flatMap(([a, b]) => Array.from({ length: 8 }, (_, c) => new T.Vector3((c & 1 ? b : a)[0], (c & 2 ? b : a)[1], (c & 4 ? b : a)[2])));
  const cam = camera.clone(), dir = new T.Vector3(...from).normalize(), at = corners[0].clone().add(corners[7]).multiplyScalar(0.5), p = new T.Vector3();
  let distance = 15; const tan = Math.tan((cam.fov * Math.PI) / 360);
  for (let step = 0; step < 40; step++) {
    cam.position.copy(at).addScaledVector(dir, distance); cam.lookAt(at); cam.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const corner of corners) {
      p.copy(corner).project(cam);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    at.addScaledVector(p.setFromMatrixColumn(cam.matrixWorld, 0), ((x0 + x1) / 2) * distance * tan * cam.aspect);
    at.addScaledVector(p.setFromMatrixColumn(cam.matrixWorld, 1), ((y0 + y1 - SAFE.top - SAFE.bottom) / 2) * distance * tan);
    distance *= Math.max((x1 - x0) / (2 * SAFE.side), (y1 - y0) / (SAFE.top - SAFE.bottom));
  }
  return [...cam.position.toArray(), ...at.toArray()];
}

/** One continuous move through `shots`: { t, show: [[min, max], ...], from: [x, y, z], aperture? }. `show` lists the
 * boxes that must be in frame, the first one being in focus. The returned function moves the camera to time t and returns its yaw. */
export function cameraPath(studio, shots) {
  const { camera, lens } = studio, keys = shots.map((s) => fitShot(camera, s.show, s.from).concat(s.aperture ?? 0.0004)), at = new T.Vector3(), last = shots.length - 1;
  const slope = (j, c) => { const a = Math.max(0, j - 1), b = Math.min(last, j + 1); return (keys[b][c] - keys[a][c]) / (shots[b].t - shots[a].t); };
  return (t) => {
    let i = 0; while (i < last - 1 && t > shots[i + 1].t) i++;
    const h = shots[i + 1].t - shots[i].t, p = clamp((t - shots[i].t) / h), p2 = p * p, p3 = p2 * p;
    const v = (c) => (2 * p3 - 3 * p2 + 1) * keys[i][c] + (p3 - 2 * p2 + p) * h * slope(i, c) + (3 * p2 - 2 * p3) * keys[i + 1][c] + (p3 - p2) * h * slope(i + 1, c);
    camera.position.set(v(0) + drift(t, 1, 0.05), v(1) + drift(t, 2, 0.04), v(2)); camera.lookAt(at.set(v(3), v(4), v(5))); camera.updateMatrixWorld();
    lens.uniforms.focus.value = camera.position.distanceTo(at) - 0.6; lens.uniforms.aperture.value = Math.max(0, v(6));
    return Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
  };
}

/** Captions that roll through one window at the bottom: [{ from, to, text }] in seconds. Returns seek(t). */
export function rollingCaption(studio, captions) {
  const u = studio.height / 1080, strip = document.createElement("div");
  strip.style.cssText = `position:absolute;left:0;right:0;bottom:${54 * u}px;height:${92 * u}px;overflow:hidden;color:#fff4e4;text-align:center`;
  const scrim = document.createElement("div");
  scrim.style.cssText = `position:absolute;left:0;right:0;bottom:0;height:${170 * u}px;background:linear-gradient(transparent,#1b1230d0)`;
  document.body.append(scrim, strip);
  const g = document.createElement("canvas").getContext("2d");
  const rows = captions.map(({ text }) => {
    fitFont(studio, g, text, 60 * u, studio.width * 0.9 - 88 * u, Infinity, Infinity);
    const row = document.createElement("div"), pill = document.createElement("span");
    row.style.cssText = "position:absolute;inset:0;white-space:nowrap"; pill.textContent = text;
    pill.style.cssText = `display:inline-block;padding:0 ${44 * u}px;border-radius:${46 * u}px;background:#241638e0`;
    pill.style.font = g.font; pill.style.lineHeight = `${92 * u}px`; // after `font`, which resets it
    row.append(pill); strip.append(row); return row;
  });
  return (t) => captions.forEach(({ from, to }, i) => { rows[i].style.transform = `translateY(${(1 - smooth(t, from, 0.6)) * 101 - smooth(t, to, 0.5) * 101}%)`; });
}
