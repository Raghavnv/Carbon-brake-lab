/* 2-D visualisations: colour maps, the disc face field, the through-thickness section and the g-meter. */
import { NR, NZ, clamp, lerp } from '../physics.js';

export const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export const rgbStr = (a, al) => al == null ? `rgb(${a.map(Math.round).join(',')})` : `rgba(${a.map(Math.round).join(',')},${al})`;
export function ramp(stops, x) {
  if (x <= stops[0][0]) return hex2rgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) { const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]); const A = hex2rgb(stops[i - 1][1]), B = hex2rgb(stops[i][1]); return A.map((v, j) => lerp(v, B[j], t)); }
  return hex2rgb(stops[stops.length - 1][1]);
}
/* engineering thermal map (perceptual, dark → white), in °C */
export const THERMAL = [[0, '#0b0d2a'], [100, '#1f1060'], [200, '#4a0f8a'], [300, '#7d1a8e'], [400, '#ad2a7c'], [500, '#d6455a'], [600, '#f0662f'], [700, '#fa8a14'], [850, '#fcb62a'], [1000, '#f6e05a'], [1200, '#fdfbe0']];
/* incandescence of a hot surface (what the eye sees) */
export const GLOW = [[480, '#2a0603'], [560, '#5e0d04'], [640, '#951b05'], [720, '#c43208'], [800, '#e6520d'], [900, '#f7781a'], [1000, '#ff9e35'], [1100, '#ffc46a'], [1250, '#ffe7b0']];
export const glowAmt = T => clamp((T - 520) / 560, 0, 1);
export const thermalCSS = () => `linear-gradient(90deg, ${THERMAL.map(([t, c]) => `${c} ${t / 12}%`).join(', ')})`;

