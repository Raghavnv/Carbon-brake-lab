/* 3-D vehicles. GT road and GT race cars use the three.js example Ferrari 458 model (CC-BY, credited in README)
   repainted per car; every other class is built procedurally from lofted cross-sections. All cars face −z,
   sit on y = 0 and carry live brakes (buildBrake) inside the front and rear wheels. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildBrake } from './brake.js';

const GLB_URLS = ['https://threejs.org/examples/models/gltf/ferrari.glb', 'https://raw.githubusercontent.com/mrdoob/three.js/r160/examples/models/gltf/ferrari.glb'];
let glbPromise = null;
function loadFerrari() {
  if (glbPromise) return glbPromise;
  const dl = new DRACOLoader(); dl.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  const ld = new GLTFLoader(); ld.setDRACOLoader(dl);
  glbPromise = (async () => { for (const u of GLB_URLS) { try { return await ld.loadAsync(u); } catch (e) { console.warn('model', u, e); } } throw new Error('car model unavailable'); })();
  return glbPromise;
}

/* ---------------------------------------------------------------- shared materials and textures */
const mats = {};
function carbonTex() {
  if (mats._carbon) return mats._carbon;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#141518'; x.fillRect(0, 0, S, S);
  const n = 16, s = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const twill = (i + j) % 4 < 2, g = x.createLinearGradient(i * s, j * s, twill ? (i + 1) * s : i * s, twill ? j * s : (j + 1) * s);
    g.addColorStop(0, '#1b1d21'); g.addColorStop(.5, '#2e3137'); g.addColorStop(1, '#16181b'); x.fillStyle = g; x.fillRect(i * s + .5, j * s + .5, s - 1, s - 1);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (mats._carbon = t);
}
const M = {
  paint: col => new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.0, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.1, envMapIntensity: 0.4 }),
  carbon: () => mats.carbon ||= new THREE.MeshPhysicalMaterial({ map: carbonTex(), metalness: 0.3, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
  black: () => mats.black ||= new THREE.MeshStandardMaterial({ color: 0x0c0d0f, metalness: 0.2, roughness: 0.6 }),
  glass: () => mats.glass ||= new THREE.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.82, clearcoat: 1, envMapIntensity: 1.6 }),
  chrome: () => mats.chrome ||= new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.14 }),
  tyre: () => mats.tyre ||= new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0, roughness: 0.88 }),
  rim: col => new THREE.MeshStandardMaterial({ color: col ?? 0x2a2d31, metalness: 0.9, roughness: 0.32 }),
  head: () => mats.head ||= new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdde8ff, emissiveIntensity: 2.2, roughness: 0.2 }),
  tail: () => new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 0.6, roughness: 0.3 }),
  titanium: () => mats.ti ||= new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 1, roughness: 0.28 })
};

/* ---------------------------------------------------------------- loft: smooth body from cross-sections
   key: { z, w: half-width, yb: bottom, yt: top, n: top roundness (2 = ellipse, higher = boxier), nb: bottom roundness, tw: top-width factor } */
function catmull(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
function interp(keys, rows) {
  const out = [], K = keys.length;
  for (let r = 0; r < rows; r++) {
    const f = r / (rows - 1) * (K - 1), i = Math.min(K - 2, Math.floor(f)), t = f - i;
    const g = k => keys[Math.max(0, Math.min(K - 1, k))];
    const o = {}; for (const p of ['z', 'w', 'yb', 'yt', 'n', 'nb', 'tw']) o[p] = catmull(g(i - 1)[p] ?? g(i)[p], g(i)[p], g(i + 1)[p] ?? g(i)[p], g(i + 2)[p] ?? g(i + 1)[p], t);
    out.push(o);
  }
  return out;
}
function loft(keys, { rows = 48, segs = 40, cap = true } = {}) {
  keys = keys.map(k => ({ n: 2.4, nb: 6, tw: 1, ...k }));
  const st = interp(keys, rows), pos = [], uv = [], idx = [];
  for (let i = 0; i < rows; i++) {
    const s = st[i], yc = (s.yt + s.yb) / 2, hh = Math.max(1e-4, (s.yt - s.yb) / 2);
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), n = sn >= 0 ? s.n : s.nb;
      let x = Math.max(1e-4, s.w) * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y = yc + hh * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      if (sn > 0) x *= 1 + (s.tw - 1) * Math.pow(sn, 1.5);
      pos.push(x, y, s.z); uv.push(j / segs, i / (rows - 1));
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  if (cap) for (const [i, flip] of [[0, true], [rows - 1, false]]) {
    const s = st[i], c0 = pos.length / 3; pos.push(0, (s.yt + s.yb) / 2, s.z); uv.push(0.5, i ? 1 : 0);
    for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j; flip ? idx.push(c0, a + 1, a) : idx.push(c0, a, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }
/* thin wing element with an aerofoil section, span along x */
function aerofoil(span, chord, thick, m, camber = 0.06) {
  const s = new THREE.Shape(), N = 14;
  for (let i = 0; i <= N; i++) { const t = i / N, x = t * chord, yt = 5 * thick * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * chord, yc = camber * chord * 4 * t * (1 - t); i ? s.lineTo(x, yc + yt) : s.moveTo(x, yc + yt); }
  for (let i = N; i >= 0; i--) { const t = i / N, x = t * chord, yt = 5 * thick * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4) * chord, yc = camber * chord * 4 * t * (1 - t); s.lineTo(x, yc - yt); }
  const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false, curveSegments: 4 }); g.translate(-chord / 2, 0, -span / 2); g.rotateY(Math.PI / 2);
  return mesh(g, m);
}
function tube(points, r, m) { return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 24, r, 8), m); }

