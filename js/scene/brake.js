/* Procedural brake corner: ventilated/drilled disc with vanes, floating bell with bobbins, monoblock caliper with
   pistons, pads with backing plates, pad pin, bleed nipples, brake line and hub. Units are metres.
   The disc faces use a shader that reads the live radial temperature field and adds incandescent glow
   (or an infrared false-colour map in IR camera mode). */
import * as THREE from 'three';

const texCache = new Map();
function seeded(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* ---------------------------------------------------------------- procedural surface textures */
function discTextures(pattern, riFrac, renderer) {
  const key = pattern + riFrac.toFixed(2); if (texCache.has(key)) return texCache.get(key);
  const S = 1024, c = S / 2, R = S / 2, Ri = R * riFrac, rnd = seeded(pattern.length * 97 + 3);
  const col = mkCanvas(S, S), bump = mkCanvas(S, S), rough = mkCanvas(S, S);
  const x = col.getContext('2d'), b = bump.getContext('2d'), r = rough.getContext('2d');
  const base = { iron: '#7a7f85', ccm: '#3b3e43', cc: '#232427' }[pattern];
  x.fillStyle = base; x.fillRect(0, 0, S, S); b.fillStyle = '#808080'; b.fillRect(0, 0, S, S); r.fillStyle = '#999'; r.fillRect(0, 0, S, S);
  const band = (ctx, r0, r1, style) => { ctx.beginPath(); ctx.arc(c, c, r1, 0, 7); ctx.arc(c, c, r0, 0, 7, true); ctx.fillStyle = style; ctx.fill(); };
  const p0 = Ri + (R - Ri) * 0.12, p1 = R - (R - Ri) * 0.02;
  if (pattern === 'iron') {
    // machined finish: fine concentric grooves, polished pad track, faint heat tint
    for (let rr = Ri; rr < R; rr += 0.9) { const v = 110 + (rnd() * 40 | 0); x.strokeStyle = `rgba(${v},${v + 4},${v + 10},0.35)`; x.lineWidth = 0.6; x.beginPath(); x.arc(c, c, rr, 0, 7); x.stroke(); }
    band(x, p0, p1, 'rgba(200,205,212,0.16)');
    const tint = x.createRadialGradient(c, c, p0, c, c, p1); tint.addColorStop(0, 'rgba(70,90,160,0.0)'); tint.addColorStop(0.35, 'rgba(90,80,150,0.10)'); tint.addColorStop(0.6, 'rgba(160,120,60,0.10)'); tint.addColorStop(1, 'rgba(0,0,0,0)');
    band(x, p0, p1, tint);
    band(r, p0, p1, '#555');
    // curved slots ("J-hooks")
    for (let i = 0; i < 24; i++) { const a = i * Math.PI * 2 / 24; for (const ctx of [x, b]) { ctx.save(); ctx.translate(c, c); ctx.rotate(a); ctx.beginPath(); ctx.arc(R * 0.18, 0, (R - Ri) * 0.62, -0.5, 0.55); ctx.lineWidth = S * 0.006; ctx.strokeStyle = ctx === x ? 'rgba(20,22,25,0.9)' : '#202020'; ctx.stroke(); ctx.restore(); } }
  } else if (pattern === 'ccm') {
    // chopped carbon fibre in SiC: short dark streaks, bright silicon flecks, friction-layer sheen
    for (let i = 0; i < 26000; i++) { const a = rnd() * 7, rr = Ri + rnd() * (R - Ri), px = c + Math.cos(a) * rr, py = c + Math.sin(a) * rr; const v = rnd();
      x.fillStyle = v < 0.5 ? `rgba(255,255,255,${rnd() * 0.07})` : `rgba(0,0,0,${rnd() * 0.15})`; x.fillRect(px, py, 1.4, 1.4); }
    for (let i = 0; i < 2600; i++) { const a = rnd() * 7, rr = Ri + rnd() * (R - Ri), px = c + Math.cos(a) * rr, py = c + Math.sin(a) * rr, ang = rnd() * Math.PI, L = 4 + rnd() * 12;
      x.strokeStyle = `rgba(${rnd() < 0.5 ? '18,19,22' : '90,94,100'},${0.25 + rnd() * 0.35})`; x.lineWidth = 1 + rnd() * 1.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * L, py + Math.sin(ang) * L); x.stroke();
      b.strokeStyle = `rgba(${rnd() < 0.5 ? '100,100,100' : '160,160,160'},0.5)`; b.lineWidth = 1.2; b.beginPath(); b.moveTo(px, py); b.lineTo(px + Math.cos(ang) * L, py + Math.sin(ang) * L); b.stroke(); }
    for (let i = 0; i < 900; i++) { const a = rnd() * 7, rr = Ri + rnd() * (R - Ri); x.fillStyle = `rgba(200,206,214,${0.2 + rnd() * 0.4})`; x.fillRect(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1.5, 1.5); }
    band(x, p0, p1, 'rgba(140,146,154,0.07)'); band(r, p0, p1, '#6a6a6a');
    for (let rr = p0; rr < p1; rr += 3 + rnd() * 6) { x.strokeStyle = `rgba(160,166,175,${rnd() * 0.06})`; x.lineWidth = 1; x.beginPath(); x.arc(c, c, rr, 0, 7); x.stroke(); }
  } else {
    // carbon-carbon: matte, faint concentric layering, transfer film in the pad track
    for (let rr = Ri; rr < R; rr += 2) { x.strokeStyle = `rgba(255,255,255,${rnd() * 0.025})`; x.lineWidth = 1; x.beginPath(); x.arc(c, c, rr, 0, 7); x.stroke(); }
    for (let i = 0; i < 12000; i++) { const a = rnd() * 7, rr = Ri + rnd() * (R - Ri); x.fillStyle = `rgba(255,255,255,${rnd() * 0.035})`; x.fillRect(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1, 1); }
    band(x, p0, p1, 'rgba(60,62,68,0.25)'); band(r, p0, p1, '#888');
  }
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8; return t; };
  const out = { map: mk(col, true), bump: mk(bump, false), rough: mk(rough, false) };
  texCache.set(key, out); return out;
}
function rimHolesTexture(rows, per) {
  const key = `rim${rows}x${per}`; if (texCache.has(key)) return texCache.get(key);
  const W = 4096, H = 128, cv = mkCanvas(W, H), x = cv.getContext('2d');
  x.fillStyle = '#26272b'; x.fillRect(0, 0, W, H);
  for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) { const px = (i + (j % 2) * 0.5) / per * W, py = (j + 0.5) / rows * H; x.fillStyle = '#060607'; x.beginPath(); x.ellipse(px, py, 3.6, 3.8, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 1; x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  texCache.set(key, t); return t;
}
function logoTexture(text, sub) {
  const key = 'logo' + text + sub; if (texCache.has(key)) return texCache.get(key);
  const cv = mkCanvas(512, 128), x = cv.getContext('2d'); x.clearRect(0, 0, 512, 128);
  x.fillStyle = 'rgba(255,255,255,0.92)'; x.font = '700 64px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 56);
  x.font = '500 22px "JetBrains Mono", monospace'; x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillText(sub, 256, 104);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
}

/* ---------------------------------------------------------------- temperature shader patch */
const GLSL_FUN = /* glsl */`
uniform sampler2D uTemp; uniform float uRi; uniform float uRo; uniform float uThermal; uniform float uGlow; uniform float uSpinBlur;
varying vec3 vLocalP;
vec3 bbColor(float tC){ float t = clamp((tC-480.)/760., 0., 1.);
  vec3 c = mix(vec3(.32,.015,.0), vec3(.95,.16,.02), smoothstep(0.,.33,t)); c = mix(c, vec3(1.,.48,.11), smoothstep(.33,.66,t)); c = mix(c, vec3(1.,.84,.58), smoothstep(.66,1.,t)); return c; }
float bbI(float tC){ return pow(clamp((tC-500.)/720., 0., 1.), 2.4); }
vec3 irRamp(float tC){ float t = clamp(tC/1200., 0., 1.);
  vec3 c = mix(vec3(.04,.05,.17), vec3(.29,.06,.54), smoothstep(0.,.2,t)); c = mix(c, vec3(.68,.16,.49), smoothstep(.2,.4,t)); c = mix(c, vec3(.94,.40,.18), smoothstep(.4,.6,t)); c = mix(c, vec3(.99,.71,.16), smoothstep(.6,.8,t)); c = mix(c, vec3(.99,.98,.88), smoothstep(.8,1.,t)); return c; }
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
`;
export function patchTempMaterial(mat, uniforms, opts = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocalP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_FUN)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rr = length(vLocalP.xy); float ff = clamp((rr - uRi) / max(uRo - uRi, 1e-4), 0., 1.);
        float Tc = texture2D(uTemp, vec2(ff, .5)).r * 1600.;
        ${opts.edge ? 'Tc *= 0.97;' : ''}
        float ang = atan(vLocalP.y, vLocalP.x);
        Tc *= 1. + (sin(ang * 9. + rr * 140.) * .012 + (hash21(floor(vec2(ang * 40., rr * 600.))) - .5) * .02) * (1. - uSpinBlur);
        if (uThermal > .5) { vec3 ir = irRamp(Tc); diffuseColor.rgb = ir * .06; totalEmissiveRadiance = ir * 1.25; }
        else { totalEmissiveRadiance += bbColor(Tc) * bbI(Tc) * uGlow; }`);
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'temp' + (opts.edge ? 'e' : 'f');
  return mat;
}

/* ---------------------------------------------------------------- geometry helpers */
function annulus(Ro, Ri, holes = []) {
  const s = new THREE.Shape(); s.absarc(0, 0, Ro, 0, Math.PI * 2, false);
  const h0 = new THREE.Path(); h0.absarc(0, 0, Ri, 0, Math.PI * 2, true); s.holes.push(h0);
  for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); }
  return s;
}
function remapPlanarUV(g, R) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5); uv.needsUpdate = true; return g; }
function arcBand(r0, r1, a0, a1) { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath(); return s; }
function ext(shape, depth, bevel = 0, segs = 3, curve = 24) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: curve }); g.translate(0, 0, -depth / 2); return g; }
const cyl = (r, h, seg = 20, r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, h, seg); g.rotateX(Math.PI / 2); return g; };

/* ---------------------------------------------------------------- the kit */
export function buildBrake(o, renderer) {
  const detail = o.detail || 'high', hi = detail === 'high';
  const Ro = o.D / 2000, t = o.t / 1000, riFrac = 0.6, Ri = Ro * riFrac, tp = t * 0.3, tv = t - 2 * tp;
  const pattern = o.mat === 'iron' ? 'iron' : o.mat === 'ccm' ? 'ccm' : 'cc';
  const root = new THREE.Group(); root.name = 'brake';
  const spin = new THREE.Group(); spin.name = 'spin'; root.add(spin);       // rotates with the wheel
  const fixed = new THREE.Group(); fixed.name = 'fixed'; root.add(fixed);    // caliper, pads, upright
  const parts = { root, spin, fixed, Ro, Ri, t };

  // temperature texture shared by both disc faces and the rim
  const tempData = new Uint8Array(64 * 4); const tempTex = new THREE.DataTexture(tempData, 64, 1, THREE.RGBAFormat); tempTex.magFilter = THREE.LinearFilter; tempTex.minFilter = THREE.LinearFilter; tempTex.needsUpdate = true;
  const U = { uTemp: { value: tempTex }, uRi: { value: Ri }, uRo: { value: Ro }, uThermal: { value: 0 }, uGlow: { value: o.glowGain ?? 9 }, uSpinBlur: { value: 0 } };
  parts.uniforms = U; parts.tempTex = tempTex; parts.tempData = tempData;
  const tx = discTextures(pattern, riFrac, renderer);
  const faceMat = patchTempMaterial(new THREE.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: pattern === 'ccm' ? 1.2 : 0.6, roughnessMap: tx.rough, roughness: pattern === 'iron' ? 0.5 : pattern === 'ccm' ? 0.62 : 0.85, metalness: pattern === 'iron' ? 0.75 : 0.15, envMapIntensity: pattern === 'iron' ? 1.1 : 0.7, side: THREE.DoubleSide }), U);
  const edgeMat = patchTempMaterial(new THREE.MeshStandardMaterial({ color: pattern === 'iron' ? 0x6d7278 : pattern === 'ccm' ? 0x35383d : 0x2a2b2f, roughness: 0.7, metalness: pattern === 'iron' ? 0.6 : 0.1, side: THREE.DoubleSide }), U, { edge: true });
  parts.faceMat = faceMat; parts.edgeMat = edgeMat;

  // ---- disc
  const disc = new THREE.Group(); disc.name = 'disc'; spin.add(disc);
  const holes = [];
  if (pattern === 'ccm' && hi) { const arms = 18, per = 3; for (let i = 0; i < arms; i++) for (let j = 0; j < per; j++) { const tt = (j + 0.5) / per, rr = Ri + (Ro - Ri) * (0.2 + tt * 0.62), a = i * Math.PI * 2 / arms + tt * 0.26; holes.push([Math.cos(a) * rr, Math.sin(a) * rr, Ro * 0.022]); } }
  if (pattern === 'cc') {
    const g = remapPlanarUV(ext(annulus(Ro, Ri), t, 0, 1, hi ? 96 : 48), Ro);
    const m = new THREE.Mesh(g, [faceMat, edgeMat]); m.castShadow = true; disc.add(m);
    // 1,400-hole rim: 7 rows × 200 holes
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(Ro * 1.001, Ro * 1.001, t * 0.92, hi ? 128 : 64, 1, true), new THREE.MeshStandardMaterial({ map: rimHolesTexture(7, 200), roughness: 0.85, metalness: 0.05 }));
    rim.material = patchTempMaterial(rim.material, U, { edge: true }); rim.rotation.x = Math.PI / 2; disc.add(rim);
  } else {
    const plateG = remapPlanarUV(ext(annulus(Ro, Ri, holes), tp, hi ? 0.0006 : 0, 2, hi ? 96 : 48), Ro);
    for (const sgn of [1, -1]) { const m = new THREE.Mesh(plateG, [faceMat, edgeMat]); m.position.z = sgn * (tv / 2 + tp / 2); m.castShadow = true; m.receiveShadow = true; disc.add(m); }
    // curved vanes between the plates
    const nV = pattern === 'iron' ? 48 : 40;
    const vs = new THREE.Shape(); const w = (Ro - Ri) * 0.06; const r0 = Ri * 1.02, r1 = Ro * 0.995;
    const curveK = pattern === 'iron' ? 0.0 : 0.35;
    const pts = []; for (let k = 0; k <= 8; k++) { const rr = r0 + (r1 - r0) * k / 8; pts.push([rr, curveK * (rr - r0) * (rr - r0) / (r1 - r0)]); }
    vs.moveTo(pts[0][0], pts[0][1] - w / 2); pts.forEach(p => vs.lineTo(p[0], p[1] - w / 2)); [...pts].reverse().forEach(p => vs.lineTo(p[0], p[1] + w / 2)); vs.closePath();
    const vg = ext(vs, tv, 0, 1, 4);
    const vm = new THREE.InstancedMesh(vg, edgeMat, nV); const mm = new THREE.Matrix4();
    for (let i = 0; i < nV; i++) { mm.makeRotationZ(i * Math.PI * 2 / nV); vm.setMatrixAt(i, mm); } vm.castShadow = true; disc.add(vm);
  }
  // ---- bell (hat) with bobbins
  const bellCol = o.bell ?? (pattern === 'iron' ? 0xb08d3c : 0x2c3036);
  const bellMat = new THREE.MeshPhysicalMaterial({ color: bellCol, metalness: 0.85, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  parts.bellMat = bellMat;
  const rb = Ri * 0.97, depth = t * 1.6 + 0.012, hubR = Ro * 0.29;
  const bellProfile = [[hubR * 0.55, depth / 2 + 0.004], [rb * 0.88, depth / 2 + 0.004], [rb * 0.92, depth / 2], [rb * 0.93, -depth / 2 + 0.006], [rb, -depth / 2 + 0.002], [rb, -depth / 2 - 0.002], [rb * 0.9, -depth / 2 - 0.002], [rb * 0.88, depth / 2 - 0.004], [hubR * 0.55, depth / 2 - 0.002]];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellProfile.map(p => new THREE.Vector2(p[0], p[1])), hi ? 96 : 48), bellMat);
  bell.rotation.x = Math.PI / 2; bell.position.z = t * 0.55; bell.castShadow = true; spin.add(bell);
  // bell face with stud holes and bore
  const faceShape = annulus(rb * 0.9, hubR * 0.55, Array.from({ length: 5 }, (_, i) => { const a = i * Math.PI * 2 / 5 + 0.3; return [Math.cos(a) * hubR * 1.25, Math.sin(a) * hubR * 1.25, Ro * 0.035]; }));
  const bf = new THREE.Mesh(ext(faceShape, 0.006, hi ? 0.001 : 0, 2, 48), bellMat); bf.position.z = t * 0.55 + depth / 2 + 0.003; spin.add(bf);
  // lightening windows on the bell face
  if (hi) { const win = new THREE.Mesh(new THREE.TorusGeometry(rb * 0.72, 0.0015, 6, 96), new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.6 })); win.position.z = bf.position.z + 0.004; spin.add(win); }
  // bobbins (floating mounts)
  if (pattern !== 'iron' || hi) {
    const nb = hi ? 12 : 8, bg = cyl(Ro * 0.022, t * 1.05, 14), chrome = new THREE.MeshStandardMaterial({ color: 0xd7dbe0, metalness: 1, roughness: 0.18 });
    const bm = new THREE.InstancedMesh(bg, chrome, nb); const mm = new THREE.Matrix4();
    for (let i = 0; i < nb; i++) { const a = i * Math.PI * 2 / nb; mm.makeTranslation(Math.cos(a) * Ri * 1.0, Math.sin(a) * Ri * 1.0, 0); bm.setMatrixAt(i, mm); } spin.add(bm);
  }
  // wheel studs and hub
  const studMat = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.25 });
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.3; const s = new THREE.Mesh(cyl(Ro * 0.028, 0.026, 12), studMat); s.position.set(Math.cos(a) * hubR * 1.25, Math.sin(a) * hubR * 1.25, t * 0.55 + depth / 2 + 0.016); spin.add(s); }
  const hubNose = new THREE.Mesh(cyl(hubR * 0.52, depth + 0.03, 32), new THREE.MeshStandardMaterial({ color: 0x9aa1a9, metalness: 0.9, roughness: 0.3 })); hubNose.position.z = t * 0.55 + 0.012; spin.add(hubNose);

  // ---- caliper (fixed), centred on angle o.calAngle (radians, 0 = +x)
  const cal = new THREE.Group(); cal.name = 'caliper'; fixed.add(cal); cal.rotation.z = o.calAngle ?? Math.PI / 2;
  const calMat = new THREE.MeshPhysicalMaterial({ color: o.caliper ?? 0xe3b51c, metalness: 0.15, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.5, roughness: 0.5 });
  parts.calMat = calMat;
  const span = 0.42, padThk = (pattern === 'cc' ? 0.02 : 0.013) + 0.004, cw = Math.max(0.022, Ro * 0.13);
  const zc = t / 2 + padThk + 0.003 + cw / 2;
  const cr0 = Ri + (Ro - Ri) * 0.05, cr1 = Ro + 0.03;
  const cheekShape = arcBand(cr0, cr1, -span, span);
  const cheekG = ext(cheekShape, cw, hi ? 0.006 : 0.002, 3, 40);
  const cheekO = new THREE.Mesh(cheekG, calMat); cheekO.position.z = zc; cheekO.castShadow = true; cal.add(cheekO);
  const cheekI = new THREE.Mesh(cheekG, calMat); cheekI.position.z = -zc; cheekI.castShadow = true; cal.add(cheekI);
  // bridges at each end and the outer spine, with a window to see the pads
  const bridgeG = ext(arcBand(Ro + 0.004, cr1, span * 0.42, span), zc * 2 + cw * 0.6, hi ? 0.004 : 0.001, 2, 16);
  const b1 = new THREE.Mesh(bridgeG, calMat); cal.add(b1); const b2 = b1.clone(); b2.rotation.z = Math.PI; b2.rotation.x = Math.PI; cal.add(b2);
  const brace = new THREE.Mesh(cyl(0.006, zc * 2 + cw * 0.4, 16), calMat); brace.position.set(Ro + 0.018, 0, 0); cal.add(brace);
  // pad retaining pin and spring
  const pin = new THREE.Mesh(cyl(0.0028, zc * 2 + cw * 1.2, 12), studMat); pin.position.set(Ro + 0.008, 0, 0); cal.add(pin);
  if (hi) { const spr = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0014, 6, 24, Math.PI), studMat); spr.position.set(Ro + 0.012, 0, 0); spr.rotation.set(0, Math.PI / 2, Math.PI / 2); cal.add(spr); }
  // piston bulges on both cheeks, bleed nipples, logo
  const nP = o.pistons ?? (o.D >= 400 ? 5 : 3);
  for (let i = 0; i < nP; i++) { const a = -span * 0.72 + (span * 1.44) * i / Math.max(1, nP - 1), rr = (cr0 + cr1) / 2 - 0.004;
    for (const sgn of [1, -1]) { const p = new THREE.Mesh(cyl(Ro * (0.07 - 0.004 * Math.abs(i - (nP - 1) / 2)), 0.006, 28), calMat); p.position.set(Math.cos(a) * rr, Math.sin(a) * rr, sgn * (zc + cw / 2 + 0.002)); cal.add(p); } }
  for (const sgn of [1, -1]) { const bn = new THREE.Mesh(cyl(0.0035, 0.018, 8), studMat); bn.position.set(Math.cos(span * 0.82) * (cr1 + 0.004), Math.sin(span * 0.82) * (cr1 + 0.004), sgn * zc); bn.rotation.set(0, Math.PI / 2, 0); bn.lookAt(bn.position.clone().multiplyScalar(2)); cal.add(bn); }
  if (hi && o.logo !== false) {
    const lg = new THREE.Mesh(new THREE.PlaneGeometry((cr1 - cr0) * 1.9, (cr1 - cr0) * 0.48), new THREE.MeshBasicMaterial({ map: logoTexture(o.logo || 'CBL', o.logoSub || 'CARBON BRAKE LAB'), transparent: true, depthWrite: false }));
    lg.position.set((cr0 + cr1) / 2, 0, zc + cw / 2 + 0.0065); lg.rotation.z = -Math.PI / 2; cal.add(lg);
  }
  // brake line with banjo
  if (hi) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(Math.cos(-span * 0.9) * cr1, Math.sin(-span * 0.9) * cr1, -zc), new THREE.Vector3(Math.cos(-span * 1.2) * (cr1 + 0.05), Math.sin(-span * 1.2) * (cr1 + 0.05), -zc - 0.04), new THREE.Vector3(Math.cos(-span * 1.7) * (cr1 + 0.06), Math.sin(-span * 1.7) * (cr1 + 0.06), -zc - 0.14)]);
    cal.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.0036, 8), new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.6, roughness: 0.4 })));
    const banjo = new THREE.Mesh(cyl(0.007, 0.012, 6), studMat); banjo.position.copy(curve.points[0]); cal.add(banjo);
  }
  // pads: friction lining + steel backing plate on both sides
  const pr0 = Ri + (Ro - Ri) * 0.12, pr1 = Ro - (Ro - Ri) * 0.02, pspan = span * 0.82;
  const padMat = new THREE.MeshStandardMaterial({ color: pattern === 'cc' ? 0x2a2b2e : pattern === 'ccm' ? 0x4a4642 : 0x5d5850, roughness: 0.9, metalness: 0.1 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x8a9097, metalness: 0.85, roughness: 0.4 });
  parts.padMat = padMat;
  const linG = ext(arcBand(pr0, pr1, -pspan, pspan), padThk - 0.005, 0.0008, 1, 24), backG = ext(arcBand(pr0 - 0.004, pr1 + 0.006, -pspan - 0.03, pspan + 0.03), 0.004, 0, 1, 24);
  parts.pads = [];
  for (const sgn of [1, -1]) { const g = new THREE.Group(); const lin = new THREE.Mesh(linG, padMat); lin.position.z = sgn * (t / 2 + (padThk - 0.005) / 2 + 0.0005); const bk = new THREE.Mesh(backG, backMat); bk.position.z = sgn * (t / 2 + padThk - 0.002); g.add(lin, bk); cal.add(g); parts.pads.push(g); }
  // upright behind the disc
  const upMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.7, roughness: 0.55 });
  const upr = new THREE.Mesh(ext(arcBand(hubR * 0.6, Ri * 0.95, Math.PI * 0.35, Math.PI * 1.65), 0.03, 0.006, 2, 24), upMat); upr.position.z = -t / 2 - 0.05; fixed.add(upr);
  const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, Ro * 1.25, 0.03), upMat); arm1.position.set(-Ri * 0.4, Ro * 0.55, -t / 2 - 0.05); fixed.add(arm1);
  const arm2 = arm1.clone(); arm2.position.y = -Ro * 0.55; fixed.add(arm2);
  parts.cal = cal; parts.disc = disc; parts.upright = [upr, arm1, arm2];
  // anchor points for the on-screen annotations (none of them spin)
  const anchor = (parent, x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; };
  const ca = o.calAngle ?? Math.PI / 2, rp = (pr0 + pr1) / 2;
  parts.anchors = {
    disc: anchor(fixed, Math.cos(ca + Math.PI * 0.85) * rp, Math.sin(ca + Math.PI * 0.85) * rp, t / 2 + 0.001),
    vanes: anchor(fixed, Math.cos(ca + Math.PI * 1.35) * Ro, Math.sin(ca + Math.PI * 1.35) * Ro, 0),
    bell: anchor(fixed, 0, 0, t * 0.55 + depth / 2 + 0.008),
    caliper: anchor(cal, (cr0 + cr1) / 2, -span * 0.35 * (cr0 + cr1) / 2, zc + cw / 2 + 0.004),
    pad: anchor(cal, Math.cos(pspan + 0.02) * rp, Math.sin(pspan + 0.02) * rp, t / 2 + padThk * 0.5),
    fluid: anchor(cal, Math.cos(-span * 1.2) * (cr1 + 0.05), Math.sin(-span * 1.2) * (cr1 + 0.05), -zc - 0.04)
  };
  root.traverse(o2 => { if (o2.isMesh) { o2.castShadow = true; o2.receiveShadow = true; } });

  /* live update from the thermal model */
  parts.update = (d, spinRate, thermal) => {
    if (!d) return;
    const D = tempData; for (let i = 0; i < 64; i++) { const T = d.faceAt(i / 63); D[i * 4] = Math.max(0, Math.min(255, T / 1600 * 255)); }
    tempTex.needsUpdate = true; U.uThermal.value = thermal ? 1 : 0; U.uSpinBlur.value = Math.min(1, spinRate / 40);
    const ir = T => { const t = Math.min(1, Math.max(0, T / 1200)); const c = new THREE.Color(); const st = [[0, [.04, .05, .17]], [.2, [.29, .06, .54]], [.4, [.68, .16, .49]], [.6, [.94, .4, .18]], [.8, [.99, .71, .16]], [1, [.99, .98, .88]]]; for (let k = 1; k < st.length; k++) if (t <= st[k][0]) { const f = (t - st[k - 1][0]) / (st[k][0] - st[k - 1][0]); return c.setRGB(...st[k - 1][1].map((v, j) => v + (st[k][1][j] - v) * f)); } return c.setRGB(.99, .98, .88); };
    if (thermal) {
      calMat.emissive.copy(ir(d.Tcal)); calMat.emissiveIntensity = 1; calMat.color.setRGB(0.02, 0.02, 0.02);
      padMat.emissive.copy(ir(d.Tpad)); padMat.emissiveIntensity = 1.1; bellMat.emissive.copy(ir(d.Thub)); bellMat.emissiveIntensity = 1;
      backMat.emissive.copy(ir((d.Tpad + d.Tcal) / 2)); backMat.emissiveIntensity = 0.9; upMat.emissive.copy(ir(d.Tcal * 0.7)); upMat.emissiveIntensity = 0.8;
    } else {
      calMat.color.set(o.caliper ?? 0xe3b51c); calMat.emissive.setRGB(0, 0, 0);
      const pg = Math.pow(Math.max(0, (d.Tpad - 520) / 700), 2.4);
      padMat.emissive.setRGB(1, 0.3, 0.05); padMat.emissiveIntensity = pg * 5;
      bellMat.emissive.setRGB(0, 0, 0); backMat.emissive.setRGB(0, 0, 0); upMat.emissive.setRGB(0, 0, 0);
    }
  };
  parts.setThermal = th => parts._thermal = th;
  return parts;
}
