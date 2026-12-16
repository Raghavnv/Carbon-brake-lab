/* Canvas charts drawn by hand for a telemetry-software look: stacked panes on one shared x axis, hairline grids,
   a crosshair readout, and zoom/pan for the Data Lab. */
import { fitCanvas } from './viz.js';
import { clamp } from '../physics.js';

const css = getComputedStyle(document.documentElement);
export const C = {
  fg: '#e7ebf0', fg2: '#c3cad3', muted: '#8b95a2', faint: '#5c6673', line: '#1b2129', line2: '#262e39',
  heat: '#ff7a1a', heat2: '#ffb054', cool: '#36c3ef', cool2: '#8fdcf5', ok: '#3ddc84', warn: '#f2c14e', crit: '#ff4f4f', violet: '#a38bff', pink: '#ff6fae'
};
const MONO = '"JetBrains Mono", ui-monospace, monospace';
export function nice(x) { if (!(x > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(x))), r = x / p; return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p; }
const fmtv = (v, dp) => Number(v).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });

/* ---------------------------------------------------------------- live stacked telemetry */
export class Telemetry {
  constructor(canvas, panes) {
    this.c = canvas; this.panes = panes; this.win = 60; this.cap = 6000; this.t = new Float64Array(this.cap); this.n = 0; this.head = 0;
    this.cols = {}; for (const p of panes) for (const s of p.series) this.cols[s.key] = new Float32Array(this.cap);
    this.hover = null;
    canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); this.hover = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    canvas.addEventListener('mouseleave', () => this.hover = null);
  }
  clear() { this.n = 0; this.head = 0; }
  push(t, row) {
    const i = this.head; this.t[i] = t; for (const k in this.cols) this.cols[k][i] = row[k] ?? NaN;
    this.head = (i + 1) % this.cap; this.n = Math.min(this.n + 1, this.cap);
  }
  idx(k) { return (this.head - this.n + k + this.cap) % this.cap; }
  draw(now, refs = {}) {
    const { ctx, w, h } = fitCanvas(this.c); ctx.clearRect(0, 0, w, h);
    const pl = 52, pr = 52, pt = 6, pb = 18, gapP = 8, panes = this.panes.filter(p => !p.when || p.when());
    const tot = panes.reduce((a, p) => a + p.h, 0), H = h - pt - pb - gapP * (panes.length - 1);
    const t0 = now - this.win, X = t => pl + (t - t0) / this.win * (w - pl - pr);
    // first visible sample
    let k0 = 0; for (let k = 0; k < this.n; k++) if (this.t[this.idx(k)] >= t0 - 0.5) { k0 = Math.max(0, k - 1); break; }
    let y = pt; const hoverT = this.hover ? t0 + (this.hover.x - pl) / (w - pl - pr) * this.win : null;
    ctx.font = `10px ${MONO}`; ctx.textBaseline = 'middle';
    let hoverIdx = -1;
    if (hoverT != null && this.hover.x > pl && this.hover.x < w - pr) { let best = 1e9; for (let k = k0; k < this.n; k++) { const d = Math.abs(this.t[this.idx(k)] - hoverT); if (d < best) { best = d; hoverIdx = this.idx(k); } } }
    for (const p of panes) {
      const ph = H * p.h / tot;
      // axes ranges
      const range = side => { const ax = p[side]; if (!ax) return null; let mx = ax.max, mn = ax.min; if (ax.auto) { let hi = -Infinity; for (const s of p.series) if ((s.axis || 'l') === side[0] && (!s.when || s.when())) { const a = this.cols[s.key]; for (let k = k0; k < this.n; k++) { const v = a[this.idx(k)]; if (v > hi) hi = v; } } if (isFinite(hi)) mx = Math.max(ax.max, nice(hi * 1.1)); } return { min: mn, max: mx }; };
      const L = range('l'), R = range('r');
      const Y = (v, a) => y + ph - (v - a.min) / (a.max - a.min) * ph;
      ctx.fillStyle = 'rgba(255,255,255,0.012)'; ctx.fillRect(pl, y, w - pl - pr, ph);
      ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) { const yy = Math.round(y + ph * i / 4) + .5; ctx.beginPath(); ctx.moveTo(pl, yy); ctx.lineTo(w - pr, yy); ctx.stroke(); }
      ctx.fillStyle = C.faint; ctx.textAlign = 'right';
      for (let i = 0; i <= 2; i++) { const v = L.max - (L.max - L.min) * i / 2; ctx.fillText(fmtv(v, p.l.dp || 0), pl - 6, y + ph * i / 2 + (i === 0 ? 5 : i === 2 ? -5 : 0)); }
      if (R) { ctx.textAlign = 'left'; for (let i = 0; i <= 2; i++) { const v = R.max - (R.max - R.min) * i / 2; ctx.fillText(fmtv(v, p.r.dp || 0), w - pr + 6, y + ph * i / 2 + (i === 0 ? 5 : i === 2 ? -5 : 0)); } }
      ctx.save(); ctx.translate(12, y + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillStyle = C.muted; ctx.font = `500 9.5px ${MONO}`; ctx.fillText(p.title.toUpperCase(), 0, 0); ctx.restore(); ctx.font = `10px ${MONO}`;
      // reference lines
      for (const r of (p.refs ? p.refs() : [])) { const a = r.axis === 'r' ? R : L; if (!a || r.v > a.max || r.v < a.min) continue; const yy = Y(r.v, a);
        ctx.setLineDash([3, 4]); ctx.strokeStyle = r.color; ctx.globalAlpha = .55; ctx.beginPath(); ctx.moveTo(pl, yy); ctx.lineTo(w - pr, yy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = .85;
        ctx.fillStyle = r.color; ctx.textAlign = 'left'; ctx.fillText(r.label, pl + 6, yy - 6); ctx.globalAlpha = 1; }
      ctx.save(); ctx.beginPath(); ctx.rect(pl, y, w - pl - pr, ph); ctx.clip();
      for (const s of p.series) {
        if (s.when && !s.when()) continue;
        const a = (s.axis || 'l') === 'r' ? R : L, col = this.cols[s.key];
        ctx.beginPath(); let started = false, firstX = 0, lastX = 0;
        for (let k = k0; k < this.n; k++) { const i = this.idx(k), v = col[i]; if (!isFinite(v)) { continue; } const xx = X(this.t[i]), yy = Y(clamp(v, a.min - 1e9, a.max * 1.3), a); if (!started) { ctx.moveTo(xx, yy); firstX = xx; started = true; } else ctx.lineTo(xx, yy); lastX = xx; }
        if (!started) continue;
        if (s.fill) { const path = new Path2D(); ctx.save(); ctx.lineTo(lastX, Y(a.min, a)); ctx.lineTo(firstX, Y(a.min, a)); ctx.closePath(); const g = ctx.createLinearGradient(0, y, 0, y + ph); g.addColorStop(0, hexA(s.color, s.alpha ?? .3)); g.addColorStop(1, hexA(s.color, 0.02)); ctx.fillStyle = g; ctx.fill(); ctx.restore();
          ctx.beginPath(); started = false; for (let k = k0; k < this.n; k++) { const i = this.idx(k), v = col[i]; if (!isFinite(v)) continue; const xx = X(this.t[i]), yy = Y(clamp(v, a.min - 1e9, a.max * 1.3), a); started ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); started = true; } }
        ctx.setLineDash(s.dash || []); ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 1.4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]);
        if (this.n) { const i = this.idx(this.n - 1), v = col[i]; if (isFinite(v)) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(X(this.t[i]), Y(clamp(v, a.min, a.max * 1.3), a), 2.4, 0, 7); ctx.fill(); } }
      }
      ctx.restore();
      // live values at right of pane title
      if (hoverIdx < 0 && this.n) {
        const i = this.idx(this.n - 1); let xx = pl + 8; ctx.textAlign = 'left';
        for (const s of p.series) { if (s.when && !s.when()) continue; const v = this.cols[s.key][i]; if (!isFinite(v)) continue; const txt = `${s.short || s.label} ${fmtv(v, s.dp ?? 0)}${s.unit || ''}`; ctx.fillStyle = s.color; ctx.fillText(txt, xx, y + 9); xx += ctx.measureText(txt).width + 14; }
      }
      p._y = y; p._h = ph; p._L = L; p._R = R;
      y += ph + gapP;
    }
    // x axis
    ctx.fillStyle = C.faint; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const step = this.win <= 30 ? 5 : this.win <= 60 ? 10 : 30;
    for (let s = 0; s <= this.win; s += step) { const xx = X(now - s); ctx.fillText(s === 0 ? 'now' : `−${s}s`, clamp(xx, pl + 12, w - pr - 12), h - pb + 4); }
    // crosshair
    if (hoverIdx >= 0) {
      const xx = X(this.t[hoverIdx]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(xx + .5, pt); ctx.lineTo(xx + .5, h - pb); ctx.stroke();
      ctx.textBaseline = 'middle';
      for (const p of panes) { let yy = p._y + 9; for (const s of p.series) { if (s.when && !s.when()) continue; const v = this.cols[s.key][hoverIdx]; if (!isFinite(v)) continue; const txt = `${s.short || s.label} ${fmtv(v, s.dp ?? 0)}${s.unit || ''}`; ctx.font = `10px ${MONO}`; const tw = ctx.measureText(txt).width; const bx = xx + 8 + tw > w - pr ? xx - 8 - tw : xx + 8; ctx.fillStyle = 'rgba(5,6,8,.85)'; ctx.fillRect(bx - 3, yy - 7, tw + 6, 14); ctx.fillStyle = s.color; ctx.textAlign = 'left'; ctx.fillText(txt, bx, yy); yy += 14; } }
      ctx.fillStyle = C.fg2; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(`t ${this.t[hoverIdx].toFixed(1)} s`, xx, h - pb + 4);
    }
  }
  legend(el) { el.innerHTML = this.panes.flatMap(p => p.series.filter(s => !s.when || s.when())).filter(s => !s.noLegend).map(s => `<span><i class="${s.dash ? 'dash' : ''}" style="background:${s.color};color:${s.color}"></i>${s.label}</span>`).join(''); }
}
export function hexA(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }

