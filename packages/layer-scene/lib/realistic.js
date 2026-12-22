// The realistic kit: procedural materials, a sampled lens and small physical props.
// Everything is a pure function of time, like `motion.js`.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { clamp, drift, lerp, rng, smooth } from "./motion.js";

const PI = Math.PI;
// Seeded once per page, and scenes build in one fixed order, so every page gets the same set.
const rnd = rng(14);

/* ---------- procedural PBR textures ---------- */
const lattice = Float32Array.from({ length: 65536 }, () => rnd());

/** Tileable value noise, 0..1. `px` and `py` are whole-number periods. */
export function tileNoise(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  const at = (a, b) => lattice[((((a % px) + px) % px) * 157 + (((b % py) + py) % py) * 311 + px * 17) & 65535];
  return lerp(lerp(at(xi, yi), at(xi + 1, yi), fx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), fx), fy);
}

/** Octaves of `tileNoise` over the unit square, 0..1. */
export function fbm(u, v, px, py, octaves = 4) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u * px, v * py, px, py);
    total += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / total;
}

function paintTexture(size, srgb, pixel) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), image = ctx.createImageData(size, size);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const [r, g, b] = pixel(i, x, y);
      image.data.set([r, g, b, 255], i * 4);
    }
  ctx.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 16;
  if (srgb) texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/** Colour, roughness and normal maps from one function.
 * `fn(u, v)` returns `[height, mix between the two colours, roughness]`, each 0..1. */
export function pbr(size, dark, light, bump, fn) {
  const a = new T.Color(dark).convertLinearToSRGB(), b = new T.Color(light).convertLinearToSRGB();
  const height = new Float32Array(size * size), mix = height.slice(), rough = height.slice();
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) [height[i], mix[i], rough[i]] = fn(x / size, y / size);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  return {
    map: paintTexture(size, true, (i) => {
      const k = clamp(mix[i]);
      return [255 * lerp(a.r, b.r, k), 255 * lerp(a.g, b.g, k), 255 * lerp(a.b, b.b, k)];
    }),
    roughnessMap: paintTexture(size, false, (i) => [0, 255 * clamp(rough[i]), 255]),
    normalMap: paintTexture(size, false, (_, x, y) => {
      const dx = (h(x + 1, y) - h(x - 1, y)) * bump, dy = (h(x, y + 1) - h(x, y - 1)) * bump;
      const l = Math.hypot(dx, dy, 1);
      return [127.5 - (127.5 * dx) / l, 127.5 + (127.5 * dy) / l, 127.5 + 127.5 / l];
    }),
  };
}

const woodGrain = (u, v) => {
  const ring = 0.5 + 0.5 * Math.sin((v * 9 + fbm(u, v, 2, 5, 3) * 3.2) * 2 * PI);
  const figure = fbm(u, v, 3, 60, 3), pore = Math.pow(tileNoise(u * 24, v * 400, 24, 400), 5), wear = fbm(u, v, 4, 4);
  return [
    0.5 * figure - 0.7 * pore,
    0.15 + 0.4 * ring * figure + 0.45 * figure - 0.5 * pore + 0.25 * (wear - 0.5),
    0.34 + 0.3 * pore + 0.3 * (wear - 0.4),
  ];
};

/** A physical material from `pbr` maps, or from part of them. */
export const surface = (maps, options = {}) => new T.MeshPhysicalMaterial({ ...maps, roughness: 1, ...options });

/** The kit's materials: walnut, mahogany, dark (drawer insides), brass, leather, paper, glass. */
export function materials() {
  const walnut = pbr(1024, "#1a100a", "#5d3c22", 2.6, woodGrain);
  const mahogany = pbr(1024, "#25130a", "#7a4c2a", 2.6, woodGrain);
  const brass = pbr(512, "#8a5f24", "#d9ab55", 1.2, (u, v) => {
    const brushed = tileNoise(u * 6, v * 256, 6, 256), patina = fbm(u, v, 5, 5, 5);
    return [0.4 * brushed, 0.75 + 0.5 * (patina - 0.5) + 0.12 * brushed, 0.2 + 0.3 * patina * patina + 0.1 * brushed];
  });
  const leather = pbr(1024, "#07130e", "#143528", 5, (u, v) => {
    const cell = fbm(u, v, 70, 70, 2), wear = fbm(u, v, 5, 5), crease = 1 - Math.abs(cell * 2 - 1);
    return [1 - Math.pow(crease, 3), 0.3 + 0.5 * wear + 0.25 * (cell - 0.5), 0.5 + 0.25 * wear];
  });
  return {
    walnut: surface(walnut, { clearcoat: 0.35, clearcoatRoughness: 0.28 }),
    mahogany: surface(mahogany, { clearcoat: 0.45, clearcoatRoughness: 0.25 }),
    dark: surface(walnut, { color: "#777" }),
    brass: surface(brass, { metalness: 1 }),
    leather: surface(leather, { sheen: 0.3, sheenRoughness: 0.5 }),
    paper: surface({ normalMap: paperMaps().normalMap }, { color: "#dccba4", roughness: 0.85 }),
    // Thin clear glass adds reflections only. Refraction would need a transmission pass for every lens sample.
    glass: new T.MeshPhysicalMaterial({
      color: "#000", roughness: 0.03, ior: 1.6, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    }),
  };
}