/* ---------------------------------------------------------------- wheel with live brake inside */
function wheel({ R, w, rimR, spokes = 10, rimCol, band }) {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  // tyre: rounded section turned around the axle
  const prof = [], N = 10, sh = 0.045;
  const pts = [[rimR, -w / 2], [R - sh, -w / 2], [R, -w / 2 + sh], [R, w / 2 - sh], [R - sh, w / 2], [rimR, w / 2]];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < N; k++) { const t = k / N; prof.push(new THREE.Vector2(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)); }
  prof.push(new THREE.Vector2(rimR, w / 2));
  // round the shoulders a little
  const tg = new THREE.LatheGeometry(prof.map(p => { const sx = Math.abs(p.y) > w / 2 - sh && p.x > R - sh ? 1 : 0; return p; }), 64); tg.rotateZ(Math.PI / 2);
  spin.add(mesh(tg, M.tyre()));
  if (band) { const bd = mesh(new THREE.TorusGeometry((R + rimR) / 2 + 0.01, 0.006, 6, 64), new THREE.MeshStandardMaterial({ color: band, roughness: 0.6 })); bd.rotation.y = Math.PI / 2; bd.position.x = w / 2 + 0.001; spin.add(bd); }
  // rim barrel (open), lip and spokes on the outer face (+x)
  const rm = M.rim(rimCol);
  const barrel = mesh(new THREE.CylinderGeometry(rimR, rimR, w * 0.94, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.8, roughness: 0.45, side: THREE.DoubleSide })); barrel.rotation.z = Math.PI / 2; spin.add(barrel);
  const lip = mesh(new THREE.TorusGeometry(rimR, 0.008, 8, 64), rm); lip.rotation.y = Math.PI / 2; lip.position.x = w / 2 - 0.01; spin.add(lip);
  const spokeW = spokes <= 6 ? 0.075 : 0.034;
  const sg = new THREE.CylinderGeometry(spokeW * 0.35, spokeW * 0.5, rimR * 0.84, 4); sg.scale(1, 1, 1); sg.translate(0, rimR * 0.5, 0);
  for (let i = 0; i < spokes; i++) { const s = mesh(sg, rm); s.rotation.x = i / spokes * Math.PI * 2; s.position.x = w / 2 - 0.035; spin.add(s); }
  const hub = mesh(new THREE.CylinderGeometry(rimR * 0.2, rimR * 0.24, 0.05, 24), rm); hub.rotation.z = Math.PI / 2; hub.position.x = w / 2 - 0.035; spin.add(hub);
  const nut = mesh(new THREE.CylinderGeometry(rimR * 0.09, rimR * 0.09, 0.04, 6), M.chrome()); nut.rotation.z = Math.PI / 2; nut.position.x = w / 2 - 0.01; spin.add(nut);
  return { g, spin };
}