/* ---------------------------------------------------------------- static XY chart with stacked panes, zoom and pan (Data Lab, materials page) */
export class XYChart {
  constructor(canvas, cfg) {
    this.c = canvas; this.cfg = cfg; this.view = null; this.hover = null;
    const r = () => canvas.getBoundingClientRect();
    canvas.addEventListener('mousemove', e => { this.hover = { x: e.clientX - r().left, y: e.clientY - r().top }; if (this.drag) { const dx = (e.clientX - this.drag.x) / this._pw * (this.drag.v[1] - this.drag.v[0]); this.view = [this.drag.v[0] - dx, this.drag.v[1] - dx]; } this.draw(); });
    canvas.addEventListener('mouseleave', () => { this.hover = null; this.drag = null; this.draw(); });
    canvas.addEventListener('mousedown', e => { if (!this.cfg.zoom) return; this.drag = { x: e.clientX, v: this.view || this.full() }; });
    addEventListener('mouseup', () => this.drag = null);
    canvas.addEventListener('dblclick', () => { this.view = null; this.draw(); });
    canvas.addEventListener('wheel', e => { if (!this.cfg.zoom) return; e.preventDefault(); const v = this.view || this.full(), px = (this.hover?.x ?? 0) - this._pl, f = clamp(px / this._pw, 0, 1), xm = v[0] + f * (v[1] - v[0]), k = Math.exp(e.deltaY * 0.0015); const span = clamp((v[1] - v[0]) * k, 2, this.full()[1] - this.full()[0]); this.view = [xm - f * span, xm + (1 - f) * span]; this.draw(); }, { passive: false });
    new ResizeObserver(() => this.draw()).observe(canvas);
  }
  set(data) { this.data = data; this.view = null; this.draw(); }
  full() { const x = this.data.x; return [x[0], x[x.length - 1]]; }
  draw() {
    if (!this.data) return;
    const { ctx, w, h } = fitCanvas(this.c); ctx.clearRect(0, 0, w, h);
    const cfg = this.cfg, D = this.data, x = D.x, panes = cfg.panes;
    const pl = 54, pr = 54, pt = 8, pb = 22, gapP = 10, H = h - pt - pb - gapP * (panes.length - 1), tot = panes.reduce((a, p) => a + p.h, 0);
    const [x0, x1] = this.view || this.full(), pw = w - pl - pr; this._pl = pl; this._pw = pw;
    const X = v => pl + (v - x0) / (x1 - x0) * pw;
    let i0 = 0, i1 = x.length - 1; for (let i = 0; i < x.length; i++) if (x[i] >= x0) { i0 = Math.max(0, i - 1); break; } for (let i = x.length - 1; i >= 0; i--) if (x[i] <= x1) { i1 = Math.min(x.length - 1, i + 1); break; }
    const stride = Math.max(1, Math.floor((i1 - i0) / (pw * 1.5)));
    ctx.font = `10px ${MONO}`; ctx.textBaseline = 'middle';
    let hoverI = -1; if (this.hover && this.hover.x > pl && this.hover.x < w - pr) { const xv = x0 + (this.hover.x - pl) / pw * (x1 - x0); let lo = 0, hi = x.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (x[m] < xv) lo = m; else hi = m; } hoverI = Math.abs(x[lo] - xv) < Math.abs(x[hi] - xv) ? lo : hi; }
    let y = pt;
    for (const p of panes) {
      const ph = H * p.h / tot, ser = p.series.filter(s => D[s.key]);
      const rng = side => { const ax = p[side]; if (!ax) return null; let lo = ax.min, hi = ax.max; if (ax.auto) { let mx = -Infinity, mn = Infinity; for (const s of ser) if ((s.axis || 'l') === side[0]) for (let i = i0; i <= i1; i++) { const v = D[s.key][i]; if (isFinite(v)) { if (v > mx) mx = v; if (v < mn) mn = v; } } if (isFinite(mx)) hi = Math.max(ax.max ?? -Infinity, nice(mx * 1.08)); if (ax.min == null && isFinite(mn)) lo = Math.min(0, mn); } return { min: lo ?? 0, max: hi }; };
      const L = rng('l'), R = rng('r'), Y = (v, a) => y + ph - (v - a.min) / (a.max - a.min) * ph;
      ctx.fillStyle = 'rgba(255,255,255,0.012)'; ctx.fillRect(pl, y, pw, ph);
      ctx.strokeStyle = C.line; for (let i = 0; i <= 4; i++) { const yy = Math.round(y + ph * i / 4) + .5; ctx.beginPath(); ctx.moveTo(pl, yy); ctx.lineTo(w - pr, yy); ctx.stroke(); }
      ctx.fillStyle = C.faint; ctx.textAlign = 'right'; for (let i = 0; i <= 2; i++) { const v = L.max - (L.max - L.min) * i / 2; ctx.fillText(fmtv(v, p.l.dp || 0), pl - 6, y + ph * i / 2 + (i === 0 ? 5 : i === 2 ? -5 : 0)); }
      if (R) { ctx.textAlign = 'left'; for (let i = 0; i <= 2; i++) { const v = R.max - (R.max - R.min) * i / 2; ctx.fillText(fmtv(v, p.r.dp || 0), w - pr + 6, y + ph * i / 2 + (i === 0 ? 5 : i === 2 ? -5 : 0)); } }
      ctx.save(); ctx.translate(13, y + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillStyle = C.muted; ctx.font = `500 9.5px ${MONO}`; ctx.fillText(p.title.toUpperCase(), 0, 0); ctx.restore(); ctx.font = `10px ${MONO}`;
      for (const r of (p.refs || [])) { const a = r.axis === 'r' ? R : L; if (r.v > a.max || r.v < a.min) continue; const yy = Y(r.v, a); ctx.setLineDash([3, 4]); ctx.strokeStyle = r.color; ctx.globalAlpha = .6; ctx.beginPath(); ctx.moveTo(pl, yy); ctx.lineTo(w - pr, yy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = .9; ctx.fillStyle = r.color; ctx.textAlign = 'right'; ctx.fillText(r.label, w - pr - 6, yy - 7); ctx.globalAlpha = 1; }
      ctx.save(); ctx.beginPath(); ctx.rect(pl, y, pw, ph); ctx.clip();
      for (const s of ser) {
        const a = (s.axis || 'l') === 'r' ? R : L, col = D[s.key];
        if (s.dots) { ctx.fillStyle = s.color; for (let i = i0; i <= i1; i += Math.max(1, Math.floor(stride / 2))) { const v = col[i]; if (!isFinite(v)) continue; ctx.beginPath(); ctx.arc(X(x[i]), Y(v, a), s.r || 1.8, 0, 7); ctx.fill(); } continue; }
        ctx.beginPath(); let st = false, fx = 0, lx = 0;
        for (let i = i0; i <= i1; i += stride) { const v = col[i]; if (!isFinite(v)) { st = false; continue; } const xx = X(x[i]), yy = Y(v, a); if (!st) { ctx.moveTo(xx, yy); if (!fx) fx = xx; st = true; } else ctx.lineTo(xx, yy); lx = xx; }
        if (s.fill) { ctx.save(); ctx.lineTo(lx, Y(a.min, a)); ctx.lineTo(fx, Y(a.min, a)); ctx.closePath(); ctx.fillStyle = hexA(s.color, s.alpha ?? .18); ctx.fill(); ctx.restore(); ctx.beginPath(); st = false; for (let i = i0; i <= i1; i += stride) { const v = col[i]; if (!isFinite(v)) { st = false; continue; } const xx = X(x[i]), yy = Y(v, a); st ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); st = true; } }
        ctx.setLineDash(s.dash || []); ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 1.4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
      if (hoverI >= 0) { let yy = y + 9; const xx = X(x[hoverI]); for (const s of ser) { const v = D[s.key][hoverI]; if (!isFinite(v)) continue; const txt = `${s.short || s.label} ${fmtv(v, s.dp ?? 0)}${s.unit || ''}`; const tw = ctx.measureText(txt).width, bx = xx + 8 + tw > w - pr ? xx - 8 - tw : xx + 8; ctx.fillStyle = 'rgba(5,6,8,.85)'; ctx.fillRect(bx - 3, yy - 7, tw + 6, 14); ctx.fillStyle = s.color; ctx.textAlign = 'left'; ctx.fillText(txt, bx, yy); yy += 14; } }
      y += ph + gapP;
    }
    // x axis
    ctx.fillStyle = C.faint; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
    const span = x1 - x0, st = nice(span / 8);
    for (let v = Math.ceil(x0 / st) * st; v <= x1; v += st) { const xx = X(v); ctx.fillText(cfg.xfmt ? cfg.xfmt(v) : fmtv(v, 0), xx, h - pb + 5); ctx.strokeStyle = 'rgba(255,255,255,.03)'; ctx.beginPath(); ctx.moveTo(xx + .5, pt); ctx.lineTo(xx + .5, h - pb); ctx.stroke(); }
    if (cfg.xlabel) { ctx.textAlign = 'right'; ctx.fillText(cfg.xlabel, w - pr, h - pb + 5); }
    if (hoverI >= 0) { const xx = X(x[hoverI]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(xx + .5, pt); ctx.lineTo(xx + .5, h - pb); ctx.stroke(); ctx.fillStyle = C.fg2; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(5,6,8,.9)'; const lab = cfg.xfmt ? cfg.xfmt(x[hoverI]) : fmtv(x[hoverI], 1); const tw = ctx.measureText(lab).width; ctx.fillRect(xx - tw / 2 - 4, h - pb + 2, tw + 8, 15); ctx.fillStyle = C.fg; ctx.fillText(lab, xx, h - pb + 5); }
  }
}