let paper;
const paperMaps = () =>
  (paper ??= pbr(512, "#cdb98f", "#f1e6cb", 1.3, (u, v) => {
    const fibre = tileNoise(u * 18, v * 200, 18, 200), grain = fbm(u, v, 80, 80, 2);
    return [0.5 * grain + 0.3 * fibre, 0.45 + 0.6 * fbm(u, v, 3, 3) + 0.15 * (grain - 0.5), 0.82];
  }));

/** A lamp or jewel that glows with `color`; animate `emissiveIntensity`. */
export const glow = (color, intensity = 1) =>
  new T.MeshStandardMaterial({ color: "#1a0d05", emissive: color, emissiveIntensity: intensity, roughness: 0.25 });

/* ---------- geometry ---------- */
/** Box-projected UVs in world units, so grain keeps one scale on every part. `along`: the axis the grain follows. */
export function worldUV(geometry, scale = 0.22, along = "x") {
  const { position: p, normal: n, uv } = geometry.attributes, ox = rnd(), oy = rnd();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let q = ny > nx && ny > nz ? [x, z] : nx > nz ? [z, y] : [x, y];
    if (along === "y") q = [q[1], q[0]];
    uv.setXY(i, q[0] * scale + ox, q[1] * scale + oy);
  }
  return geometry;
}

/** Adds a mesh that casts and receives shadows, unless its material is transparent. */
export function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geometry, material);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = !material.transparent;
  parent.add(o);
  return o;
}

/** A box with rounded edges and world-scale grain. */
export const box = (w, h, d, material, parent, x, y, z, radius = 0.03, along) =>
  mesh(worldUV(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), 0.22, along), material, parent, x, y, z);

export const cylinder = (radius, h, material, parent, x, y, z) =>
  mesh(new T.CylinderGeometry(radius, radius, h, 40), material, parent, x, y, z);

/** A turned part from `[radius, height]` pairs. */
export const lathe = (profile, material, parent, x, y, z) =>
  mesh(new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), 48), material, parent, x, y, z);

/* ---------- printed labels ---------- */
export const SINHALA_FONTS = '"Sinhala Sangam MN", "Noto Sans Sinhala", sans-serif';

/** Prints `text` on a canvas of aspect `w / h`, shrunk until it fits both ways.
 * `background`: a colour, or "paper"; omit it for a transparent label. `size`: font size as a share of the height. */