/* ---------------------------------------------------------------- body recipes (all lengths in metres, front at −z) */
function bodyF1(car, P) {
  const g = new THREE.Group(), paint = P, cf = M.carbon(), old = car.id === 'f1-2004', y14 = car.id === 'f1-2014';
  const wb = old ? 3.05 : 3.6, zf = -wb / 2, zr = wb / 2;
  // monocoque, nose and engine cover
  g.add(mesh(loft([
    { z: zf - 1.05, w: 0.06, yb: old ? 0.34 : 0.17, yt: old ? 0.42 : 0.27, n: 2.2, nb: 3 },
    { z: zf - 0.5, w: 0.14, yb: old ? 0.3 : 0.17, yt: old ? 0.5 : 0.39, n: 2.3, nb: 3 },
    { z: zf + 0.3, w: 0.24, yb: 0.12, yt: 0.6, n: 2.5, nb: 4 },
    { z: zf + 1.3, w: 0.34, yb: 0.08, yt: 0.66, n: 2.6, nb: 5 },
    { z: -0.1, w: 0.4, yb: 0.06, yt: 0.7, n: 2.5, nb: 6 },
    { z: 0.6, w: 0.3, yb: 0.06, yt: 0.86, n: 2.2, nb: 6, tw: 0.6 },
    { z: zr - 0.3, w: 0.18, yb: 0.08, yt: 0.6, n: 2.2, nb: 6 },
    { z: zr + 0.35, w: 0.07, yb: 0.2, yt: 0.4, n: 2, nb: 3 }
  ], { rows: 64 }), paint));
  // sidepods
  for (const sx of [-1, 1]) {
    const sp = mesh(loft([{ z: -0.55, w: 0.16, yb: 0.08, yt: 0.52, n: 3, nb: 8 }, { z: -0.1, w: 0.22, yb: 0.06, yt: 0.55, n: 3, nb: 8 }, { z: 0.8, w: 0.16, yb: 0.06, yt: 0.4, n: 2.6, nb: 8 }, { z: zr - 0.1, w: 0.05, yb: 0.07, yt: 0.22, n: 2, nb: 6 }], { rows: 28 }), paint);
    sp.position.x = sx * 0.5; g.add(sp);
    const inlet = box(0.04, 0.3, 0.02, M.black(), sx * 0.66, 0.32, -0.54); g.add(inlet);
  }
  // airbox above the driver's head
  g.add(mesh(loft([{ z: -0.05, w: 0.1, yb: 0.6, yt: 0.95, n: 2.2, nb: 4 }, { z: 0.3, w: 0.14, yb: 0.6, yt: 0.99, n: 2.4, nb: 4 }, { z: 1.4, w: 0.04, yb: 0.6, yt: 0.78, n: 2, nb: 4 }], { rows: 20 }), paint));
  g.add(box(0.008, 0.28, 1.1, paint, 0, 0.86, 1.0)); // shark fin
  // floor and diffuser
  const floor = box(old ? 1.3 : 1.55, 0.02, zr - zf - 0.4, cf, 0, 0.04, 0.05); g.add(floor);
  for (let i = -3; i <= 3; i++) { const f = box(0.008, 0.18, 0.5, cf, i * 0.16, 0.11, zr + 0.25); f.rotation.x = -0.35; g.add(f); }
  // front wing: three elements and endplates
  const fw = new THREE.Group(); fw.position.set(0, 0, zf - 0.88);
  [[0, 0.09, 0.32], [0.18, 0.15, 0.2], [0.3, 0.22, 0.14]].forEach(([dz, y, ch], i) => { const e = aerofoil(old ? 1.75 : 1.95, ch, 0.09, i ? paint : cf, 0.08); e.position.set(0, y, dz - 0.1); e.rotation.x = -0.12 - i * 0.18; fw.add(e); });
  for (const sx of [-1, 1]) fw.add(box(0.01, 0.24, 0.58, cf, sx * (old ? 0.88 : 0.98), 0.15, 0.02));
  g.add(fw);
  // rear wing, beam wing and endplates
  const rw = new THREE.Group(); rw.position.set(0, 0, zr + 0.36);
  const span = old ? 0.95 : 0.92, yR = old ? 0.85 : 0.86;
  const main = aerofoil(span, 0.32, 0.1, cf, 0.08); main.position.set(0, yR, 0); main.rotation.x = -0.14; rw.add(main);
  const flap = aerofoil(span, 0.2, 0.1, paint, 0.08); flap.position.set(0, yR + 0.09, 0.18); flap.rotation.x = -0.55; rw.add(flap);
  if (!old && !y14) { const bw = aerofoil(0.6, 0.16, 0.1, cf, 0.05); bw.position.set(0, 0.36, -0.05); rw.add(bw); }
  for (const sx of [-1, 1]) rw.add(box(0.012, 0.62, 0.55, paint, sx * span / 2, yR - 0.1, 0.05));
  rw.add(box(0.03, 0.4, 0.06, cf, 0, yR - 0.25, -0.05));
  const rl = box(0.08, 0.035, 0.012, M.tail(), 0, 0.42, 0.25); rw.add(rl); g.userData.tail = [rl.material];
  g.add(rw);
  // driver, halo / no halo, mirrors
  const helmet = mesh(new THREE.SphereGeometry(0.135, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, clearcoat: 1, roughness: 0.3 })); helmet.position.set(0, 0.82, -0.32); helmet.scale.set(1, 0.95, 1.15); g.add(helmet);
  const visor = mesh(new THREE.SphereGeometry(0.137, 24, 8, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.38, Math.PI * 0.2), new THREE.MeshPhysicalMaterial({ color: 0x15120a, metalness: 0.9, roughness: 0.05 })); visor.position.copy(helmet.position); visor.scale.copy(helmet.scale); visor.rotation.y = Math.PI; g.add(visor);
  if (!old && !y14) { g.add(tube([[-0.36, 0.66, -0.05], [-0.34, 0.92, -0.42], [0, 0.97, -0.62], [0.34, 0.92, -0.42], [0.36, 0.66, -0.05]], 0.022, M.titanium())); g.add(tube([[0, 0.97, -0.62], [0, 0.82, -0.82], [0, 0.66, -0.9]], 0.018, M.titanium())); }
  for (const sx of [-1, 1]) { const mr = box(0.1, 0.05, 0.03, paint, sx * 0.42, 0.73, -0.75); g.add(mr); }
  // suspension arms
  const susp = (zw, w) => { for (const sx of [-1, 1]) for (const [y0, y1] of [[0.2, 0.22], [0.42, 0.4]]) { g.add(tube([[sx * 0.22, y0, zw - 0.18], [sx * (0.8 - w / 2), y1, zw]], 0.012, cf)); g.add(tube([[sx * 0.22, y0, zw + 0.18], [sx * (0.8 - w / 2), y1, zw]], 0.012, cf)); } };
  susp(zf, 0.3); susp(zr, 0.4);
  return { g, wheels: { zf, zr, xf: old ? 0.73 : 0.8, xr: old ? 0.7 : 0.78, R: old ? 0.33 : y14 ? 0.33 : 0.36, wf: old ? 0.3 : 0.31, wr: 0.4, rimR: old || y14 ? 0.18 : 0.229, spokes: old || y14 ? 5 : 10, band: '#f2c230' } };
}
function bodyIndy(car, P) {
  const b = bodyF1({ ...car, id: 'f1-2014' }, P);
  const scr = mesh(loft([{ z: -0.9, w: 0.36, yb: 0.62, yt: 0.66, n: 2, nb: 2 }, { z: -0.6, w: 0.4, yb: 0.62, yt: 0.95, n: 3, nb: 2, tw: 0.9 }, { z: -0.45, w: 0.4, yb: 0.62, yt: 0.98, n: 3, nb: 2, tw: 0.92 }], { rows: 10, cap: false }), M.glass()); b.g.add(scr);
  b.wheels.band = '#e8e8e8'; b.wheels.rimR = 0.19; b.wheels.spokes = 6; return b;
}
function bodyProto(car, P) {
  const g = new THREE.Group(), cf = M.carbon(), wb = 3.15, zf = -wb / 2, zr = wb / 2, R = 0.36;
  g.add(mesh(loft([
    { z: zf - 1.05, w: 0.92, yb: 0.08, yt: 0.2, n: 2.8, nb: 8 },
    { z: zf - 0.5, w: 0.98, yb: 0.07, yt: 0.42, n: 3.2, nb: 8, tw: 0.8 },
    { z: zf + 0.4, w: 0.96, yb: 0.06, yt: 0.6, n: 3.4, nb: 10, tw: 0.75 },
    { z: 0.2, w: 0.96, yb: 0.06, yt: 0.62, n: 3.4, nb: 10, tw: 0.72 },
    { z: zr - 0.2, w: 0.98, yb: 0.08, yt: 0.72, n: 3.6, nb: 10, tw: 0.8 },
    { z: zr + 0.95, w: 0.95, yb: 0.2, yt: 0.6, n: 3.2, nb: 8, tw: 0.85 }
  ], { rows: 60 }), P));
  // cockpit bubble
  g.add(mesh(loft([{ z: -1.2, w: 0.18, yb: 0.55, yt: 0.6 }, { z: -0.75, w: 0.4, yb: 0.55, yt: 0.96, n: 2.4, tw: 0.8 }, { z: 0.1, w: 0.42, yb: 0.55, yt: 1.08, n: 2.4, tw: 0.8 }, { z: 0.8, w: 0.3, yb: 0.55, yt: 0.95, n: 2.4 }, { z: 1.6, w: 0.12, yb: 0.6, yt: 0.7 }], { rows: 30 }), P));
  g.add(mesh(loft([{ z: -1.12, w: 0.2, yb: 0.6, yt: 0.62 }, { z: -0.78, w: 0.39, yb: 0.6, yt: 0.97, n: 2.4, tw: 0.8 }, { z: -0.35, w: 0.415, yb: 0.6, yt: 1.06, n: 2.4, tw: 0.8 }], { rows: 12, cap: false }), M.glass()));
  g.add(box(0.012, 0.42, 1.8, P, 0, 0.92, 1.4)); // fin
  for (const sx of [-1, 1]) for (const z of [zf, zr]) { const f = mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), P); f.scale.set(0.2, 0.36, 0.64); f.position.set(sx * 0.8, R * 0.98, z); g.add(f); }
  const rw = aerofoil(1.85, 0.32, 0.1, cf, 0.07); rw.position.set(0, 0.98, zr + 0.75); rw.rotation.x = -0.18; g.add(rw);
  for (const sx of [-1, 1]) g.add(box(0.012, 0.42, 0.5, P, sx * 0.93, 0.9, zr + 0.75));
  g.add(box(1.95, 0.02, 0.4, cf, 0, 0.06, zf - 1.0));
  for (const sx of [-1, 1]) { const h = box(0.38, 0.03, 0.02, M.head(), sx * 0.55, 0.32, zf - 0.98); g.add(h); }
  const tl = box(1.7, 0.018, 0.02, M.tail(), 0, 0.98, zr + 0.95); g.add(tl); g.userData.tail = [tl.material];
  return { g, wheels: { zf, zr, xf: 0.8, xr: 0.8, R, wf: 0.31, wr: 0.34, rimR: 0.229, spokes: 10, band: null } };
}
/* closed road / touring bodies */
function bodyBox(car, P, kind) {
  const D = {
    saloon: { L: 5.0, W: 0.97, H: 1.4, wb: 2.93, R: 0.35, cabin: [-0.6, 0.85], hood: 0.82, tail: 0.92, nose: 0.62 },
    suv: { L: 5.12, W: 1.0, H: 1.64, wb: 3.0, R: 0.38, cabin: [-0.55, 1.15], hood: 0.98, tail: 1.1, nose: 0.78 },
    hatch: { L: 4.35, W: 0.9, H: 1.45, wb: 2.62, R: 0.33, cabin: [-0.35, 1.45], hood: 0.88, tail: 1.05, nose: 0.66 },
    stock: { L: 5.0, W: 1.0, H: 1.3, wb: 2.79, R: 0.34, cabin: [-0.25, 0.9], hood: 0.78, tail: 0.86, nose: 0.48 },
    van: { L: 5.4, W: 1.0, H: 2.2, wb: 3.4, R: 0.37, cabin: [-1.75, 2.55], hood: 1.12, tail: 2.1, nose: 0.88, box: true },
    pickup: { L: 5.6, W: 1.01, H: 1.9, wb: 3.5, R: 0.42, cabin: [-1.0, 0.2], hood: 1.3, tail: 1.18, nose: 1.15, bed: true }
  }[kind];
  const g = new THREE.Group(), Lh = D.L / 2, zf = -D.wb / 2, zr = D.wb / 2, gl = M.glass();
  const lower = [
    { z: -Lh, w: D.W * 0.8, yb: 0.2, yt: D.nose * 0.85, n: 3, nb: 6, tw: 0.9 },
    { z: -Lh + 0.25, w: D.W * 0.96, yb: 0.16, yt: D.nose + 0.06, n: 4, nb: 8, tw: 0.92 },
    { z: D.cabin[0] - 0.3, w: D.W, yb: 0.17, yt: D.hood, n: 5, nb: 10, tw: 0.93 },
    { z: (D.cabin[0] + D.cabin[1]) / 2, w: D.W, yb: 0.17, yt: D.hood + 0.04, n: 5, nb: 10, tw: 0.92 },
    { z: Lh - 0.35, w: D.W * 0.98, yb: 0.2, yt: D.tail, n: 5, nb: 8, tw: 0.92 },
    { z: Lh, w: D.W * 0.88, yb: 0.3, yt: D.tail - 0.06, n: 3.5, nb: 6, tw: 0.9 }];
  if (D.box) { lower[2].yt = D.hood; lower[3].yt = D.H; lower[4].yt = D.H; lower[5].yt = D.H - 0.1; lower[3].n = lower[4].n = 8; lower[2].z = D.cabin[0] - 0.15; lower.splice(3, 0, { z: D.cabin[0] + 0.45, w: D.W, yb: 0.17, yt: D.H - 0.05, n: 7, nb: 10, tw: 0.95 }); }
  if (D.bed) { lower[4].yt = D.tail; lower[3].yt = D.tail; }
  g.add(mesh(loft(lower, { rows: 64, segs: 48 }), P));
  if (!D.box) { // glasshouse: painted roof with glass sides
    const c0 = D.cabin[0], c1 = D.cabin[1], top = D.H;
    const cab = [{ z: c0 - 0.15, w: D.W * 0.9, yb: D.hood - 0.05, yt: D.hood + 0.02, n: 3, nb: 4 }, { z: c0 + 0.45, w: D.W * 0.82, yb: D.hood - 0.05, yt: top, n: 3.2, nb: 4, tw: 0.84 }, { z: (c0 + c1) / 2 + 0.2, w: D.W * 0.8, yb: D.hood - 0.05, yt: top + 0.01, n: 3.4, nb: 4, tw: 0.84 }, { z: c1, w: D.W * 0.78, yb: D.tail - 0.05, yt: kind === 'hatch' || kind === 'suv' ? top - 0.05 : D.tail + 0.05, n: 3, nb: 4, tw: 0.86 }];
    g.add(mesh(loft(cab, { rows: 36, segs: 40 }), gl));
    const roof = loft(cab.map(k => ({ ...k, yb: k.yt - 0.05, yt: k.yt + 0.012, w: k.w * 0.86 })).slice(1, 3), { rows: 16, segs: 32 }); g.add(mesh(roof, P));
  } else {
    g.add(mesh(loft([{ z: D.cabin[0] - 0.12, w: D.W * 0.92, yb: D.hood - 0.02, yt: D.hood + 0.05 }, { z: D.cabin[0] + 0.42, w: D.W * 0.96, yb: D.hood - 0.02, yt: D.H - 0.2, n: 6, tw: 0.96 }], { rows: 8, cap: false }), gl));
    for (const sx of [-1, 1]) g.add(box(0.01, 0.4, 0.75, gl, sx * D.W * 0.995, D.hood + 0.3, D.cabin[0] + 0.85));
  }
  if (D.bed) { const bed = box(D.W * 1.9, 0.04, 2.0, M.black(), 0, D.tail - 0.25, 1.65); g.add(bed); }
  for (const sx of [-1, 1]) { const hl = box(0.32, 0.06, 0.04, M.head(), sx * D.W * 0.62, D.nose - 0.02, -Lh + 0.08); g.add(hl); }
  const tl = box(D.W * 1.6, 0.05, 0.02, M.tail(), 0, D.tail - 0.12, Lh - 0.01); g.add(tl); g.userData.tail = [tl.material];
  g.add(box(D.W * 1.7, 0.08, 0.2, M.black(), 0, 0.22, -Lh + 0.12));
  if (kind === 'stock') { const sp = box(1.7, 0.2, 0.02, M.carbon(), 0, D.tail + 0.08, Lh - 0.12); sp.rotation.x = -0.3; g.add(sp); g.add(box(1.9, 0.02, 0.35, M.carbon(), 0, 0.12, -Lh - 0.05)); }
  if (car.id === 'rs6' || kind === 'suv') for (const sx of [-1, 1]) g.add(box(0.05, 0.03, 1.4, M.chrome(), sx * D.W * 0.7, D.H + 0.02, 0.35));
  // detail that makes a box read as a car: mirrors, grille, sills, pillars, shut lines, plates, exhausts
  const trim = M.black(), line = new THREE.MeshStandardMaterial({ color: 0x060708, roughness: 0.9 });
  const mirZ = D.box ? D.cabin[0] + 0.2 : D.cabin[0] + 0.35, mirY = D.hood + (D.box ? 0.35 : 0.12);
  for (const sx of [-1, 1]) {
    const arm = box(0.12, 0.03, 0.06, trim, sx * (D.W + 0.04), mirY, mirZ); g.add(arm);
    const cap = mesh(new THREE.SphereGeometry(1, 16, 10), P); cap.scale.set(0.09, 0.06, 0.07); cap.position.set(sx * (D.W + 0.12), mirY + 0.02, mirZ + 0.02); g.add(cap);
    g.add(box(0.03, 0.07, D.wb - 2 * D.R - 0.1, trim, sx * (D.W - 0.005), 0.24, (zf + zr) / 2));                         // sill
    if (!D.box) g.add(box(0.012, D.H - D.hood - 0.06, 0.08, trim, sx * D.W * 0.82, (D.H + D.hood) / 2, (D.cabin[0] + D.cabin[1]) / 2 - 0.1)); // B-pillar
    for (const z of D.box ? [D.cabin[0] + 0.2, D.cabin[0] + 1.3] : [D.cabin[0] + 0.05, (D.cabin[0] + D.cabin[1]) / 2 - 0.1, D.cabin[1] - 0.15]) g.add(box(0.004, D.hood - 0.3, 0.006, line, sx * (D.W + 0.002), (D.hood + 0.3) / 2, z)); // door shut lines
    for (const z of [D.cabin[0] + 0.55, (D.cabin[0] + D.cabin[1]) / 2 + 0.4]) g.add(box(0.02, 0.025, 0.14, M.chrome(), sx * (D.W + 0.01), D.hood - 0.12, z)); // handles
  }
  g.add(box(D.W * 1.1, D.nose * 0.32, 0.03, line, 0, D.nose * 0.55, -Lh + 0.02));                                     // grille
  for (const sx of [-1, 1]) { const gl2 = box(D.W * 0.5, 0.012, 0.03, M.chrome(), 0, D.nose * (0.45 + 0.1 * (sx + 1)), -Lh + 0.005); g.add(gl2); }
  const plate = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.5 });
  g.add(box(0.52, 0.11, 0.01, plate, 0, 0.36, -Lh - 0.005)); g.add(box(0.52, 0.11, 0.01, plate, 0, D.tail * 0.6, Lh + 0.005));
  g.add(box(D.W * 1.7, 0.1, 0.06, trim, 0, 0.3, Lh - 0.02));                                                          // rear diffuser / bumper
  for (const sx of [-1, 1]) { const ex = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 20), M.chrome()); ex.rotation.x = Math.PI / 2; ex.position.set(sx * D.W * 0.55, 0.24, Lh + 0.02); g.add(ex); }
  // wheel-arch shadows
  for (const sx of [-1, 1]) for (const z of [zf, zr]) { const a = mesh(new THREE.CylinderGeometry(D.R + 0.06, D.R + 0.06, 0.2, 32, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x050505, side: THREE.DoubleSide, roughness: 1 })); a.rotation.z = Math.PI / 2; a.position.set(sx * (D.W - 0.12), D.R, z); g.add(a); }
  return { g, wheels: { zf, zr, xf: D.W - 0.17, xr: D.W - 0.17, R: D.R, wf: 0.26, wr: 0.28, rimR: Math.max(0.22, D.R * 0.66), spokes: 5, rimCol: 0x8d939a } };
}