export function fitCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { ctx, w, h };
}
function seeded(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------------------------------------------------------- disc face */
const faceBuf = document.createElement('canvas'); faceBuf.width = faceBuf.height = 180;
export function drawFace(c, d, ang, spin, opts = {}) {
  const { ctx, w, h } = fitCanvas(c); ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 + 4, R = Math.min(w, h) * 0.41, Ri = R * (d.Ri / d.Ro), m = d.m, look = m.look;
  // radial field painted into a small buffer, then scaled up smoothly
  const S = faceBuf.width, bx = faceBuf.getContext('2d'), img = bx.createImageData(S, S), base = hex2rgb(look.base);
  const r0 = Ri / R;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x + 0.5) / S * 2 - 1, dy = (y + 0.5) / S * 2 - 1, rr = Math.hypot(dx, dy), k = (y * S + x) * 4;
    if (rr > 1 || rr < r0 * 0.96) { img.data[k + 3] = 0; continue; }
    const f = clamp((rr - r0) / (1 - r0), 0, 1), T = d.faceAt(f);
    let col;
    if (opts.thermal) col = ramp(THERMAL, T);
    else { const g = ramp(GLOW, T), a = clamp((T - 470) / 220, 0, 1); col = base.map((v, i) => lerp(v * (0.85 + 0.15 * (1 - f)), g[i], a)); }
    img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
  }
  bx.putImageData(img, 0, 0);
  ctx.save();
  if (!opts.thermal && d.Tmax > 560) { ctx.shadowColor = rgbStr(ramp(GLOW, d.Tmax)); ctx.shadowBlur = glowAmt(d.Tmax) * R * 0.5; }
  ctx.imageSmoothingEnabled = true; ctx.drawImage(faceBuf, cx - R, cy - R, 2 * R, 2 * R);
  ctx.restore();
  // surface detail rotating with the wheel
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  const blur = clamp(spin / 28, 0, 0.9), rnd = seeded(7);
  if (look.pattern !== 'cc') {
    const arms = look.pattern === 'ccm' ? 18 : 24, per = 3;
    ctx.fillStyle = `rgba(0,0,0,${0.55 * (1 - blur)})`;
    if (look.pattern === 'ccm') for (let i = 0; i < arms; i++) for (let j = 0; j < per; j++) { const t = (j + 0.5) / per, rr = lerp(Ri, R, 0.18 + t * 0.66), a = i * Math.PI * 2 / arms + t * 0.24; ctx.beginPath(); ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, R * 0.024, 0, 7); ctx.fill(); }
    else { ctx.strokeStyle = `rgba(0,0,0,${0.45 * (1 - blur)})`; ctx.lineWidth = R * 0.012; for (let i = 0; i < arms; i++) { const a = i * Math.PI * 2 / arms; ctx.beginPath(); ctx.arc(0, 0, lerp(Ri, R, 0.55), a, a + 0.28); ctx.stroke(); } }
    if (blur > 0.05) { ctx.strokeStyle = `rgba(0,0,0,${0.25 * blur})`; ctx.lineWidth = R * 0.05; for (let j = 0; j < per; j++) { ctx.beginPath(); ctx.arc(0, 0, lerp(Ri, R, 0.18 + (j + 0.5) / per * 0.66), 0, 7); ctx.stroke(); } }
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1; for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.arc(0, 0, lerp(Ri, R, i / 6), 0, 7); ctx.stroke(); }
    ctx.fillStyle = `rgba(0,0,0,${0.5 * (1 - blur)})`; for (let i = 0; i < 90; i++) { const a = i * Math.PI * 2 / 90; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.975, Math.sin(a) * R * 0.975, R * 0.01, 0, 7); ctx.fill(); }
  }
  if (look.pattern === 'ccm') { ctx.fillStyle = `rgba(255,255,255,${0.06 * (1 - blur)})`; for (let i = 0; i < 260; i++) { const a = rnd() * 7, rr = lerp(Ri, R, rnd()); ctx.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, 1.2, 1.2); } }
  // bell
  const hub = ctx.createRadialGradient(-R * 0.1, -R * 0.1, R * 0.05, 0, 0, Ri * 0.95);
  hub.addColorStop(0, '#9aa2ab'); hub.addColorStop(1, '#4a525b');
  ctx.beginPath(); ctx.arc(0, 0, Ri * 0.92, 0, 7); ctx.fillStyle = opts.thermal ? rgbStr(ramp(THERMAL, d.Thub)) : hub; ctx.fill();
  ctx.fillStyle = '#16191e'; ctx.beginPath(); ctx.arc(0, 0, Ri * 0.32, 0, 7); ctx.fill();
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * Ri * 0.6, Math.sin(a) * Ri * 0.6, Ri * 0.075, 0, 7); ctx.fillStyle = '#1e2329'; ctx.fill(); }
  ctx.restore();
  // pad band ring (dashed) and caliper silhouette
  const [p1, p2] = d.padBand.map(r => r / d.Ro * R);
  ctx.save(); ctx.translate(cx, cy); ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, p1, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, p2, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.rotate(-Math.PI * 0.5);
  const a0 = -0.42, a1 = 0.42;
  ctx.beginPath(); ctx.arc(0, 0, R * 1.07, a0, a1); ctx.arc(0, 0, Ri * 0.98, a1, a0, true); ctx.closePath();
  ctx.fillStyle = opts.thermal ? rgbStr(ramp(THERMAL, d.Tcal), 0.92) : look.caliper; ctx.globalAlpha = opts.thermal ? 0.9 : 0.93; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(0, 0, R * 0.9, -0.2, 0.2); ctx.arc(0, 0, R * 0.78, 0.2, -0.2, true); ctx.fill();
  ctx.restore();
  // labels
  ctx.font = '500 10px "JetBrains Mono", monospace'; ctx.fillStyle = 'rgba(231,235,240,.85)'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(d.Tmax)}°`, w - 8, h - 8); ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(139,149,162,.8)'; ctx.fillText(`Ø${d.Dmm}`, 8, h - 8);
}

/* ---------------------------------------------------------------- section through the disc (r–z) */
const secBuf = document.createElement('canvas');
export function drawSection(c, d, opts = {}) {
  const { ctx, w, h } = fitCanvas(c); ctx.clearRect(0, 0, w, h);
  // geometry in screen space: radius runs up the canvas, thickness across
  const padT = 26, padB = 22, H = h - padT - padB, x0 = w / 2;
  const scaleZ = Math.min((w - 60) / (d.t * 1000 + 30), H / ((d.Ro - d.Ri * 0.55) * 1000)) ;
  const sz = scaleZ * 1000, tp = d.tp * sz, tv = d.tv * sz;
  const yOf = r => padT + H - (r - d.Ri * 0.55) / (d.Ro - d.Ri * 0.55) * H;
  const yRo = yOf(d.Ro), yRi = yOf(d.Ri);
  // field buffer NZ x NR, scaled with smoothing
  secBuf.width = NZ; secBuf.height = NR; const sx = secBuf.getContext('2d'), img = sx.createImageData(NZ, NR);
  for (let i = 0; i < NR; i++) for (let j = 0; j < NZ; j++) { const T = d.T[i * NZ + j], col = opts.thermal !== false ? ramp(THERMAL, T) : ramp(GLOW, T); const k = ((NR - 1 - i) * NZ + j) * 4; img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255; }
  sx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  // outboard plate (face on the left), inboard plate mirrored
  const xL = x0 - tv / 2 - tp, xR = x0 + tv / 2;
  ctx.drawImage(secBuf, xL, yRo, tp, yRi - yRo);
  ctx.save(); ctx.translate(xR + tp, 0); ctx.scale(-1, 1); ctx.drawImage(secBuf, 0, yRo, tp, yRi - yRo); ctx.restore();
  // vanes (cut): hatched channel coloured by the back-face temperature
  const back = ramp(THERMAL, d.Tc);
  ctx.fillStyle = rgbStr(back, 0.35); ctx.fillRect(x0 - tv / 2, yRo, tv, yRi - yRo);
  ctx.save(); ctx.beginPath(); ctx.rect(x0 - tv / 2, yRo, tv, yRi - yRo); ctx.clip();
  ctx.strokeStyle = 'rgba(54,195,239,0.55)'; ctx.lineWidth = 1;
  for (let y = yRi + 6; y > yRo - 10; y -= 9) { ctx.beginPath(); ctx.moveTo(x0 - 3, y); ctx.lineTo(x0 + 3, y - 6); ctx.stroke(); }
  ctx.restore();
  // pads
  const [p1, p2] = d.padBand, yp1 = yOf(p2), yp2 = yOf(p1), padW = Math.max(6, 0.014 * sz);
  const padCol = opts.thermal !== false ? ramp(THERMAL, d.Tpad) : [200, 180, 150];
  ctx.fillStyle = rgbStr(padCol, 0.95); ctx.fillRect(xL - padW - 1, yp1, padW, yp2 - yp1); ctx.fillRect(xR + tp + 1, yp1, padW, yp2 - yp1);
  ctx.fillStyle = '#5d6670'; ctx.fillRect(xL - padW - 5, yp1 - 2, 4, yp2 - yp1 + 4); ctx.fillRect(xR + tp + padW + 1, yp1 - 2, 4, yp2 - yp1 + 4);
  // hat
  ctx.fillStyle = opts.thermal !== false ? rgbStr(ramp(THERMAL, d.Thub)) : '#6a727b';
  ctx.fillRect(xL, yRi, tp * 0.6, padT + H - yRi); ctx.fillRect(xL, padT + H - 5, w * 0.12, 5);
  // outlines
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(xL + .5, yRo + .5, tp - 1, yRi - yRo - 1); ctx.strokeRect(xR + .5, yRo + .5, tp - 1, yRi - yRo - 1);
  // arrows: heat in at faces, air out of vanes
  ctx.fillStyle = 'rgba(255,176,84,.9)'; ctx.font = '500 9px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
  const qin = d.qin / 1000;
  if (qin > 1) { const a = clamp(qin / 400, 0.2, 1); ctx.globalAlpha = a; for (const yy of [yp1 + 8, (yp1 + yp2) / 2, yp2 - 8]) { arrow(ctx, xL - padW - 14, yy, xL - 2, yy); arrow(ctx, xR + tp + padW + 14, yy, xR + tp + 2, yy); } ctx.globalAlpha = 1; }
  ctx.strokeStyle = 'rgba(54,195,239,.8)'; ctx.fillStyle = 'rgba(54,195,239,.8)'; arrow(ctx, x0, yRi - 4, x0, yRo - 12, true);
  // labels
  ctx.fillStyle = 'rgba(139,149,162,.85)'; ctx.textAlign = 'left';
  ctx.fillText('face', 6, h - 8); ctx.textAlign = 'right'; ctx.fillText(`${Math.round(d.t * 1000)} mm`, w - 6, h - 8);
  ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(231,235,240,.85)'; ctx.fillText(`ΔT ${Math.round(Math.max(0, d.Ts - d.Tc))}°`, x0, padT - 10);
}
function arrow(ctx, x1, y1, x2, y2, stroke) {
  const a = Math.atan2(y2 - y1, x2 - x1); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = 1.2; ctx.strokeStyle = ctx.fillStyle; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(a - 0.5) * 5, y2 - Math.sin(a - 0.5) * 5); ctx.lineTo(x2 - Math.cos(a + 0.5) * 5, y2 - Math.sin(a + 0.5) * 5); ctx.closePath(); ctx.fill();
}

/* ---------------------------------------------------------------- g-meter */
export function drawG(c, ax, trail) {
  const ctx = c.getContext('2d'), w = c.width, h = c.height, cx = w / 2, cy = h / 2, R = w * 0.44, max = 6;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(5,6,8,.55)'; ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 1;
  for (let g = 2; g <= max; g += 2) { ctx.beginPath(); ctx.arc(cx, cy, R * g / max, 0, 7); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
  ctx.fillStyle = 'rgba(139,149,162,.7)'; ctx.font = '500 15px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('g', cx + R - 10, cy - 6);
  // trail: braking pushes the dot forward (down = deceleration)
  ctx.strokeStyle = 'rgba(255,122,26,.45)'; ctx.lineWidth = 2; ctx.beginPath();
  trail.forEach((g, i) => { const y = cy + clamp(g / max, -1, 1) * R; i ? ctx.lineTo(cx, y) : ctx.moveTo(cx, y); }); ctx.stroke();
  const y = cy + clamp(ax / max, -1, 1) * R;
  ctx.fillStyle = ax > 0.3 ? '#ff4f4f' : '#3ddc84'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(cx, y, 6, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
}

/* ---------------------------------------------------------------- microstructure illustrations (materials page) */
export function drawMicro() {
  const ctxOf = id => { const c = document.getElementById(id); return [c.getContext('2d'), c.width, c.height]; };
  { const [x, w, h] = ctxOf('ms-iron'), r = seeded(11); x.fillStyle = '#b9b2a2'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const cx = r() * w, cy = r() * h, a = r() * Math.PI, L = 30 + r() * 40; x.strokeStyle = 'rgba(70,62,50,0.45)'; x.lineWidth = 1.2;
      for (let k = -6; k <= 6; k++) { const ox = Math.cos(a + Math.PI / 2) * k * 3.2, oy = Math.sin(a + Math.PI / 2) * k * 3.2; x.beginPath(); x.moveTo(cx + ox - Math.cos(a) * L / 2, cy + oy - Math.sin(a) * L / 2); x.lineTo(cx + ox + Math.cos(a) * L / 2, cy + oy + Math.sin(a) * L / 2); x.stroke(); } }
    for (let i = 0; i < 34; i++) { const sx = r() * w, sy = r() * h, a = r() * Math.PI * 2, L = 40 + r() * 90; x.strokeStyle = '#17140f'; x.lineWidth = 2 + r() * 3; x.lineCap = 'round';
      x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + Math.cos(a) * L / 2 + (r() - .5) * 40, sy + Math.sin(a) * L / 2 + (r() - .5) * 40, sx + Math.cos(a) * L, sy + Math.sin(a) * L); x.stroke(); }
    scaleBar(x, w, h, '#17140f'); }
  { const [x, w, h] = ctxOf('ms-ccm'), r = seeded(23); x.fillStyle = '#868f93'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const cx = r() * w, cy = r() * h, a = r() * Math.PI, lw = 60 + r() * 80, lh = 26 + r() * 30;
      x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = '#2b2d31'; x.beginPath(); x.ellipse(0, 0, lw, lh, 0, 0, 7); x.fill();
      x.strokeStyle = 'rgba(120,128,136,0.35)'; x.lineWidth = 1; for (let k = -lh; k < lh; k += 4) { x.beginPath(); x.moveTo(-lw * 0.9, k); x.lineTo(lw * 0.9, k); x.stroke(); } x.restore(); }
    for (let i = 0; i < 6; i++) { const cx = r() * w, cy = r() * h; for (let k = 0; k < 60; k++) { const a = r() * Math.PI * 2, d = r() * 26; x.fillStyle = '#16181b'; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.4, 0, 7); x.fill(); } }
    for (let i = 0; i < 26; i++) { x.fillStyle = '#e2e6e8'; x.beginPath(); x.ellipse(r() * w, r() * h, 3 + r() * 8, 2 + r() * 5, r() * 3, 0, 7); x.fill(); }
    for (let i = 0; i < 30; i++) { x.fillStyle = '#0b0c0e'; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 2, 0, 7); x.fill(); }
    scaleBar(x, w, h, '#0b0c0e'); }
  { const [x, w, h] = ctxOf('ms-cc'), r = seeded(41); x.fillStyle = '#2a2c30'; x.fillRect(0, 0, w, h);
    for (let y = 0, band = 0; y < h; y += 36, band++) { if (band % 2 === 0) { x.strokeStyle = '#4b5058'; x.lineWidth = 1.4; for (let k = 0; k < 12; k++) { const yy = y + k * 3; x.beginPath(); x.moveTo(0, yy + Math.sin(k) * 1.5); x.lineTo(w, yy + Math.cos(k) * 1.5); x.stroke(); } }
      else { for (let k = 0; k < 160; k++) { x.fillStyle = '#41454c'; x.beginPath(); x.arc(r() * w, y + r() * 34, 2.2, 0, 7); x.fill(); } } }
    for (let i = 0; i < 22; i++) { x.fillStyle = '#08090a'; x.beginPath(); x.ellipse(r() * w, r() * h, 3 + r() * 10, 1.5 + r() * 3, 0, 0, 7); x.fill(); }
    scaleBar(x, w, h, '#d8dde0'); }
}
function scaleBar(x, w, h, c) { x.fillStyle = c; x.fillRect(w - 120, h - 26, 90, 5); x.font = '600 16px "JetBrains Mono", monospace'; x.fillText('50 µm', w - 118, h - 34); }