export function labelTexture(text, w, h, { background, ink = "#17110c", font = SINHALA_FONTS, size = 0.62, y = 0.54 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = Math.round((768 * h) / w);
  const { width: cw, height: ch } = canvas, ctx = canvas.getContext("2d");
  if (background === "paper") {
    ctx.drawImage(paperMaps().map.image, 0, 0, cw, cw);
    ctx.fillStyle = "#7d2f2055";
    ctx.fillRect(0, ch * 0.86, cw, 3);
  } else if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, cw, ch);
  }
  // A full stop at text size is a speck in the corner of a card: print it large and centred.
  const dot = /^[.,:;]+$/.test(text);
  let px = ch * (dot ? 1.5 : size);
  const measure = () => {
    ctx.font = `600 ${px}px ${font}`;
    return ctx.measureText(text);
  };
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let m = measure();
  const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  px *= Math.min(1, (cw * 0.88) / Math.max(m.width, wide, 1), (ch * 0.84) / Math.max(tall, 1));
  m = measure();
  const up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
  // Sinhala vowel signs reach far above and below the Latin line: keep the ink inside the label.
  const line = dot ? ch / 2 + (up - down) / 2 : clamp(ch * y, ch * 0.06 + up, ch * 0.94 - down);
  ctx.fillText(text, cw / 2, line);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** A slab with a printed face towards +z. Options are those of `labelTexture`, plus `depth`, `radius`, `margin`,
 * `body` (the slab's material) and `face` (extra material settings for the print). */
export function labelCard(text, w, h, { depth = 0.03, radius = 0.012, margin = 0.015, body, face = {}, ...print }) {
  const group = new T.Group();
  mesh(new RoundedBoxGeometry(w, h, depth, 3, radius), body, group);
  const onPaper = print.background === "paper" ? { normalMap: paperMaps().normalMap, normalScale: new T.Vector2(0.6, 0.6) } : {};
  const material = new T.MeshPhysicalMaterial({ map: labelTexture(text, w, h, print), roughness: 0.85, ...onPaper, ...face });
  const plane = new T.PlaneGeometry(w - 2 * margin, h - 2 * margin);
  mesh(plane, material, group, 0, 0, depth / 2 + 0.0015).castShadow = false;
  return group;
}

/* ---------- light ---------- */
/** A warm room: soft-box reflections, a key spot, moonlight from every side and a cool rim.
 * Give the result to `accumulate` as `lights`: it moves key and sky per sample, which makes their shadows soft. */
export function roomLight(renderer, scene, { spread = 1 } = {}) {
  const room = new T.Scene();
  const panel = (color, k, w, h, x, y, z) => {
    const material = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide });
    const m = new T.Mesh(new T.PlaneGeometry(w, h), material);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  room.add(new T.Mesh(new T.BoxGeometry(40, 24, 40), new T.MeshBasicMaterial({ color: "#0d0704", side: T.BackSide })));
  panel("#ffc58a", 9, 7, 3, -7, 9, 5);
  panel("#ffb070", 5, 12, 0.8, 3, 10, -4);
  panel("#88aaff", 3.2, 4, 9, 16, 4, -5);
  panel("#ff9a50", 2, 2, 6, -16, 3, -3);
  panel("#ffd8b0", 1.4, 10, 2, 2, 5, 15);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(room, 0.02).texture;

  const key = new T.SpotLight("#ffcf98", 900 * spread * spread, 40 * spread, 0.75, 0.9, 2);
  const keyPosition = new T.Vector3(-6.5, 12.5, 6.5).multiplyScalar(spread);
  key.target.position.set(0.3, 0, -0.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { near: 4, far: 30 * spread });
  Object.assign(key.shadow, { bias: -0.0004, normalBias: 0.02, radius: 2 });

  const sky = new T.DirectionalLight("#9fb2d8", 0.8), r = 14 * spread;
  sky.castShadow = true;
  sky.shadow.mapSize.set(1024, 1024);
  Object.assign(sky.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
  Object.assign(sky.shadow, { bias: -0.001, normalBias: 0.05, radius: 3 });

  const rim = new T.DirectionalLight("#a9bce8", 0.35);
  rim.position.set(9, 7, -10);
  scene.add(key, key.target, sky, sky.target, rim);
  const full = { key: key.intensity, sky: sky.intensity };
  return {
    key, keyPosition, sky,
    /** 0 = full light, 1 = the room falls back and lit props carry the frame. */
    dim(k) {
      key.intensity = full.key * (1 - 0.5 * k);
      sky.intensity = full.sky * (1 - 0.4 * k);
      scene.environmentIntensity = 0.5 * (1 - 0.45 * k);
    },
  };
}

/* ---------- lens ---------- */
const quad = (uniforms, fragment, options = {}) =>
  new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `varying vec2 u;${fragment}`,
      depthTest: false,
      depthWrite: false,
      ...options,
    }),
  );

function halton(i, base) {
  let f = 1, r = 0;
  for (; i; i = Math.floor(i / base)) r += (f /= base) * (i % base);
  return r;
}

/** Averages `samples` renders, each from another point on the lens, pixel, shutter, key light and sky. That gives
 * depth of field, antialiasing, motion blur, soft shadows and ambient occlusion in one pass.
 * `shutter` is in seconds: 1/120 is 180 degrees at 60 fps. It replaces the layer's own `blur`, so leave that at 1.
 * Returns `render(t, pose)`: `pose(t)` places everything and returns `{ fov, aperture, focus }` (lens radius and
 * focus distance in world units). The result is a linear HDR texture for `filmGrade`. */
