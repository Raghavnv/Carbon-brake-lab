/* Builds a closed 2-D centre line for a circuit from its corner list (apex distance, radius, arc length).
   It is a schematic layout with the right length, corner order and corner severity, not a surveyed map. */
const TAU = Math.PI * 2;
function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
const isChicane = n => /chicane|rettifilo|roggia|–|-\d|bus stop|esses|s curves|senna/i.test(n);

export function trackLayout(track, ds = 2) {
  if (track._layout) return track._layout;
  const L = track.length, n = Math.ceil(L / ds), k = new Float64Array(n), cs = track.corners;
  const rnd = hash(track.id);
  // turning angle of each corner, capped to keep hairpins readable
  const parts = cs.map(c => { const arc = c.arc || 40, R = Math.max(c.R || 60, 12); return { c, arc, th: Math.min(arc / R, Math.PI * 0.95), ch: isChicane(c.name) }; });
  let sum = parts.filter(p => !p.ch).reduce((a, p) => a + p.th, 0);
  // flip some corners to the other direction so the loop turns once overall
  const order = parts.filter(p => !p.ch).map(p => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  let neg = 0; const need = Math.max(0, (sum - TAU) / 2);
  for (const p of order) { if (neg >= need) break; if (neg + p.th <= need * 1.25 && p !== order[0]) { p.sign = -1; neg += p.th; } }
  parts.forEach(p => p.sign = p.sign || 1);
  const net = parts.filter(p => !p.ch).reduce((a, p) => a + p.sign * p.th, 0);
  const scale = net > 0.5 ? TAU / net : 1;
  for (const p of parts) {
    const a0 = p.c.at - p.arc / 2;
    for (let s = 0; s < p.arc; s += ds) {
      const i = ((Math.round((a0 + s) / ds) % n) + n) % n, f = s / p.arc;
      // smooth (sin²) curvature so corners have entry and exit transitions
      const w = Math.sin(Math.PI * f) ** 2 * 2;
      if (p.ch) k[i] += (f < 0.5 ? 1 : -1) * Math.min(p.th, 1.1) / (p.arc / 2) * w * 0.9;
      else k[i] += p.sign * p.th * scale / p.arc * w;
    }
  }
  // integrate heading, then remove the residual heading and position gap so the loop closes
  let tot = 0; for (let i = 0; i < n; i++) tot += k[i] * ds;
  const corr = (TAU - tot) / L; for (let i = 0; i < n; i++) k[i] += corr;
  const x = new Float64Array(n + 1), y = new Float64Array(n + 1), hd = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { hd[i + 1] = hd[i] + k[i] * ds; const h = (hd[i] + hd[i + 1]) / 2; x[i + 1] = x[i] + Math.cos(h) * ds; y[i + 1] = y[i] + Math.sin(h) * ds; }
  const gx = x[n], gy = y[n];
  for (let i = 0; i <= n; i++) { x[i] -= gx * i / n; y[i] -= gy * i / n; }
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (let i = 0; i < n; i++) { minx = Math.min(minx, x[i]); maxx = Math.max(maxx, x[i]); miny = Math.min(miny, y[i]); maxy = Math.max(maxy, y[i]); }
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  for (let i = 0; i <= n; i++) { x[i] -= cx; y[i] -= cy; }
  // heading at each node from a centred difference over ±3 nodes, so it changes smoothly instead of jumping per segment
  const hn = new Float64Array(n + 1), kk = new Float64Array(n + 1), W3 = 3;
  for (let i = 0; i <= n; i++) { const a = ((i - W3) % n + n) % n, b = (i + W3) % n; hn[i] = Math.atan2(y[b] - y[a], x[b] - x[a]); }
  for (let i = 0; i <= n; i++) { const a = ((i - 1) % n + n) % n, b = (i + 1) % n; let d = hn[b] - hn[a]; d = Math.atan2(Math.sin(d), Math.cos(d)); kk[i] = d / (2 * ds); }
  const out = { n, ds, L, x, y, k, w: maxx - minx, h: maxy - miny,
    at(s) { const f = (((s % L) + L) % L) / ds, i = Math.floor(f) % n, t = f - Math.floor(f);
      let dh = hn[i + 1] - hn[i]; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      return { x: x[i] + (x[i + 1] - x[i]) * t, y: y[i] + (y[i + 1] - y[i]) * t, h: hn[i] + dh * t, k: kk[i] + (kk[i + 1] - kk[i]) * t }; } };
  track._layout = out; return out;
}

/* draw the layout into a 2-D canvas box; returns the transform so markers can be placed */
export function drawLayout(ctx, lay, box, opts = {}) {
  const pad = 10, sc = Math.min((box.w - 2 * pad) / lay.w, (box.h - 2 * pad) / lay.h), ox = box.x + box.w / 2, oy = box.y + box.h / 2;
  const P = (x, y) => [ox + x * sc, oy - y * sc];
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); for (let i = 0; i <= lay.n; i += 2) { const [a, b] = P(lay.x[i], lay.y[i]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); } ctx.closePath();
  ctx.strokeStyle = '#2a323d'; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#4a5563'; ctx.lineWidth = 1.4; ctx.stroke();
  if (opts.zones) for (const z of opts.zones) {
    ctx.beginPath(); for (let s = z.s0; s <= z.s1; s += lay.ds) { const p = lay.at(s), [a, b] = P(p.x, p.y); s === z.s0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b); }
    ctx.strokeStyle = z.color; ctx.lineWidth = 4; ctx.stroke();
  }
  const s0 = lay.at(0), [sx, sy] = P(s0.x, s0.y);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-s0.h + Math.PI / 2); ctx.fillStyle = '#e7ebf0'; ctx.fillRect(-6, -1, 12, 2); ctx.restore();
  ctx.restore();
  return P;
}