/* ---------------------------------------------------------------- GLB GT car */
async function bodyGT(car) {
  const gltf = await loadFerrari(), root = gltf.scene.children[0].clone(true), g = new THREE.Group(); g.add(root);
  const body = M.paint(car.paint), det = new THREE.MeshStandardMaterial({ color: car.body === 'gtr' ? 0x1c1d20 : 0xd5d9de, metalness: 1, roughness: 0.4 });
  const glass = M.glass();
  root.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
    if (o.name === 'body') o.material = body;
    else if (/^rim_/.test(o.name) || o.name === 'trim') o.material = det;
    else if (o.name === 'glass') o.material = glass;
    else if (/^brake(_\d)?$/.test(o.name) && o.material.name === 'metal_gray') o.visible = false;   // replaced by the live brake
    else if (o.name === 'yellow_trim' || /^centre/.test(o.name)) o.material = new THREE.MeshStandardMaterial({ color: car.paint, metalness: .5, roughness: .4 });
  });
  const tails = []; root.traverse(o => { if (o.isMesh && (o.name === 'lights_red' || o.name === 'brakes')) { o.material = M.tail(); tails.push(o.material); } });
  g.userData.tail = tails;
  if (car.body === 'gtr' || car.wing) {
    const cf = M.carbon(), w = aerofoil(car.body === 'gtr' ? 1.78 : 1.5, 0.3, 0.1, cf, 0.08); w.position.set(0, car.body === 'gtr' ? 1.33 : 1.2, 2.0); w.rotation.x = -0.12; g.add(w);
    for (const sx of [-1, 1]) { g.add(box(0.012, 0.3, 0.36, cf, sx * (car.body === 'gtr' ? 0.89 : 0.75), car.body === 'gtr' ? 1.3 : 1.18, 2.0)); g.add(box(0.025, 0.34, 0.08, cf, sx * 0.42, 1.06, 1.94)); }
  }
  if (car.body === 'gtr') { g.add(box(1.95, 0.018, 0.3, M.carbon(), 0, 0.12, -2.2)); for (const sx of [-1, 1]) g.add(box(0.01, 0.1, 0.25, M.carbon(), sx * 0.97, 0.17, -2.16)); }
  const wheelsGLB = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => root.getObjectByName(n));
  return { g, glbWheels: wheelsGLB, wheels: { zf: -1.155, zr: 1.496, xf: 0.845, xr: 0.822, R: 0.358, rimR: 0.282 } };
}