export function accumulate(renderer, scene, camera, { width, height, lights, samples = 24, shutter = 1 / 120 }) {
  if (!Number.isInteger(samples) || samples < 1) throw new Error(`samples must be a whole number of at least 1, not ${samples}`);
  const target = (type, options) => new T.WebGLRenderTarget(width, height, { type, depthBuffer: false, ...options });
  const depthTexture = new T.DepthTexture(width, height, T.FloatType);
  const one = target(T.HalfFloatType, { depthBuffer: true, depthTexture });
  const sum = target(T.FloatType), out = target(T.HalfFloatType);
  const { near, far } = camera;
  const add = quad(
    { a: { value: one.texture } },
    // The clamp stops a highlight that only one sample sees from becoming a speck.
    `uniform sampler2D a;void main(){gl_FragColor=vec4(min(texture2D(a,u).rgb,vec3(40.))/${samples.toFixed(1)},1.);}`,
    { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor },
  );
  // Fills the gaps between lens samples: a small gather, sized from the circle of confusion.
  const fill = quad(
    { a: { value: sum.texture }, d: { value: depthTexture }, lens: { value: new T.Vector3() } },
    `uniform sampler2D a,d;uniform vec3 lens;
float coc(vec2 p){float z=${(near * far).toFixed(4)}/(${far.toFixed(4)}-texture2D(d,p).r*${(far - near).toFixed(4)});return abs(z-lens.x)/z*lens.y;}
void main(){float r=min(coc(u)*lens.z,16.);vec3 c=texture2D(a,u).rgb;float w=1.;
for(int i=1;i<20;i++){float q=sqrt(float(i)/20.)*r,g=float(i)*2.39996;vec2 p=u+vec2(cos(g),sin(g))*q/vec2(${width}.,${height}.);
float k=smoothstep(q*.5-.5,q*.5+.5,coc(p)*lens.z);c+=texture2D(a,p).rgb*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`,
  );
  return function render(t, pose) {
    let lens;
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    // Last comes sample 0, at the lens centre: the gather reads its depth and labels project through its camera.
    for (let n = samples - 1; n >= 0; n--) {
      lens = pose(t + ((n * 0.618034) % 1) * shutter);
      const angle = n * 2.39996, r = Math.sqrt(n / samples) * lens.aperture;
      const ox = Math.cos(angle) * r, oy = Math.sin(angle) * r;
      const [h2, h3, h5, h7] = [2, 3, 5, 7].map((base) => halton(n + 1, base));
      const ny = near * Math.tan((lens.fov * PI) / 360), nx = (ny * width) / height;
      const sx = (-ox * near) / lens.focus + ((h2 - 0.5) * 2 * nx) / width;
      const sy = (-oy * near) / lens.focus + ((h3 - 0.5) * 2 * ny) / height;
      camera.projectionMatrix.makePerspective(-nx + sx, nx + sx, ny + sy, -ny + sy, near, far);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.translateX(ox);
      camera.translateY(oy);
      camera.updateMatrixWorld();
      const { key, keyPosition: k, sky } = lights;
      key.position.set(k.x + (h2 - 0.5) * 2.6, k.y, k.z + (h3 - 0.5) * 2.6);
      const up = Math.sqrt(1 - h5 * 0.92), side = Math.sqrt(1 - up * up);
      sky.position.set(side * Math.cos(h7 * 2 * PI), up, side * Math.sin(h7 * 2 * PI)).multiplyScalar(25);
      renderer.setRenderTarget(one);
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.setRenderTarget(sum);
      add.render(renderer);
      renderer.autoClear = true;
    }
    const pixels = height / (2 * Math.tan((lens.fov * PI) / 360) * lens.focus);
    fill.material.uniforms.lens.value.set(lens.focus, lens.aperture * pixels, 1.5 / Math.sqrt(samples));
    renderer.setRenderTarget(out);
    fill.render(renderer);
    return out;
  };
}

/** Bloom, slight colour fringe, vignette, a dark foot for captions, ACES tone mapping and grain, drawn to the canvas.
 * Returns `grade(target, t)`; `target` is what `accumulate` returns. */
