/* The 3-D stage: a track scene (car on the circuit, or on a test straight) and a brake studio close-up,
   each with its own WebGL renderer, HDR lighting, shadows, bloom and an infrared camera mode. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildBrake } from './brake.js';
import { buildCar, loadFerrari } from './cars3d.js';
import { trackLayout } from './layout.js';

const PH = 'https://dl.polyhaven.org/file/ph-assets';
const HDR = { day: `${PH}/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr`, night: `${PH}/HDRIs/hdr/1k/dikhololo_night_1k.hdr`, studio: `${PH}/HDRIs/hdr/1k/studio_small_08_1k.hdr` };
const TEX = { asphaltD: `${PH}/Textures/jpg/1k/asphalt_02/asphalt_02_diff_1k.jpg`, asphaltN: `${PH}/Textures/jpg/1k/asphalt_02/asphalt_02_nor_gl_1k.jpg` };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const IR = [[0, [.04, .05, .17]], [.2, [.29, .06, .54]], [.4, [.68, .16, .49]], [.6, [.94, .4, .18]], [.8, [.99, .71, .16]], [1, [.99, .98, .88]]];
function irColor(T) { const t = clamp(T / 1200, 0, 1); for (let k = 1; k < IR.length; k++) if (t <= IR[k][0]) { const f = (t - IR[k - 1][0]) / (IR[k][0] - IR[k - 1][0]); return new THREE.Color(...IR[k - 1][1].map((v, j) => v + (IR[k][1][j] - v) * f)); } return new THREE.Color(...IR[5][1]); }

function mkRenderer(canvas, dpr) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, dpr)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; return r;
}
function mkComposer(r, scene, cam, bloom) {
  const c = new EffectComposer(r); c.addPass(new RenderPass(scene, cam));
  const b = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom.s, bloom.r, bloom.t); c.addPass(b); c.addPass(new OutputPass()); return { c, b };
}
function canvasTex(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; }
function rnd(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/* ---------------------------------------------------------------- textures made in the browser */
const grassTex = () => canvasTex(512, 512, (x, w, h) => { const r = rnd(9); x.fillStyle = '#3d5a2a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const g = 70 + r() * 60 | 0; x.fillStyle = `rgba(${g * 0.55 | 0},${g},${g * 0.4 | 0},${0.25 + r() * 0.3})`; x.fillRect(r() * w, r() * h, 1.5, 2.5); } x.fillStyle = 'rgba(255,255,255,0.035)'; x.fillRect(0, 0, w / 2, h); }, true);
const gravelTex = () => canvasTex(256, 256, (x, w, h) => { const r = rnd(5); x.fillStyle = '#9b8a6a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const g = 120 + r() * 90 | 0; x.fillStyle = `rgb(${g},${g * 0.9 | 0},${g * 0.72 | 0})`; x.fillRect(r() * w, r() * h, 2, 2); } }, true);
const kerbTex = () => canvasTex(64, 256, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f2f2f2' : '#c8191e'; x.fillRect(0, i * h / 8, w, h / 8); } }, true);
const asphaltFallback = () => canvasTex(512, 512, (x, w, h) => { const r = rnd(3); x.fillStyle = '#2c2e31'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40000; i++) { const g = 30 + r() * 50 | 0; x.fillStyle = `rgb(${g},${g},${g + 3})`; x.fillRect(r() * w, r() * h, 1.3, 1.3); } }, true);
const boardTex = txt => canvasTex(128, 192, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.fillRect(6, 6, w - 12, h - 12); x.fillStyle = '#f4f4f4'; x.font = '700 78px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 4); });
const checkerTex = () => canvasTex(256, 32, (x, w, h) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#eee'; x.fillRect(i * 8, j * 8, 8, 8); } });
const studioFloor = () => canvasTex(512, 512, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(34,38,45,1)'); g.addColorStop(0.55, 'rgba(20,23,28,.85)'); g.addColorStop(1, 'rgba(12,14,18,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(255,255,255,0.035)'; x.lineWidth = 1; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * w / 16, 0); x.lineTo(i * w / 16, h); x.stroke(); x.beginPath(); x.moveTo(0, i * h / 16); x.lineTo(w, i * h / 16); x.stroke(); } });

/* ribbon along the layout at lateral offsets [o0, o1] (metres, + = left of travel) between distances s0..s1 */
function ribbon(lay, s0, s1, o0, o1, y, vScale, step = 2) {
  if (o0 > o1) [o0, o1] = [o1, o0];
  const pos = [], uv = [], idx = []; let k = 0, dist = 0, prev = null;
  for (let s = s0; s <= s1 + 1e-6; s += step) {
    const p = lay.at(s), nx = -Math.sin(p.h), ny = Math.cos(p.h);
    if (prev) dist += Math.hypot(p.x - prev.x, p.y - prev.y); prev = p;
    for (const o of [o0, o1]) pos.push(p.x + nx * o, y, -(p.y + ny * o));
    uv.push(0, dist / vScale, 1, dist / vScale);
    if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } k++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // force normals up (the ribbon is flat)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

export async function createStage({ main, pip, pipBox, stageEl, onStatus }) {
  onStatus?.('Starting renderers');
  const rT = mkRenderer(main, 1.75), rB = mkRenderer(pip, 1.75);
  const pmT = new THREE.PMREMGenerator(rT), pmB = new THREE.PMREMGenerator(rB);
  const roomT = pmT.fromScene(new RoomEnvironment(rT), 0.04).texture, roomB = pmB.fromScene(new RoomEnvironment(rB), 0.04).texture;
  const loader = new THREE.TextureLoader(), hdr = new RGBELoader();
  const hdrCache = {};
  const loadHDR = (key, pm) => (hdrCache[key + (pm === pmT ? 'T' : 'B')] ||= hdr.loadAsync(HDR[key]).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(t).texture; return { bg: t, env }; }).catch(e => { console.warn('hdr', e); return null; }));

  /* ============================================================ TRACK SCENE */
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb6cc); scene.environment = roomT;
  scene.fog = new THREE.Fog(0xb8c6d4, 220, 2600);
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 6000); cam.position.set(-6, 3, 8);
  const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x3a4a2a, 0.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2df, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 120 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const follow = new THREE.SpotLight(0xfff4e0, 0, 90, 0.7, 0.6, 1.2); follow.castShadow = false; scene.add(follow, follow.target);
  const world = new THREE.Group(); scene.add(world);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltFallback(), roughness: 0.92, metalness: 0, color: 0x9a9a9a });
  asphalt.map.repeat.set(1, 1);
  Promise.all([loader.loadAsync(TEX.asphaltD), loader.loadAsync(TEX.asphaltN)]).then(([d, n]) => { for (const t of [d, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = rT.capabilities.getMaxAnisotropy(); } d.colorSpace = THREE.SRGBColorSpace; asphalt.map = d; asphalt.normalMap = n; asphalt.normalScale.set(0.9, 0.9); asphalt.color.set(0x8a8a8a); asphalt.needsUpdate = true; }).catch(() => {});
  const grassM = new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }); grassM.map.repeat.set(900, 900);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), grassM); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; ground.userData.irT = 20; scene.add(ground);
  const comp = mkComposer(rT, scene, cam, { s: 0.45, r: 0.5, t: 0.88 });
  const ctrl = new OrbitControls(cam, main); ctrl.enabled = false; ctrl.enableDamping = true; ctrl.maxPolarAngle = Math.PI * 0.49; ctrl.minDistance = 2.5; ctrl.maxDistance = 40;

  let lay = null, carObj = null, carSpec = null, mode = 'track', night = false, worldOff = 0, camMode = 'chase', thermal = false, brakeSpec = null;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(); let camInit = false;

  function clearWorld() { world.traverse(o => { if (o.geometry) o.geometry.dispose(); }); world.clear(); }
  function buildTrack(track, P) {
    clearWorld(); lay = trackLayout(track);
    const hw = 7, L = lay.L;
    const road = new THREE.Mesh(ribbon(lay, 0, L, -hw, hw, 0, 14), asphalt); road.receiveShadow = true; road.userData.irT = 32; world.add(road);
    const lineM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6 });
    for (const o of [-hw + 0.3, hw - 0.3]) { const l = new THREE.Mesh(ribbon(lay, 0, L, o - 0.12, o + 0.12, 0.012, 10), lineM); l.receiveShadow = true; world.add(l); }
    // run-off verge
    const vergeM = new THREE.MeshStandardMaterial({ color: 0x4a4d50, roughness: 0.95 });
    for (const sgn of [-1, 1]) { const v = new THREE.Mesh(ribbon(lay, 0, L, sgn * hw, sgn * (hw + 2.2), -0.005, 10), vergeM); v.receiveShadow = true; world.add(v); }
    // start line
    const st = new THREE.Mesh(ribbon(lay, 0, 2, -hw, hw, 0.014, 2), new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.7 })); world.add(st);
    // kerbs, gravel and brake boards at each corner
    const kM = new THREE.MeshStandardMaterial({ map: kerbTex(), roughness: 0.6 }); kM.map.repeat.set(1, 1);
    const gM = new THREE.MeshStandardMaterial({ map: gravelTex(), roughness: 1 }); gM.map.repeat.set(4, 4);
    for (const c of P.corners) {
      const arc = c.arc || 40, s0 = c.at - arc / 2, s1 = c.at + arc / 2, kk = lay.k[((Math.round(c.at / lay.ds) % lay.n) + lay.n) % lay.n], inside = kk >= 0 ? 1 : -1;
      const ki = new THREE.Mesh(ribbon(lay, s0, s1, inside * hw, inside * (hw + 1.3), 0.03, 6), kM); ki.receiveShadow = true; world.add(ki);
      const ko = new THREE.Mesh(ribbon(lay, c.at, s1 + 30, -inside * hw, -inside * (hw + 1.3), 0.03, 6), kM); world.add(ko);
      if (c.vMin < 200) { const gv = new THREE.Mesh(ribbon(lay, c.at - arc * 0.2, s1 + 60, -inside * (hw + 2.2), -inside * (hw + 26), 0.002, 20), gM); gv.receiveShadow = true; gv.userData.irT = 25; world.add(gv); }
      if (c.brakeDist > 40) for (const [d, t] of [[150, '150'], [100, '100'], [50, '50']]) {
        const s = c.brakeStart + c.brakeDist - d - (c.vEntry > 70 ? 40 : 10); if (s < c.brakeStart - 60) continue;
        const p = lay.at(s), side = -inside, nx = -Math.sin(p.h), ny = Math.cos(p.h);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35), new THREE.MeshStandardMaterial({ map: boardTex(t), roughness: 0.6, side: THREE.DoubleSide }));
        b.position.set(p.x + nx * side * (hw + 3.4), 1.0, -(p.y + ny * side * (hw + 3.4))); b.rotation.y = p.h - Math.PI / 2; world.add(b);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4), lineM); post.position.set(b.position.x, 0.2, b.position.z); world.add(post);
      }
    }
    // barrier walls and catch fencing
    const wallM = new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d8dbe0' : '#b8282c'; x.fillRect(i * w / 8, 0, w / 8, h); } x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, h * 0.8, w, h * 0.2); }, true), roughness: 0.7 });
    for (const sgn of [-1, 1]) world.add(wallRibbon(lay, sgn * (hw + 12), 1.0, wallM));
    // trees and grandstands
    scatterTrees(lay, hw, track.id);
    const gs = grandstand(); const p0 = lay.at(L - 420), nx = -Math.sin(p0.h), ny = Math.cos(p0.h); gs.position.set(p0.x + nx * (hw + 34), 0, -(p0.y + ny * (hw + 34))); gs.rotation.y = p0.h + Math.PI; world.add(gs);
    const pit = pitBuilding(); const p1 = lay.at(L - 150); pit.position.set(p1.x - Math.sin(p1.h) * -(hw + 30), 0, -(p1.y + Math.cos(p1.h) * -(hw + 30))); pit.rotation.y = p1.h; world.add(pit);
    if (night) floodlights(lay, hw);
  }
  function wallRibbon(lay, off, h, m) {
    const pos = [], uv = [], idx = []; let k = 0, d = 0, prev = null;
    for (let s = 0; s <= lay.L; s += 6) { const p = lay.at(s), nx = -Math.sin(p.h), ny = Math.cos(p.h); if (prev) d += Math.hypot(p.x - prev.x, p.y - prev.y); prev = p; const X = p.x + nx * off, Z = -(p.y + ny * off); pos.push(X, 0, Z, X, h, Z); uv.push(d / 8, 0, d / 8, 1); if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } k++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const mm = m.clone(); mm.side = THREE.DoubleSide; const o = new THREE.Mesh(g, mm); o.userData.irT = 22; return o;
  }
  function scatterTrees(lay, hw, seed) {
    const r = rnd(seed.length * 131 + 7), N = Math.min(2600, Math.round(lay.L / 6)), pts = [];
    const samp = []; for (let s = 0; s < lay.L; s += 15) samp.push(lay.at(s));
    for (let i = 0; i < N * 3 && pts.length < N; i++) {
      const s = r() * lay.L, p = lay.at(s), side = r() < 0.5 ? -1 : 1, off = hw + 24 + r() * r() * 160, nx = -Math.sin(p.h), ny = Math.cos(p.h);
      const x = p.x + nx * side * off, y = p.y + ny * side * off;
      let ok = true; for (const q of samp) if ((q.x - x) ** 2 + (q.y - y) ** 2 < (hw + 20) ** 2) { ok = false; break; }
      if (ok) pts.push([x, y, 0.7 + r() * 0.8, r()]);
    }
    const trunkG = new THREE.CylinderGeometry(0.16, 0.3, 3.4, 7); trunkG.translate(0, 1.7, 0);
    // broadleaf crown: a smooth sphere pushed out by layered noise so it reads as foliage clumps, not a faceted ball
    const crown2 = new THREE.IcosahedronGeometry(2.7, 4), pa = crown2.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); const n = v.clone().normalize();
      const d = 1 + 0.16 * Math.sin(n.x * 5.1 + n.y * 3.3) * Math.cos(n.z * 4.7) + 0.09 * Math.sin(n.x * 11 + n.z * 9.4 + n.y * 7) + 0.05 * Math.sin(n.y * 19 + n.x * 17);
      v.copy(n).multiplyScalar(2.7 * d); v.y *= 0.82; pa.setXYZ(i, v.x, v.y, v.z); }
    crown2.computeVertexNormals(); crown2.translate(0, 5.6, 0);
    // conifer: three stacked, slightly drooping tiers
    const tiers = [[2.4, 3.2, 3.6], [1.9, 2.8, 5.4], [1.3, 2.6, 7.2]].map(([r, h, y]) => { const g = new THREE.ConeGeometry(r, h, 14, 2); const p2 = g.attributes.position; for (let i = 0; i < p2.count; i++) { const yy = p2.getY(i); if (yy < -h / 2 + 0.01) p2.setY(i, yy - 0.25 * Math.sin(Math.atan2(p2.getZ(i), p2.getX(i)) * 7) ** 2); } g.computeVertexNormals(); g.translate(0, y, 0); return g; });
    const crownG = mergeGeometries(tiers);
    const tm = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }), pts.length);
    const cm = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), pts.length);
    const cm2 = new THREE.InstancedMesh(crown2, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), pts.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    pts.forEach(([x, y, s, k], i) => { ps.set(x, 0, -y); sc.set(s, s * (0.8 + k * 0.5), s); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), k * 6); m4.compose(ps, q, sc); tm.setMatrixAt(i, m4);
      col.setHSL(0.24 + (k * 7.3 % 1) * 0.08, 0.32 + (k * 3.1 % 1) * 0.18, 0.16 + (k * 5.7 % 1) * 0.1); cm.setColorAt(i, col); cm2.setColorAt(i, col);
      if (k < 0.4) { cm.setMatrixAt(i, m4); cm2.setMatrixAt(i, hide); } else { cm2.setMatrixAt(i, m4); cm.setMatrixAt(i, hide); } });
    for (const o of [tm, cm, cm2]) { o.castShadow = false; o.receiveShadow = true; o.userData.irT = 18; world.add(o); }
  }
  function grandstand() {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.8 }), seat = new THREE.MeshStandardMaterial({ color: 0x24508f, roughness: 0.7 });
    for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(120, 0.6, 1.2), i % 2 ? m : seat); b.position.set(0, 0.6 + i * 0.75, 4 + i * 1.2); g.add(b); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(124, 0.4, 16), new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.5, metalness: 0.4 })); roof.position.set(0, 12, 10); roof.rotation.x = -0.08; g.add(roof);
    for (let i = -6; i <= 6; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.4, 12, 0.4), m); c.position.set(i * 10, 6, 17); g.add(c); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.irT = 24; } }); return g;
  }
  function pitBuilding() {
    const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(260, 9, 18), new THREE.MeshStandardMaterial({ color: 0xe8eaec, roughness: 0.6 })); b.position.set(0, 4.5, 9); g.add(b);
    const win = new THREE.Mesh(new THREE.BoxGeometry(258, 2.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.1, metalness: 0.6, emissive: 0x88aacc, emissiveIntensity: night ? 1.2 : 0 })); win.position.set(0, 6.6, -0.05); g.add(win);
    for (let i = -12; i <= 12; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(8, 4.5, 0.2), new THREE.MeshStandardMaterial({ color: 0x30353c, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: night ? 0.35 : 0 })); d.position.set(i * 10.5, 2.25, -0.06); g.add(d); }
    g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.userData.irT = 24; } }); return g;
  }
  function floodlights(lay, hw) {
    const n = Math.floor(lay.L / 70), poleG = new THREE.CylinderGeometry(0.12, 0.16, 14, 6), headG = new THREE.BoxGeometry(2.2, 0.6, 0.5);
    const pm = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x555b62, metalness: 0.7, roughness: 0.4 }), n);
    const hm = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 4 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) { const p = lay.at(i * 70), side = i % 2 ? 1 : -1, nx = -Math.sin(p.h), ny = Math.cos(p.h); const x = p.x + nx * side * (hw + 9), z = -(p.y + ny * side * (hw + 9)); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.h); m4.compose(new THREE.Vector3(x, 7, z), q, one); pm.setMatrixAt(i, m4); m4.compose(new THREE.Vector3(x, 14, z), q, one); hm.setMatrixAt(i, m4); }
    pm.userData.irT = 20; hm.userData.irT = 90; world.add(pm, hm);
  }
  /* test straight: a 4 km runway the car drives along; the world wraps every 4 km */
  function buildStraight() {
    clearWorld(); const L = 4000; lay = { L, ds: 2, n: 2000, k: new Float64Array(2000), at: s => ({ x: (((s % L) + L) % L) - L / 2, y: 0, h: 0 }) };
    const hw = 9, rg = new THREE.PlaneGeometry(L + 400, hw * 2); const uvA = rg.attributes.uv.array; for (let i = 0; i < uvA.length; i += 2) { uvA[i] *= (L + 400) / 14; uvA[i + 1] *= hw * 2 / 14; }
    const road = new THREE.Mesh(rg, asphalt); road.rotation.x = -Math.PI / 2; road.receiveShadow = true; road.userData.irT = 32; world.add(road);
    const lineM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6 });
    for (const z of [-hw + 0.4, hw - 0.4]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(L + 400, 0.2), lineM); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.01, z); world.add(l); }
    for (let x = -L / 2; x < L / 2; x += 24) { const d = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.16), lineM); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.01, 0); world.add(d); }
    const coneM = new THREE.MeshStandardMaterial({ color: 0xff5a14, roughness: 0.6 });
    for (let x = -L / 2; x < L / 2; x += 50) for (const z of [-hw - 1.2, hw + 1.2]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 12), coneM); c.position.set(x, 0.35, z); c.castShadow = true; world.add(c); }
    for (let x = -L / 2; x < L / 2; x += 100) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35), new THREE.MeshStandardMaterial({ map: boardTex(String(((x + L / 2) / 100 | 0) * 100 % 1000 || 'S')), side: THREE.DoubleSide })); b.position.set(x, 1, -hw - 4); world.add(b); }
    const pseudo = { L, ds: 2, n: 2000, k: new Float64Array(2000), at: s => ({ x: (((s % L) + L) % L) - L / 2, y: 0, h: 0 }) };
    scatterTrees(pseudo, hw + 6, 'straight');
    const gs = grandstand(); gs.position.set(0, 0, hw + 30); world.add(gs);
  }

  /* ============================================================ BRAKE STUDIO SCENE */
  const studioBg = canvasTex(1024, 640, (x, w, h) => { const g = x.createRadialGradient(w * 0.45, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.75); g.addColorStop(0, '#1a2029'); g.addColorStop(0.55, '#0d1116'); g.addColorStop(1, '#06080b'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const sB = new THREE.Scene(); sB.background = studioBg; sB.environment = roomB;
  const camB = new THREE.PerspectiveCamera(26, 1.5, 0.01, 50); camB.position.set(1.12, 0.36, 1.78);
  const ctrlB = new OrbitControls(camB, pip); ctrlB.enableDamping = true; ctrlB.dampingFactor = 0.06; ctrlB.target.set(0, 0.0, 0); ctrlB.minDistance = 0.45; ctrlB.maxDistance = 2.4; ctrlB.enablePan = false; ctrlB.rotateSpeed = 0.6;
  // slow drift around the front of the brake while nobody is dragging it
  let idleT = 0, userB = false; ctrlB.addEventListener('start', () => { userB = true; }); ctrlB.addEventListener('end', () => { userB = false; idleT = 0; });
  const sph = new THREE.Spherical().setFromVector3(camB.position.clone().sub(ctrlB.target)); let theta0 = sph.theta, phi0 = sph.phi;
  // heat halo behind the disc and a spark emitter at the pads
  const haloTex = canvasTex(256, 256, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  function makeFx(parentScene) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xff5a10, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); halo.userData.keepIR = true;
    const NS = 220, pos = new Float32Array(NS * 3), vel = new Float32Array(NS * 3), life = new Float32Array(NS), col = new Float32Array(NS * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.006, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: haloTex })); pts.frustumCulled = false; parentScene.add(pts);
    let head = 0, acc = 0;
    return { halo, pts,
      step(br, d, sim, o, dt) {
        const g = clamp((d.Tmax - 500) / 600, 0, 1);
        halo.material.opacity = thermal ? 0 : Math.pow(g, 1.4) * 0.85; halo.material.color.setHSL(0.03 + g * 0.07, 1, 0.5 + g * 0.1);
        // hot pads under heavy braking shed glowing particles that fly off with the disc rotation
        const rate = !thermal && o.playing && sim.b > 0.15 && d.Tmax > 600 ? clamp(d.qin / 1e6 * 220, 0, 380) : 0; acc += rate * dt * Math.min(o.ts, 1);
        const pp = br.anchors.pad.getWorldPosition(new THREE.Vector3()), cen = br.root.getWorldPosition(new THREE.Vector3());
        const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(br.root.getWorldQuaternion(new THREE.Quaternion()));
        const tan = new THREE.Vector3().crossVectors(axis, pp.clone().sub(cen)).normalize().multiplyScalar(-1);
        while (acc >= 1) { acc--; const i = head++ % NS; pos.set([pp.x, pp.y, pp.z], i * 3); const sp = 0.6 + Math.random() * 1.4; vel.set([tan.x * sp + (Math.random() - .5) * .4, tan.y * sp + (Math.random() - .3) * .4, tan.z * sp + Math.random() * .5], i * 3); life[i] = 0.35 + Math.random() * 0.5; }
        const sdt = dt * Math.min(o.ts, 1);
        for (let i = 0; i < NS; i++) { if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; } life[i] -= sdt; vel[i * 3 + 1] -= 3.5 * sdt; for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * sdt; const f = clamp(life[i] / 0.6, 0, 1); col[i * 3] = 1.6 * f; col[i * 3 + 1] = 0.75 * f * f; col[i * 3 + 2] = 0.2 * f * f * f; }
        geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
        return g;
      } };
  }
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 2, 1.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6 }); sB.add(key);
  const rim = new THREE.DirectionalLight(0x9fd4ff, 1.1); rim.position.set(-1.5, 0.6, -1.4); sB.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), new THREE.MeshStandardMaterial({ map: studioFloor(), roughness: 0.6, metalness: 0.2, transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.29; floor.receiveShadow = true; floor.userData.irT = 22; sB.add(floor);
  const glowL = new THREE.PointLight(0xff6a1a, 0, 1.2, 1.6); sB.add(glowL);
  const compB = mkComposer(rB, sB, camB, { s: 0.6, r: 0.5, t: 0.92 });
  let studio = null, studioB = null, fxA = makeFx(sB), fxB = makeFx(sB), specB = null;
  loadHDR('studio', pmB).then(h => { if (h) { sB.environment = h.env; sB.environmentIntensity = 0.9; } });

  /* ============================================================ IR camera */
  const irSaved = new Map();
  function applyIR(sc, on, amb) {
    sc.traverse(o => {
      if (!o.isMesh || o.userData.keepIR) return;
      if (on) { if (!irSaved.has(o)) irSaved.set(o, o.material); const T = o.userData.irT ?? (o.parent?.name === 'car' || o.parent?.parent?.name === 'car' ? 42 : amb + 6); o.material = new THREE.MeshBasicMaterial({ color: irColor(T), fog: false }); }
      else if (irSaved.has(o)) { o.material.dispose?.(); o.material = irSaved.get(o); irSaved.delete(o); }
    });
  }
  function markKeep(obj) { obj.traverse(o => { if (o.isMesh) o.userData.keepIR = true; }); }

  /* ============================================================ sizing */
  function resize() {
    for (const [r, c, cmp, cm] of [[rT, main, comp, cam], [rB, pip, compB, camB]]) {
      const w = c.clientWidth || 1, h = c.clientHeight || 1; r.setSize(w, h, false); cmp.c.setSize(w, h); cm.aspect = w / h;
      if (cm === camB) { if (w > 700 && !specB) cm.setViewOffset(w, h, -w * 0.07, -h * 0.02, w, h); else cm.clearViewOffset(); }
      cm.updateProjectionMatrix();
    }
  }
  new ResizeObserver(resize).observe(main); new ResizeObserver(resize).observe(pip); resize();

  /* ============================================================ API */
  let pendingCar = 0, lastRun = null;
  const api = {
    resize,
    async setCar(car) {
      carSpec = car; const my = ++pendingCar; onStatus?.(car.body === 'gt' || car.body === 'gtr' ? 'Loading car model' : 'Building car');
      const o = await buildCar(car, rT, brakeSpec || { mat: car.mat, D: car.D, t: car.t });
      if (my !== pendingCar) { o.dispose(); return; }
      if (carObj) { scene.remove(carObj.root); carObj.dispose(); }
      carObj = o; scene.add(o.root);
      { const sz = new THREE.Box3().setFromObject(o.root).getSize(new THREE.Vector3()); api._dim = { L: sz.z, W: sz.x, H: sz.y }; } for (const w of o.wheels) markKeep(w.brake.root);
      o.root.traverse(m => { if (m.isMesh && m.userData.irT == null) m.userData.irT = m.material?.color?.getHex?.() === 0x141414 ? 75 : 38; });
      if (thermal) applyIR(scene, true, 20);
      camInit = false;
    },
    setRun(sim, track, m) {
      mode = m; const key = (track ? track.id : 'straight') + (track?.night ? 'n' : '');
      night = !!track?.night;
      if (key !== lastRun) { lastRun = key; if (track) buildTrack(track, sim.P); else buildStraight(); if (thermal) applyIR(scene, true, sim.env.amb); }
      // sky and light for day or night
      loadHDR(night ? 'night' : 'day', pmT).then(h => { if (!h || lastRun !== key) return; scene.background = thermal ? new THREE.Color(0x06071a) : h.bg; scene.environment = h.env; scene.backgroundIntensity = night ? 0.35 : 1; scene.environmentIntensity = night ? 0.25 : 1; });
      sun.intensity = night ? 0.12 : 2.6; hemi.intensity = night ? 0.25 : 0.5; follow.intensity = night ? 220 : 0;
      scene.fog.color.set(night ? 0x0a0e18 : 0xb8c6d4); scene.fog.near = night ? 120 : 220; scene.fog.far = night ? 1400 : 2600;
      rT.toneMappingExposure = night ? 1.05 : 1; camInit = false;
    },
    /* spec: the main brake. cmp: optional comparison brake shown beside it at true relative size */
    setBrake(spec, cmp = null) {
      const sig = o => o ? `${o.mat}|${o.D}|${o.t}` : '-';
      if (studio && sig(spec) === sig(brakeSpec) && sig(cmp) === sig(specB)) return;
      const carChanged = !brakeSpec || sig(spec) !== sig(brakeSpec);
      brakeSpec = spec; specB = cmp;
      for (const st of [studio, studioB]) if (st) { sB.remove(st.root); st.root.traverse(o => o.geometry && o.geometry.dispose()); }
      const make = sp => { const caliper = sp.mat === 'ccm' ? 0xe3b51c : sp.mat === 'cc' ? 0x2b3036 : 0xb8322c;
        const b = buildBrake({ D: sp.D, t: sp.t, mat: sp.mat, detail: 'high', caliper, calAngle: Math.PI * 0.62, pistons: sp.D >= 380 ? 6 : 4, logo: 'CBL', logoSub: sp.mat === 'cc' ? 'C/C RACING' : sp.mat === 'ccm' ? 'C/SiC' : 'MONOBLOCK' }, rB);
        b.root.rotation.y = -0.15; sB.add(b.root); markKeep(b.root); return b; };
      studio = make(spec); studioB = cmp ? make(cmp) : null;
      // one scale for both so a bigger disc really looks bigger
      const Dm = Math.max(spec.D, cmp ? cmp.D : 0), sc = Math.min(1.5, 0.42 / (Dm / 1000));
      studio.root.scale.setScalar(sc); floor.position.y = -0.24 * sc * Dm / spec.D * (spec.D / Dm) - 0.05;
      fxA.halo.position.set(0, 0, -0.03); fxA.halo.scale.setScalar(spec.D / 1000 * 2.2); studio.root.add(fxA.halo);
      if (studioB) { studioB.root.scale.setScalar(sc); fxB.halo.position.set(0, 0, -0.03); fxB.halo.scale.setScalar(cmp.D / 1000 * 2.2); studioB.root.add(fxB.halo); }
      const sep = cmp ? 0.33 : 0; studio.root.position.x = -sep; if (studioB) studioB.root.position.x = sep;
      // camera: straight-on three-quarter view, pulled back to frame two brakes
      camB.position.set(cmp ? 0.55 : 1.12, cmp ? 0.34 : 0.36, cmp ? 2.55 : 1.78); ctrlB.target.set(0, 0, 0); ctrlB.maxDistance = cmp ? 3.6 : 2.4;
      const sp2 = new THREE.Spherical().setFromVector3(camB.position.clone()); theta0 = sp2.theta; phi0 = sp2.phi;
      resize();
      if (thermal) applyIR(sB, true, 20);
      if (carSpec && carChanged) api.setCar(carSpec);
    },
    setCam(m) { camMode = m; ctrl.enabled = m === 'orbit'; camInit = false; },
    setThermal(on) {
      thermal = on; applyIR(scene, on, 20); applyIR(sB, on, 20);
      scene.background = on ? new THREE.Color(0x06071a) : scene.background; sB.background = on ? new THREE.Color(0x05060f) : studioBg;
      if (!on) loadHDR(night ? 'night' : 'day', pmT).then(h => { if (!thermal) scene.background = h ? h.bg : new THREE.Color(0x9fb6cc); });
      comp.b.strength = on ? 0.25 : 0.45; scene.fog.color.set(on ? 0x06071a : night ? 0x0a0e18 : 0xb8c6d4);
    },
    /* screen positions (CSS px in the brake canvas) of the labelled parts of the studio brake */
    anchors(which = 'A') {
      const st = which === 'B' ? studioB : studio;
      if (!st) return null; const w = pip.clientWidth, h = pip.clientHeight, out = {}, v = new THREE.Vector3();
      for (const [k, a] of Object.entries(st.anchors)) { a.getWorldPosition(v); v.project(camB); out[k] = { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, ok: v.z < 1 }; }
      return out;
    },
    brakeCanvas: () => pip,
    snapshot() { compB.c.render(0); return pip.toDataURL('image/png'); },
    swap() {
      const a = main.parentElement, b = pip.parentElement, an = main.nextSibling;
      b.insertBefore(main, b.firstChild); a.insertBefore(pip, an);
      main.classList.toggle('cv-main'); pip.classList.toggle('cv-main');
      requestAnimationFrame(resize);
    },
    render(sim, dt, o) {
      if (!lay) return;
      const d = sim.A, R = sim.R;
      // car placement along the track
      if (carObj) {
        const s = sim.s, p = lay.at(s), h = p.h;
        if (api._lastP && Math.hypot(p.x - api._lastP.x, p.y - api._lastP.y) > 100) { camInit = false; api._lastCp = null; } api._lastP = p;
        carObj.root.position.set(p.x, 0, -p.y); carObj.root.rotation.y = h - Math.PI / 2;
        // body motion: dive under braking, squat under power, roll away from the corner (softer on road cars)
        const soft = carSpec && ['f1', 'proto'].includes(carSpec.body) ? 0.35 : carSpec?.cls === 'gt3' ? 0.6 : 1;
        const latG = clamp(sim.v * sim.v * (p.k || 0) / 9.81, -4, 4), lonG = clamp(-sim.acc / 9.81, -1.5, 6);
        const k1 = 1 - Math.exp(-dt * 6); api._pitch = (api._pitch || 0) + (lonG * 0.006 * soft - (api._pitch || 0)) * k1; api._roll = (api._roll || 0) + (-latG * 0.022 * soft - (api._roll || 0)) * k1;
        carObj.body.rotation.x = -api._pitch; carObj.body.rotation.z = api._roll;
        // steering from path curvature (Ackermann angle, exaggerated a little so it reads on screen)
        const wb = carSpec?.body === 'f1' ? 3.6 : 2.8, st = clamp(Math.atan(wb * (p.k || 0)) * 1.6, -0.5, 0.5);
        api._steer = (api._steer || 0) + (st - (api._steer || 0)) * (1 - Math.exp(-dt * 10)); carObj.steer(api._steer);
        const da = o.omega * dt * Math.min(o.ts, 1) * (o.playing ? 1 : 0); carObj.spinWheels(da > 0.5 ? 0.5 + Math.random() * 0.4 : da);
        for (const w of carObj.wheels) w.brake.update(w.front ? d : R, o.omega, thermal);
        carObj.setBrakeLight(sim.b > 0.03 ? 1 : 0);
        // camera
        if (!camInit || api._hs == null || dt > 0.05) api._hs = h; else { let dh = h - api._hs; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); api._hs += dh * (1 - Math.exp(-dt * 4)); }
        const hs = api._hs, fwd = new THREE.Vector3(Math.cos(hs), 0, -Math.sin(hs)), left = new THREE.Vector3(-Math.sin(hs), 0, -Math.cos(hs)), cp = carObj.root.position;
        let pos, look; const k = camInit ? 1 - Math.exp(-dt * 6) : 1;
        switch (camMode) {
          case 'side': pos = cp.clone().addScaledVector(left, Math.max(7.5, (api._dim?.L || 5) * 1.45)).addScaledVector(fwd, 1.2).setY(1.3); look = cp.clone().setY(0.6); break;
          case 'low': pos = cp.clone().addScaledVector(fwd, 7).addScaledVector(left, 3.2).setY(0.45); look = cp.clone().setY(0.55); break;
          case 'wheel': { const wpos = carObj.wheels[0].brake.root.getWorldPosition(new THREE.Vector3()); pos = wpos.clone().addScaledVector(left, 1.35 + Math.max(0, (api._dim?.W || 2) - 2) * 0.5).addScaledVector(fwd, -0.35).setY(0.55); look = wpos; break; }
          case 'top': pos = cp.clone().addScaledVector(fwd, -6).setY(26); look = cp.clone().addScaledVector(fwd, 8); break;
          case 'orbit': ctrl.target.lerp(cp.clone().setY(0.6), camInit ? 0.3 : 1); if (!camInit) { cam.position.copy(cp).add(new THREE.Vector3(5, 2.5, 5)); camInit = true; } { const delta = cp.clone().sub(api._lastCp || cp); cam.position.add(delta); api._lastCp = cp.clone(); } ctrl.update(); break;
          default: { const D = api._dim || { L: 5, W: 2, H: 1.2 }; pos = cp.clone().addScaledVector(fwd, -(D.L / 2 + 2.4 + D.H * 1.1)).setY(D.H * 1.2 + 0.55); look = cp.clone().addScaledVector(fwd, 3.5).setY(D.H * 0.55 + 0.1); }
        }
        if (camMode !== 'orbit') {
          // smooth the camera offset relative to the car (not its world position), so it never trails behind at speed
          const offT = pos.clone().sub(cp), lookT = look.clone().sub(cp);
          if (!camInit || !api._off) { api._off = offT; api._lookOff = lookT; }
          else { const kc = dt > 0.05 ? 1 : 1 - Math.exp(-dt * 3.5); api._off.lerp(offT, kc); api._lookOff.lerp(lookT, kc); }
          camPos.copy(cp).add(api._off); camLook.copy(cp).add(api._lookOff);
          cam.position.copy(camPos); cam.lookAt(camLook); camInit = true; api._lastCp = cp.clone();
        }
        const fov = camMode === 'wheel' ? 38 : 42 + clamp(sim.v / 90, 0, 1) * 8; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * 0.08; cam.updateProjectionMatrix(); }
        sun.position.copy(cp).add(new THREE.Vector3(30, 60, 20)); sun.target.position.copy(cp);
        follow.position.copy(cp).add(new THREE.Vector3(0, 26, 0)); follow.target.position.copy(cp);
      }
      comp.c.render(dt);
      // brake studio: the main brake, and the comparison brake beside it when one is chosen
      if (studio) {
        const spin = o.omega * dt * Math.min(o.ts, 1) * (o.playing ? 1 : 0), sp = spin > 0.45 ? 0.45 + Math.random() * 0.35 : spin;
        studio.spin.rotation.z -= sp; studio.update(d, o.omega, thermal);
        const g = fxA.step(studio, d, sim, o, dt); fxA.halo.visible = true;
        let gB = 0;
        if (studioB && sim.B) { studioB.spin.rotation.z -= sp; studioB.update(sim.B, o.omega, thermal); gB = fxB.step(studioB, sim.B, sim, o, dt); }
        const gm = Math.max(g, gB); glowL.intensity = thermal ? 0 : gm * gm * 6; glowL.position.set(studioB && gB > g ? 0.33 : studioB ? -0.33 : 0.15, 0.05, 0.25);
        if (!userB) { idleT += dt; const sp2 = new THREE.Spherical().setFromVector3(camB.position.clone().sub(ctrlB.target)); const k2 = clamp(idleT / 3, 0, 1) * 0.02; sp2.theta += ((theta0 + Math.sin(performance.now() / 9000) * 0.42) - sp2.theta) * k2; sp2.phi += (phi0 - sp2.phi) * k2; camB.position.copy(ctrlB.target).add(new THREE.Vector3().setFromSpherical(sp2)); }
        ctrlB.update();
        compB.c.render(dt);
      }
    }
  };
  // warm the GLB download while the rest of the page settles
  loadFerrari().catch(() => {});
  onStatus?.('Ready');
  return api;
}