/* ---------------------------------------------------------------- public: build a car with brakes */
export async function buildCar(car, renderer, brakeSpec) {
  let b;
  if (car.body === 'gt' || car.body === 'gtr') { try { b = await bodyGT(car); } catch (e) { console.warn(e); b = bodyBox(car, M.paint(car.paint), car.body === 'gtr' ? 'stock' : 'saloon'); } }
  else { const P = M.paint(car.paint); b = car.body === 'f1' ? (car.id === 'indy' ? bodyIndy(car, P) : bodyF1(car, P)) : car.body === 'proto' ? bodyProto(car, P) : bodyBox(car, P, car.id === 'pickup' ? 'pickup' : car.body); }
  const root = new THREE.Group(); root.add(b.g); root.name = 'car';
  const W = b.wheels, wheels = [];
  const caliper = brakeSpec.mat === 'ccm' ? 0xe3b51c : brakeSpec.mat === 'cc' ? 0x2b3036 : 0xb8322c;
  for (const [i, [front, sx]] of [[true, -1], [true, 1], [false, -1], [false, 1]].entries()) {
    const z = front ? W.zf : W.zr, x = front ? W.xf : W.xr, R = W.R;
    let spin, steerObj, steerBase = 0;
    if (b.glbWheels) {
      spin = b.glbWheels[i];
      // put a pivot at the wheel centre so the front wheels can steer without disturbing their spin
      const par = spin.parent, pv = new THREE.Group(); pv.position.copy(spin.position); par.add(pv); spin.position.set(0, 0, 0); pv.add(spin); steerObj = pv;
    }
    else { const w = wheel({ R, w: front ? W.wf : W.wr, rimR: W.rimR, spokes: W.spokes, rimCol: W.rimCol, band: W.band }); w.g.position.set(sx * x, R, z); if (sx < 0) w.g.rotation.y = Math.PI; steerBase = w.g.rotation.y; root.add(w.g); spin = w.spin; steerObj = w.g; }
    const D = front ? brakeSpec.D : brakeSpec.D * 0.92, t = front ? brakeSpec.t : brakeSpec.t * 0.85;
    const Ro = Math.min(D / 2000, W.rimR - 0.04);
    const br = buildBrake({ D: Ro * 2000, t, mat: brakeSpec.mat, detail: 'low', caliper, calAngle: (sx < 0 ? 0 : Math.PI) + (front ? 0.25 : -0.25) * (sx < 0 ? 1 : -1), logo: false, pistons: front ? 6 : 4 }, renderer);
    br.root.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    const inset = b.glbWheels ? 0.0 : Math.max(-0.05, (front ? W.wf : W.wr) / 2 - 0.15);
    br.root.position.set(sx * (x + inset), R, z);
    root.add(br.root);
    wheels.push({ spin, brake: br, front, sx, glb: !!b.glbWheels, steerObj, steerBase, brBase: br.root.rotation.y });
  }
  // soft contact shadow under the car
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.85 }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; const len = Math.abs(W.zr - W.zf) + 1.8; sh.scale.set(W.xf * 2 + 0.6, len, 1); sh.renderOrder = -1; root.add(sh);
  return {
    root, wheels, car,
    tail: b.g.userData.tail || [],
    setBrakeLight(bk) { for (const m of this.tail) m.emissiveIntensity = 0.6 + bk * 6; },
    steer(a) { for (const w of wheels) if (w.front) { w.steerObj.rotation.y = w.steerBase + a; w.brake.root.rotation.y = w.brBase + a; } },
    body: b.g,
    spinWheels(da) { for (const w of wheels) { if (w.glb) w.spin.rotation.x -= da; else w.spin.rotation.x += w.sx < 0 ? da : -da; w.brake.spin.rotation.z += w.sx < 0 ? da : -da; } },
    dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  };
}
let _blob; function blobTex() { if (_blob) return _blob; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.6, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (_blob = new THREE.CanvasTexture(c)); }
export { loadFerrari };