export function filmGrade(renderer, { width, height, bloom = 0.32, grain = 0.035, foot = 0.62 }) {
  const glare = new UnrealBloomPass(new T.Vector2(width, height), bloom, 0.55, 1.1);
  const film = quad(
    { a: { value: null }, t: { value: 0 } },
    `uniform sampler2D a;uniform float t;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+fract(t*7.13));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 c=u-.5;float r2=dot(c,c);vec2 s=c*r2*.0035;vec3 x=vec3(texture2D(a,u+s).r,texture2D(a,u).g,texture2D(a,u-s).b);
x*=1.-1.05*r2;x*=1.-${foot.toFixed(3)}*smoothstep(.24,0.,u.y);gl_FragColor=vec4(x,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
float l=dot(gl_FragColor.rgb,vec3(.3,.6,.1));vec2 g=gl_FragCoord.xy;float n=h(g)+h(g+71.)-1.;
n=.65*n+.35*(h(floor(g*.5))+h(floor(g*.5)+31.)-1.);gl_FragColor.rgb+=n*${grain.toFixed(4)}*mix(1.,.6,l);}`,
  );
  return (target, t) => {
    glare.render(renderer, null, target, 0, false);
    film.material.uniforms.a.value = target.texture;
    film.material.uniforms.t.value = t;
    renderer.setRenderTarget(null);
    film.render(renderer);
  };
}

/** Eased moves between shots. `keys`: `[start, duration, ...numbers or arrays of numbers]`, in order; returns
 * `at(t)`, the flat list of blended numbers. Moves may overlap: each one adds its own change. */
export function cameraTrack(keys) {
  const shots = keys.map(([start, dur, ...values]) => ({ start, dur, v: values.flat() }));
  return (t) => {
    const v = [...shots[0].v];
    for (let k = 1; k < shots.length; k++) {
      const p = smooth(t, shots[k].start, shots[k].dur);
      for (let j = 0; j < v.length; j++) v[j] += (shots[k].v[j] - shots[k - 1].v[j]) * p;
    }
    return v;
  };
}

/* ---------- light beams, beads, vial ---------- */
const beamGeometry = new T.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0).rotateX(PI / 2);

/** A soft shaft of light. `set(from, to, { grow, weight, opacity, t })`: `grow` 0..1 is how far it has reached,
 * and `weight` 0..1 drives its width and brightness. */
export function beam(color, parent) {
  const material = new T.ShaderMaterial({
    uniforms: { k: { value: 0 }, t: { value: 0 }, c: { value: new T.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec3 n,v;varying float s;void main(){s=position.z;vec4 p=modelViewMatrix*vec4(position,1.);
n=normalize(mat3(modelViewMatrix)*vec3(position.xy,0.));v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float k,t;uniform vec3 c;varying vec3 n,v;varying float s;
void main(){float a=pow(abs(dot(normalize(n),normalize(v))),2.2);float f=.82+.18*sin(s*22.-t*7.);
gl_FragColor=vec4(c*a*f*k*smoothstep(0.,.03,s)*(1.-.35*s),1.);}`,
  });
  const shaft = new T.Mesh(beamGeometry, material);
  parent.add(shaft);
  return {
    set(from, to, { grow, weight, opacity = 1, t }) {
      shaft.visible = grow * opacity > 0.001 && weight > 0;
      if (!shaft.visible) return;
      const r = Math.min(0.03 + 0.42 * weight, 0.2);
      shaft.position.copy(from);
      shaft.lookAt(to);
      shaft.scale.set(r, r, from.distanceTo(to) * grow);
      material.uniforms.k.value = (0.385 + 6.6 * Math.min(weight, 0.4)) * opacity;
      material.uniforms.t.value = t;
    },
  };
}

/** Beads that carry each source's share to one place: about `perUnit * weight` beads leave source `i`.
 * `update(t, from, to)`: `from(i)` returns a Vector3. `arrived(i, t)`: the weight delivered so far, exact at the end. */
export function weightedBeads(weights, colors, parent, { start, span, flight = 0.75, perUnit = 20 }) {
  const geometry = new T.SphereGeometry(0.085, 20, 14);
  const beads = weights.flatMap((w, i) => {
    const count = w > 0 ? Math.max(1, Math.round(w * perUnit)) : 0;
    return Array.from({ length: count }, (_, k) => {
      const material = new T.MeshPhysicalMaterial({
        color: colors[i], emissive: colors[i], emissiveIntensity: 0.9, roughness: 0.1, clearcoat: 1,
      });
      const at = start + span * ((k + 0.5) / count) * 0.85 + i * 0.05;
      return { i, at, share: w / count, sway: rnd() - 0.5, lift: rnd() - 0.5, o: mesh(geometry, material, parent) };
    });
  });
  return {
    update(t, from, to) {
      for (const { i, at, sway, lift, o } of beads) {
        const p = clamp((t - at) / flight), arc = Math.sin(PI * smooth(p));
        o.visible = p > 0 && p < 1;
        if (!o.visible) continue;
        o.position.copy(from(i));
        o.position.x += sway * 0.3;
        o.position.lerp(to, p * p * (3 - 2 * p));
        o.position.x += sway * 0.5 * arc;
        o.position.y += (1.5 + lift * 0.5) * arc;
        o.scale.setScalar(smooth(p, 0, 0.15));
      }
    },
    arrived: (i, t) =>
      beads.reduce((sum, b) => (b.i === i ? sum + b.share * smooth(t, b.at + flight - 0.06, 0.22) : sum), 0),
  };
}

/** A brass-bound glass vial, its foot at y 0, that fills in layers.
 * `set(shares, colors, blended, mix)`: `shares` sum to 1 when full; `mix` 0..1 stirs all layers into `blended`.
 * `mouth` is the y where beads drop in. */
export function layeredVial(count, { brass, glass }, parent, { height = 1.35, radius = 0.36 } = {}) {
  const group = new T.Group(), foot = 0.12;
  parent.add(group);
  cylinder(radius + 0.08, foot, brass, group, 0, foot / 2, 0);
  cylinder(radius + 0.08, foot, brass, group, 0, height + 0.2, 0);
  lathe([[0, 0], [0.2, 0], [0.2, 0.1], [0.34, 0.24], [0.3, 0.24], [0.12, 0.08], [0, 0.08]], brass, group, 0, height + 0.25, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09 + 0.5;
    cylinder(0.022, height + 0.1, brass, group, Math.cos(a) * (radius + 0.05), foot + height / 2, Math.sin(a) * (radius + 0.05));
  }
  mesh(new T.CylinderGeometry(radius + 0.025, radius + 0.025, height, 48, 1, true), glass, group, 0, foot + height / 2, 0);
  const slab = new T.CylinderGeometry(radius, radius, 1, 48);
  const layers = Array.from({ length: count }, () =>
    mesh(slab, new T.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, emissiveIntensity: 0.1 }), group));
  return {
    group,
    mouth: height + 0.35,
    set(shares, colors, blended, mix) {
      let y = foot;
      layers.forEach((layer, i) => {
        const h = (shares[i] ?? 0) * height * 0.92;
        layer.visible = h > 0.0005;
        if (!layer.visible) return;
        layer.scale.y = h;
        layer.position.y = y + h / 2;
        y += h;
        layer.material.color.copy(colors[i]).lerp(blended, mix);
        layer.material.emissive.copy(layer.material.color);
      });
    },
  };
}

/** Slow dust motes in the box `min`..`max`. Returns `update(t)`. */
export function dust(parent, min, max, count = 260) {
  const home = Array.from({ length: count }, () => [...min.map((a, k) => lerp(a, max[k], rnd())), rnd()]);
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const material = new T.PointsMaterial({
    color: "#ffcf94", size: 0.022, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false,
  });
  const points = new T.Points(new T.BufferGeometry().setAttribute("position", position), material);
  points.frustumCulled = false;
  parent.add(points);
  return (t) => {
    home.forEach(([x, y, z, r], i) =>
      position.setXYZ(i, x + drift(t * 0.5, r * 9, 0.35) + t * 0.03, y + drift(t * 0.4, r * 5, 0.25), z + drift(t * 0.45, r * 3, 0.3)));
    position.needsUpdate = true;
  };
}

/** A rolling counter from 0 to `max` inside `element`. Returns `set(n)`; a fraction shows the roll between two numbers. */
export function odometer(element, max, lineHeight = 72) {
  const strip = document.createElement("div");
  for (let i = 0; i <= max; i++) {
    const line = document.createElement("div");
    line.style.height = `${lineHeight}px`;
    line.textContent = i;
    strip.append(line);
  }
  Object.assign(element.style, { height: `${lineHeight}px`, lineHeight: `${lineHeight}px`, overflow: "hidden", textAlign: "right" });
  element.append(strip);
  return (n) => {
    strip.style.transform = `translateY(${-lineHeight * clamp(n, 0, max)}px)`;
  };
}
