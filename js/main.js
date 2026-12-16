/* Carbon Brake Lab · application shell: routing, the live simulator console, HUD and readouts.
   The 3D stage, the Data Lab and the reference pages load as separate modules. */
import { MATS, Sim, prepareTrack, clamp, lerp, kmh, ms, G, fmtN, fmtLap, airDensity } from './physics.js';
import { CARS, CAR_GROUPS, carById } from './data/cars.js';
import { TRACKS, trackById, TESTS, buildProgram, REFERENCES } from './data/tracks.js';
import { drawFace, drawSection, drawG, thermalCSS, fitCanvas, ramp, THERMAL, rgbStr } from './ui/viz.js';
import { Telemetry, C, hexA } from './ui/charts.js';
import { trackLayout, drawLayout } from './scene/layout.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const deg = T => `${fmtN(T)}<small>°C</small>`;
let gsap = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================================================================== state */
const S = {
  car: carById('f1-2025'), mode: 'track', run: 'monza', tests: { track: 'monza', test: 'fade' },
  matA: 'cc', matB: 'ccm', geo: { D: 278, t: 32, vent: 3 }, env: { amb: 28, alt: 162, air: 1, bias: 0.58, wet: false },
  P: { v0: ms(200), I: 1 }, ts: 1, playing: false, thermal: false, cam: 'chase', replay: null
};
let sim = null, stage = null, tele = null, lastEv = null, lastRail = 0, spinAng = 0, gTrail = [], teleT = -1;

/* ================================================================== routing */
const VIEWS = ['simulator', 'lab', 'data', 'learn', 'materials', 'course'];
const loaded = {};
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'simulator';
  for (const id of VIEWS) { const el = $('view-' + id); const on = id === v; if (on && el.hidden) { el.hidden = false; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); } else if (!on) el.hidden = true; }
  document.querySelectorAll('.nav a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (v === 'lab' && !loaded.lab) loaded.lab = import('./datalab.js').then(m => m.initLab(app)).catch(err => console.error(err));
  if (['data', 'learn', 'materials'].includes(v)) { loaded.pages ||= import('./pages.js'); loaded.pages.then(m => m.initPage(v, app)).catch(err => console.error(err)); }
  if (v === 'simulator') requestAnimationFrame(() => { tele && tele.draw(sim ? sim.t : 0); stage && stage.resize(); });
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ================================================================== UI builders */
function slider(parent, o) {
  const id = 'sl_' + o.key, w = document.createElement('div'); w.className = 'sl';
  w.innerHTML = `<div class="sl-top"><label for="${id}">${o.label}</label><output id="${id}_o"></output></div><input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.step}">${o.hint ? `<small>${o.hint}</small>` : ''}`;
  parent.appendChild(w);
  const inp = w.querySelector('input'), out = w.querySelector('output');
  const paint = () => { const p = (inp.value - o.min) / (o.max - o.min) * 100; inp.style.setProperty('--p', p + '%'); out.textContent = o.fmt(+inp.value); };
  inp.addEventListener('input', () => { paint(); o.on(+inp.value); });
  inp.addEventListener('change', () => o.commit && o.commit(+inp.value));
  const api = { el: w, set(v) { inp.value = v; paint(); }, show(b) { w.hidden = !b; } };
  api.set(o.value); return api;
}
function seg(sel, attr, fn) {
  const btns = [...document.querySelectorAll(sel + ' button')];
  btns.forEach(b => b.addEventListener('click', () => { btns.forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset[attr], b); }));
  return v => btns.forEach(x => x.setAttribute('aria-pressed', x.dataset[attr] === String(v)));
}

/* vehicle select */
const carSel = $('car');
carSel.innerHTML = CAR_GROUPS.map(g => `<optgroup label="${g}">${CARS.filter(c => c.group === g).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
for (const sel of [$('matA'), $('matB')]) sel.innerHTML = Object.values(MATS).map(m => `<option value="${m.key}">${m.short}</option>`).join('') + (sel.id === 'matB' ? '<option value="">None</option>' : '');

const SL = {};
SL.D = slider($('sl-geo'), { key: 'D', label: 'Disc diameter', min: 260, max: 440, step: 2, value: 278, fmt: v => `${v} mm`, on: v => { S.geo.D = v; }, commit: rebuild });
SL.t = slider($('sl-geo'), { key: 't', label: 'Disc thickness', min: 20, max: 46, step: 1, value: 32, fmt: v => `${v} mm`, on: v => { S.geo.t = v; }, commit: rebuild });
SL.air = slider($('sl-geo'), { key: 'air', label: 'Cooling duct opening', min: 30, max: 200, step: 5, value: 100, fmt: v => `${v}%`, hint: 'Air reaching the disc. Smaller ducts keep carbon warm; bigger ones stop overheating.', on: v => { S.env.air = v / 100; if (sim) sim.env.air = v / 100; } });
SL.bias = slider($('sl-geo'), { key: 'bias', label: 'Front brake bias', min: 50, max: 75, step: 0.5, value: 58, fmt: v => `${v.toFixed(1)}%`, on: v => { S.env.bias = v / 100; if (sim) sim.env.bias = v / 100; } });
SL.amb = slider($('sl-env'), { key: 'amb', label: 'Air temperature', min: -10, max: 45, step: 1, value: 28, fmt: v => `${v} °C`, on: v => { S.env.amb = v; if (sim) sim.env.amb = v; } });
SL.alt = slider($('sl-env'), { key: 'alt', label: 'Altitude', min: 0, max: 3000, step: 10, value: 162, fmt: v => `${fmtN(v)} m · ρ ${airDensity(v, S.env.amb).toFixed(2)}`, hint: 'Thin air cools less and gives less downforce, as in Mexico City.', on: v => { S.env.alt = v; if (sim) sim.env.alt = v; } });
SL.v0 = slider($('sl-env'), { key: 'v0', label: 'Test start speed', min: 50, max: 360, step: 5, value: 200, fmt: v => `${v} km/h`, on: v => { S.P.v0 = ms(v); }, commit: rebuild });
SL.I = slider($('sl-env'), { key: 'I', label: 'Pedal effort', min: 30, max: 100, step: 5, value: 100, fmt: v => `${v}%`, on: v => { S.P.I = v / 100; }, commit: rebuild });

function specHTML(c) {
  const pw = c.power / c.mass * 1000;
  return `<div><span>Mass</span><b>${fmtN(c.mass)} kg</b></div><div><span>Power</span><b>${fmtN(c.power)} kW</b></div>
    <div><span>Top speed</span><b>${fmtN(c.top)} km/h</b></div><div><span>Power / mass</span><b>${fmtN(pw)} W/kg</b></div>
    <div><span>Front disc</span><b>${c.D} × ${c.t} mm</b></div><div><span>Downforce ClA</span><b>${c.ClA.toFixed(2)} m²</b></div>
    <p>${esc(c.note)}</p>`;
}
function runListHTML() {
  if (S.mode === 'track') return TRACKS.map(t => `<button type="button" class="run-item" data-run="${t.id}" aria-pressed="${S.run === t.id}"><b>${esc(t.name)}</b><span>${(t.length / 1000).toFixed(2)} km</span><small>${esc(t.kind)} · ${esc(t.country)}${t.night ? ' · night' : ''}</small></button>`).join('');
  return Object.entries(TESTS).map(([id, t]) => `<button type="button" class="run-item" data-run="${id}" aria-pressed="${S.run === id}"><b>${esc(t.name)}</b><span>${esc(t.tag)}</span></button>`).join('');
}
function renderRunList() {
  $('runList').innerHTML = runListHTML();
  $('runList').querySelectorAll('.run-item').forEach(b => b.addEventListener('click', () => selectRun(b.dataset.run)));
  const d = S.mode === 'track' ? trackById(S.run) : TESTS[S.run];
  $('runDesc').innerHTML = S.mode === 'track' ? `${esc(d.full)}. Reference: ${esc(d.refLap.label)} ${fmtLap(d.refLap.t)}. ${d.corners.some(c => c.pub) ? 'Corners marked <span class="tag pub">pub</span> carry published braking figures.' : 'Corner speeds are estimates <span class="tag est">est</span>.'}` : esc(d.desc);
  SL.v0.show(S.mode === 'test' && ['stop', 'fade'].includes(S.run)); SL.I.show(S.mode === 'test' && ['stop', 'fade'].includes(S.run));
}
const setSegMode = seg('.setup .sec-h .seg', 'mode', m => { S.mode = m; S.run = S.tests[m]; S.replay = null; renderRunList(); selectRun(S.run); });
const setWet = seg('.setup [aria-label="Surface"]', 'wet', w => { S.env.wet = w === '1'; rebuild(); });
seg('#tscale', 'ts', v => { S.ts = +v; $('topRt').textContent = `${S.ts}×`; });
seg('#teleWin', 'w', v => { tele.win = +v; });
const setCamSeg = seg('#cams', 'cam', v => { S.cam = v; stage && stage.setCam(v); });

function selectCar(id, keepRun) {
  const c = carById(id); S.car = c; carSel.value = id;
  $('carSpec').innerHTML = specHTML(c);
  S.matA = c.mat; S.matB = c.mat === 'iron' ? 'ccm' : c.mat === 'ccm' ? 'iron' : 'ccm';
  S.geo = { D: c.D, t: c.t, vent: c.vent }; S.env.bias = c.bias;
  $('matA').value = S.matA; $('matB').value = S.matB;
  SL.D.set(c.D); SL.t.set(c.t); SL.bias.set(c.bias * 100);
  SL.v0.set(Math.round(Math.min(200, c.top * 0.62) / 5) * 5); S.P.v0 = ms(+$('sl_v0').value);
  if (!keepRun && S.mode === 'track') {
    // pick a circuit that suits the car when the current one is a poor match
    const best = c.cls === 'f1' || c.cls === 'proto' && c.id !== 'hyper963' && c.id !== 'lmp2' ? null : c.id === 'hyper963' || c.id === 'lmp2' ? 'lemans' : c.cls === 'gt3' ? 'spa' : c.cls === 'road' ? 'nordschleife' : null;
    if (c.cls === 'suv' || c.cls === 'hatch' || c.cls === 'van') { S.mode = 'test'; setSegMode('test'); S.run = c.cls === 'van' ? 'alpine' : 'ams10'; S.tests.test = S.run; renderRunList(); }
    else if (best && trackById(S.run)?.ref?.startsWith('f1')) { S.run = best; S.tests.track = best; renderRunList(); }
  }
  stage && stage.setCar(c);
  rebuild();
}
function selectRun(id) {
  S.run = id; S.tests[S.mode] = id; S.replay = null;
  $('runList').querySelectorAll('.run-item').forEach(b => b.setAttribute('aria-pressed', b.dataset.run === id));
  if (S.mode === 'track') { const t = trackById(id); S.env.amb = t.amb; S.env.alt = t.alt; }
  else { S.env.amb = id === 'cold' ? 4 : 20; S.env.alt = id === 'alpine' ? 1500 : 0; }
  SL.amb.set(S.env.amb); SL.alt.set(S.env.alt);
  renderRunList(); rebuild();
}
carSel.addEventListener('change', () => selectCar(carSel.value));
$('matA').addEventListener('change', e => { S.matA = e.target.value; rebuild(); });
$('matB').addEventListener('change', e => { S.matB = e.target.value || null; rebuild(); });

/* ================================================================== simulation */
function rebuild() {
  const car = S.car, o = { car, env: { ...S.env }, matA: S.matA, matB: S.matB || null, geo: { ...S.geo } };
  if (S.replay) { Object.assign(o, S.replay.setup); }
  else if (S.mode === 'track') { const tr = trackById(S.run); prepareTrack(tr, carById(tr.ref)); o.track = tr; o.prewarm = true; }
  else { o.program = buildProgram(S.run, car, S.P); }
  sim = new Sim(o);
  if (o.program?.startV) sim.v = o.program.startV;
  tele.clear(); teleT = -1; gTrail = []; lastEv = null;
  updateStatic();
  stage && stage.setRun(sim, o.track || null, S.replay ? 'replay' : S.mode);
  stage && stage.setBrake({ mat: S.matA, D: S.geo.D, t: S.geo.t, car });
  renderRail(true); renderStrip(); renderCorners(true); renderLog(true);
  tele.legend($('teleLegend'));
}
function updateStatic() {
  const car = S.car, name = S.replay ? S.replay.name : S.mode === 'track' ? trackById(S.run).name : TESTS[S.run].name;
  $('stageTitle').innerHTML = `<em>Live twin</em>${esc(car.name)} <span>· ${esc(name)}</span>`;
  $('discName').textContent = `${MATS[S.matA].short} · Ø${S.geo.D} × ${S.geo.t} mm · ${fmtN(sim.A.mass, 1)} kg`;
  $('cmpRow').hidden = !sim.B;
  if (sim.B) { $('cmpName').textContent = `${sim.B.m.short} disc, same size`; $('cmpSw').style.background = sim.B.m.look.base; }
  $('hudRegenRow').hidden = !car.regen;
  $('stripTitle').textContent = S.mode === 'track' && !S.replay ? 'Lap map' : S.replay ? 'Session' : 'Stops';
  renderRef();
  document.title = `${car.name} · ${name} · Carbon Brake Lab`;
}
function setPlaying(p) {
  S.playing = p; const b = $('play');
  b.innerHTML = p ? '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="3" height="10" fill="currentColor"/><rect x="9.5" y="3" width="3" height="10" fill="currentColor"/></svg>Pause' : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>Run twin';
  $('liveChip').classList.toggle('on', p); $('liveTxt').textContent = p ? 'Twin live' : 'Twin paused';
}
$('play').addEventListener('click', () => setPlaying(!S.playing));
$('reset').addEventListener('click', () => { rebuild(); });
$('thermal').addEventListener('click', e => { S.thermal = !S.thermal; e.currentTarget.setAttribute('aria-pressed', S.thermal); stage && stage.setThermal(S.thermal); renderRail(true); });
addEventListener('keydown', e => { if (e.target.closest('input,select,textarea')) return; if (location.hash && location.hash !== '#simulator') return; if (e.code === 'Space') { e.preventDefault(); setPlaying(!S.playing); } if (e.key === 'i') $('thermal').click(); if (e.key === 'r') rebuild(); });

/* ================================================================== telemetry */
tele = new Telemetry($('teleCv'), [
  { title: 'Speed', h: 1, l: { min: 0, max: 100, auto: true }, series: [{ key: 'v', label: 'Speed', short: 'v', unit: ' km/h', color: C.cool2, fill: true, alpha: .22 }] },
  { title: 'Pedals', h: 0.55, l: { min: 0, max: 100 }, series: [{ key: 'b', label: 'Brake', short: 'brk', unit: '%', color: C.crit, fill: true, alpha: .35 }, { key: 'thr', label: 'Throttle', short: 'thr', unit: '%', color: C.ok, w: 1.1 }] },
  { title: 'Temps °C', h: 1.7, l: { min: 0, max: 400, auto: true }, refs: () => sim ? [{ v: sim.A.m.optHi, label: `${sim.A.m.short} window top ${sim.A.m.optHi}°`, color: C.warn }, { v: sim.A.m.tMax, label: `limit ${sim.A.m.tMax}°`, color: C.crit }] : [],
    series: [{ key: 'Ts', label: 'Disc face', short: 'face', unit: '°', color: C.heat, w: 1.8 }, { key: 'Tmax', label: 'Face peak', short: 'peak', unit: '°', color: C.heat2, w: 1, dash: [2, 3] }, { key: 'Tc', label: 'Disc core', short: 'core', unit: '°', color: '#c0581a', w: 1.2 },
      { key: 'TB', label: 'Comparison face', short: 'cmp', unit: '°', color: C.cool, w: 1.4, when: () => !!sim?.B }, { key: 'Tpad', label: 'Pad', short: 'pad', unit: '°', color: C.violet, w: 1.1 }, { key: 'Tfl', label: 'Fluid', short: 'fluid', unit: '°', color: C.pink, w: 1.1 }] },
  { title: 'μ · kW', h: 0.85, l: { min: 0, max: 0.7, dp: 2 }, r: { min: 0, max: 200, auto: true },
    series: [{ key: 'mu', label: 'Friction μ', short: 'μ', color: C.warn, dp: 2, w: 1.5 }, { key: 'muB', label: 'μ comparison', short: 'μ cmp', color: C.cool, dp: 2, w: 1, dash: [4, 3], when: () => !!sim?.B }, { key: 'q', label: 'Heat in (kW)', short: 'in', unit: ' kW', color: C.heat, axis: 'r', fill: true, alpha: .16, w: 1 }] }
]);
tele.legend($('teleLegend'));
function teleRow() {
  const A = sim.A, B = sim.B;
  return { v: kmh(sim.v), b: sim.b * 100, thr: sim.thr * 100, Ts: A.Ts, Tmax: A.Tmax, Tc: A.Tc, TB: B ? B.Ts : NaN, Tpad: A.Tpad, Tfl: A.Tfluid, mu: A.mu, muB: B ? B.mu : NaN, q: A.qin / 1000 };
}

/* ================================================================== brake rail */
$('cscale').style.background = thermalCSS();
const statusCls = { ok: 'ok', warn: 'warn', crit: 'crit', cool: 'cool', heat: 'heat', violet: 'violet' };
function renderRail(force) {
  if (!sim) return;
  const A = sim.A, B = sim.B, m = A.m, spin = sim.v / (S.geo.D / 2000 * 1.7);
  drawFace($('faceCv'), A, spinAng, spin, { thermal: S.thermal });
  drawSection($('secCv'), A, { thermal: true });
  const tcol = T => T > m.tMax ? 'var(--crit)' : T > m.optHi ? 'var(--warn)' : T < m.optLo ? 'var(--cool-2)' : 'var(--fg)';
  $('rTs').innerHTML = deg(A.Ts); $('rTs').style.color = tcol(A.Ts);
  $('rTc').innerHTML = deg(A.Tc);
  $('rMu').innerHTML = `${A.mu.toFixed(2)}<small>${A.fade < 0.97 ? ` ${fmtN((A.fade - 1) * 100)}%` : ''}</small>`; $('rMu').style.color = A.fade < 0.85 ? 'var(--crit)' : A.fade < 0.95 ? 'var(--warn)' : 'var(--fg)';
  $('rPk').innerHTML = deg(A.peak);
  $('rPad').innerHTML = deg(A.Tpad);
  $('rFl').innerHTML = `${fmtN(A.Tfluid)}<small>/ ${A.fluid.dry}°</small>`; const fr = clamp(A.Tfluid / A.fluid.dry, 0, 1); $('rFlBar').style.width = fr * 100 + '%'; $('rFlBar').style.background = fr > 0.85 ? 'var(--crit)' : fr > 0.7 ? 'var(--warn)' : 'var(--cool)';
  $('rIn').innerHTML = A.qin > 1e6 ? `${(A.qin / 1e6).toFixed(2)}<small>MW</small>` : `${fmtN(A.qin / 1000)}<small>kW</small>`;
  $('rPe').innerHTML = `${fmtN(sim.pedalEffort * 100)}<small>%</small>`;
  $('rSt').innerHTML = `${fmtN(A.sr * 100)}<small>% UTS</small>`; $('rSt').style.color = A.sr > 0.6 ? 'var(--crit)' : A.sr > 0.35 ? 'var(--warn)' : 'var(--fg)';
  $('rFa').innerHTML = `${A.fat < 0.01 ? A.fat.toFixed(4) : A.fat.toFixed(2)}<small>%</small>`;
  $('rOx').innerHTML = m.oxA ? `${A.ox < 0.01 ? A.ox.toFixed(4) : A.ox.toFixed(3)}<small>%</small>` : '<small>n/a</small>';
  $('rPw').innerHTML = `${A.padWear < 0.01 ? A.padWear.toFixed(4) : A.padWear.toFixed(3)}<small>mm</small>`;
  const tot = Math.max(1, A.qconv + A.qvent + A.qrad);
  $('fConv').style.width = A.qconv / tot * 100 + '%'; $('fVent').style.width = A.qvent / tot * 100 + '%'; $('fRad').style.width = A.qrad / tot * 100 + '%';
  $('rOut').textContent = `${fmtN(A.qout / 1000, 1)} kW out`;
  $('chipsA').innerHTML = A.status().map(([t, c]) => `<span class="chip ${statusCls[c]}">${t}</span>`).join('');
  if (B) { const d = B.Ts - A.Ts; $('cmpV').innerHTML = `${fmtN(B.Ts)}°<small>${d >= 0 ? '+' : ''}${fmtN(d)}°</small>`; $('cmpSub').textContent = `μ ${B.mu.toFixed(2)} · ${B.status()[0][0].toLowerCase()} · ${fmtN(B.mass, 1)} kg`; }
  $('nowText').innerHTML = narrative();
}
function narrative() {
  const A = sim.A, m = A.m, ph = sim.phase(), v = kmh(sim.v);
  const w = A.Ts > m.tMax ? `<b style="color:var(--crit)">over its ${m.tMax} °C limit</b>` : A.Ts > m.optHi ? `<b style="color:var(--warn)">above its working window</b> (${m.optLo}–${m.optHi} °C)` : A.Ts < m.optLo ? `<b style="color:var(--cool-2)">below its working window</b>, so grip is down` : `inside its ${m.optLo}–${m.optHi} °C window`;
  if (ph === 'Braking') return `Braking at <b>${(-sim.acc / G).toFixed(1)} g</b> from ${fmtN(v)} km/h. <b>${A.qin > 1e6 ? (A.qin / 1e6).toFixed(2) + ' MW' : fmtN(A.qin / 1000) + ' kW'}</b> is going into this disc; the face is at ${fmtN(A.Ts)} °C, ${w}.`;
  if (ph === 'Stopped') return `Stopped. No airflow now, so the disc cools only by radiation and natural convection, and heat soaks into the caliper and fluid (${fmtN(A.Tfluid)} °C).`;
  if (ph === 'Descending') return `Holding speed downhill: the brakes absorb the car's height energy continuously. The face is at ${fmtN(A.Ts)} °C, ${w}.`;
  return `${ph} at ${fmtN(v)} km/h. Air is taking <b>${fmtN(A.qout / 1000)} kW</b> out of the disc; the face is at ${fmtN(A.Ts)} °C, ${w}.`;
}
function renderLog(force) {
  if (!sim) return;
  const top = sim.events[0]; if (!force && top === lastEv) return; lastEv = top;
  $('log').innerHTML = sim.events.length ? sim.events.slice(0, 40).map(e => `<li class="${e.cls}"><time>${fmtClock(e.t)}</time><span>${esc(e.text)}</span></li>`).join('') : '<li class="empty">Nothing yet.</li>';
  $('evCount').textContent = `${sim.events.length} events`;
  if (!force && gsap && !reduced) gsap.from('#log li:first-child', { opacity: 0, x: -8, duration: .35 });
}
const fmtClock = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };

/* ================================================================== lap strip and corner table */
function tColor(T) { return rgbStr(ramp(THERMAL, T)); }
function renderStrip() {
  if (!sim) return;
  const c = $('stripCv'), { ctx, w, h } = fitCanvas(c); ctx.clearRect(0, 0, w, h);
  ctx.font = '10px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
  if (sim.track) {
    const tr = sim.track, P = sim.P, lay = trackLayout(tr), mapW = Math.min(h * 1.25, w * 0.32);
    const last = {}; for (const r of sim.cornerLog) last[r.name] = r;
    const zones = P.corners.filter(k => k.brakeDist > 5).map(k => ({ s0: k.brakeStart, s1: k.at, color: last[k.name] ? tColor(last[k.name].T) : 'rgba(255,122,26,.45)' }));
    const Pm = drawLayout(ctx, lay, { x: 0, y: 0, w: mapW, h }, { zones });
    const p = lay.at(sim.s), [px, py] = Pm(p.x, p.y);
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    // speed profile against distance
    const x0 = mapW + 34, x1 = w - 8, y0 = 10, y1 = h - 18, vmax = Math.max(...P.v) * 3.6 * 1.05;
    const X = s => x0 + s / P.L * (x1 - x0), Y = v => y1 - v / vmax * (y1 - y0);
    ctx.strokeStyle = C.line; for (let k = 0; k <= 3; k++) { const yy = Math.round(y0 + (y1 - y0) * k / 3) + .5; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke(); ctx.fillStyle = C.faint; ctx.textAlign = 'right'; ctx.fillText(fmtN(vmax * (1 - k / 3)), x0 - 5, yy); }
    for (const k of P.corners) { if (k.brakeDist <= 5) continue; const r = last[k.name]; ctx.fillStyle = r ? hexA('#ff7a1a', 0.1) : 'rgba(255,255,255,.03)'; ctx.fillRect(X(k.brakeStart), y0, X(k.at) - X(k.brakeStart), y1 - y0); ctx.fillStyle = r ? tColor(r.T) : '#3a4350'; ctx.fillRect(X(k.brakeStart), y1 + 2, Math.max(2, X(k.at) - X(k.brakeStart)), 4); }
    ctx.beginPath(); for (let i = 0; i < P.n; i += 2) { const xx = X(i * 2), yy = Y(P.v[i] * 3.6); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.strokeStyle = C.cool2; ctx.lineWidth = 1.3; ctx.stroke();
    // published entry speeds
    for (const k of P.corners) if (k.pub?.vIn) { const xx = X(k.brakeStart), yy = Y(k.pub.vIn); ctx.strokeStyle = C.ok; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xx - 4, yy); ctx.lineTo(xx + 4, yy); ctx.stroke(); }
    const sl = ((sim.s % P.L) + P.L) % P.L; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(sl) + .5, y0); ctx.lineTo(X(sl) + .5, y1); ctx.stroke();
    ctx.fillStyle = C.faint; ctx.textAlign = 'left'; ctx.fillText('km/h · lap distance →', x0, h - 6); ctx.textAlign = 'right'; ctx.fillStyle = C.ok; ctx.fillText('— published entry speed', x1, h - 6);
    const lt = sim.lapTimes, best = lt.length ? Math.min(...lt) : null;
    $('lapInfo').textContent = `Lap ${sim.lap + 1} · last ${lt.length ? fmtLap(lt[lt.length - 1]) : '–'} · best ${best ? fmtLap(best) : '–'} · model ${fmtLap(P.lapTime)}`;
  } else {
    const stops = sim.stops || [], n = Math.max(stops.length, 1), bw = Math.min(46, (w - 60) / Math.max(n, 8));
    const Tm = Math.max(sim.A.m.tMax, ...stops.map(s => s.T)) * 1.05, x0 = 44, y0 = 10, y1 = h - 20, Y = T => y1 - T / Tm * (y1 - y0);
    ctx.strokeStyle = C.line; for (let k = 0; k <= 4; k++) { const T = Tm * k / 4, yy = Math.round(Y(T)) + .5; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(w - 8, yy); ctx.stroke(); ctx.fillStyle = C.faint; ctx.textAlign = 'right'; ctx.fillText(fmtN(T), x0 - 5, yy); }
    const lim = Y(sim.A.m.tMax); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.crit; ctx.beginPath(); ctx.moveTo(x0, lim); ctx.lineTo(w - 8, lim); ctx.stroke(); ctx.setLineDash([]);
    stops.forEach((s, i) => { const x = x0 + 8 + i * (bw + 4); ctx.fillStyle = tColor(s.T); ctx.fillRect(x, Y(s.T), bw, y1 - Y(s.T)); ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + bw / 2, h - 10); });
    if (!stops.length) { ctx.fillStyle = C.faint; ctx.textAlign = 'center'; ctx.fillText(S.replay ? 'Replaying uploaded data' : 'Peak disc temperature of each stop appears here', w / 2, h / 2); }
    ctx.textAlign = 'right'; ctx.fillStyle = C.crit; ctx.fillText(`limit ${sim.A.m.tMax} °C`, w - 10, lim - 8);
    $('lapInfo').textContent = S.replay ? `${fmtClock(sim.t)} / ${fmtClock(sim.replay.t[sim.replay.t.length - 1])}` : `${stops.length} stops · ${fmtClock(sim.t)}`;
  }
}
let cornerSig = '';
function renderCorners(force) {
  if (!sim) return;
  const tb = $('cornerTbl');
  if (sim.track) {
    const P = sim.P, last = {}; for (const r of sim.cornerLog) last[r.name] = r;
    const sig = sim.cornerLog.length + ':' + sim.cornerI; if (!force && sig === cornerSig) return; cornerSig = sig;
    const pv = (tw, pub, unit = '', dp = 0) => `${tw != null ? fmtN(tw, dp) : '–'}${pub != null ? `<span class="d cell-pub">${fmtN(pub, dp)}${unit}</span>` : ''}`;
    tb.innerHTML = `<thead><tr><th>Corner</th><th class="n">Entry km/h</th><th class="n">Apex</th><th class="n">Brake m</th><th class="n">Peak g</th><th class="n">Peak disc</th><th class="n">Energy</th></tr></thead><tbody>${P.corners.filter(k => k.brakeDist > 5).map(k => { const r = last[k.name], p = k.pub || {};
      return `<tr class="${P.corners[sim.cornerI] === k ? 'hl' : ''}"><td>${esc(k.name)} ${k.pub ? '<span class="tag pub">pub</span>' : '<span class="tag est">est</span>'}</td><td class="n">${pv(r ? kmh(r.vIn) : kmh(k.vEntry), p.vIn)}</td><td class="n">${pv(r ? kmh(r.vOut) : kmh(k.vMinCar), p.vOut)}</td><td class="n">${pv(r ? r.dist : k.brakeDist, p.dist)}</td><td class="n">${pv(r ? r.g : null, p.g, '', 1)}</td><td class="n" style="color:${r ? tColor(r.T) : ''}">${r ? fmtN(r.T) + '°' : '–'}</td><td class="n">${r ? fmtN(r.E / 1000) + ' kJ' : '–'}</td></tr>`; }).join('')}</tbody>`;
  } else {
    const st = sim.stops || []; const sig = 's' + st.length; if (!force && sig === cornerSig) return; cornerSig = sig;
    tb.innerHTML = `<thead><tr><th>Stop</th><th class="n">From</th><th class="n">To</th><th class="n">Distance</th><th class="n">Time</th><th class="n">Peak g</th><th class="n">Peak disc</th><th class="n">μ / ref</th></tr></thead><tbody>${st.length ? st.map(s => `<tr><td>${esc(s.name)}</td><td class="n">${fmtN(kmh(s.vIn))}</td><td class="n">${fmtN(kmh(s.vOut))}</td><td class="n">${fmtN(s.dist, 1)} m</td><td class="n">${s.time.toFixed(2)} s</td><td class="n">${s.g.toFixed(2)}</td><td class="n" style="color:${tColor(s.T)}">${fmtN(s.T)}°</td><td class="n">${fmtN(s.fade * 100)}%</td></tr>`).join('') : '<tr><td colspan="8" class="hint">Stops will be listed as they happen.</td></tr>'}</tbody>`;
  }
}
function renderRef() {
  const el = $('refPanel');
  if (S.replay) { el.innerHTML = `<p class="hint">Replaying <b>${esc(S.replay.name)}</b> from the Data Lab. The speed trace comes from the file; the brake temperatures are the twin's prediction.</p>`; return; }
  if (S.mode === 'track') {
    const t = trackById(S.run), refCar = carById(t.ref);
    el.innerHTML = `<div class="spec" style="margin-bottom:10px"><div><span>Circuit</span><b>${esc(t.full)}</b></div><div><span>Length</span><b>${fmtN(t.length)} m</b></div><div><span>Altitude</span><b>${fmtN(t.alt)} m</b></div><div><span>${esc(t.refLap.label)}</span><b>${fmtLap(t.refLap.t)}</b></div><div><span>Reference car</span><b>${esc(refCar.name)}</b></div><div><span>Braking zones</span><b>${t.corners.length}</b></div></div>
      <ul class="steps" style="gap:6px">${t.facts.map(f => `<li><span>${esc(f)}</span></li>`).join('')}</ul>
      ${t.refTemps ? `<p class="note" style="margin-top:10px"><b>Published temperatures:</b> average ≈${t.refTemps.avg} °C, peaks above ${fmtN(t.refTemps.peak)} °C.</p>` : ''}
      <div class="src" style="margin-top:10px">${t.sources.map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>`;
  } else {
    const t = TESTS[S.run], refs = REFERENCES.filter(r => /road|Warm|mass|Alpine|C\/SiC/i.test(r.topic)).slice(0, 4);
    el.innerHTML = `<p style="margin-bottom:10px">${esc(t.desc)}</p><ul class="steps" style="gap:6px">${refs.map(r => `<li><span><b>${esc(r.topic)}.</b> ${esc(r.fact)} <a href="${r.src[1]}" target="_blank" rel="noopener" class="hint">${esc(r.src[0])} ↗</a></span></li>`).join('')}</ul>`;
  }
}

/* ================================================================== HUD */
function renderHUD() {
  const v = kmh(sim.v), g = -sim.acc / G;
  $('hudSpeed').textContent = fmtN(v);
  const ph = sim.phase(); const pe = $('hudPhase'); pe.textContent = ph; pe.classList.toggle('braking', ph === 'Braking');
  $('hudG').textContent = `${g >= 0 ? '' : '+'}${Math.abs(g).toFixed(2)} g`;
  $('hudBrake').style.width = sim.b * 100 + '%'; $('hudBrakeV').textContent = fmtN(sim.b * 100) + '%';
  $('hudThr').style.width = sim.thr * 100 + '%'; $('hudThrV').textContent = fmtN(sim.thr * 100) + '%';
  if (S.car.regen) { $('hudRegen').style.width = clamp(sim.regenP / (S.car.regen * 1000), 0, 1) * 100 + '%'; $('hudRegenV').textContent = fmtN(sim.regenP / 1000) + ' kW'; }
  gTrail.push(g); if (gTrail.length > 50) gTrail.shift();
  drawG($('gmeter'), g, gTrail);
  const lap = sim.track ? `<span>Lap <b>${sim.lap + 1}</b></span><span>Last <b>${sim.lapTimes.length ? fmtLap(sim.lapTimes.at(-1)) : '–'}</b></span>` : '';
  $('hudInfo').innerHTML = `<span><b>${esc(S.car.name)}</b></span>${lap}<span>Disc <b style="color:${tColor(sim.A.Ts)}">${fmtN(sim.A.Ts)}°</b></span><span>Air <b>${fmtN(sim.env.amb)}°</b></span>${S.env.wet ? '<span><b style="color:var(--cool-2)">WET</b></span>' : ''}`;
  $('topClock').textContent = fmtClock(sim.t);
}

/* ================================================================== main loop */
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtR = Math.min(0.06, (now - last) / 1000); last = now;
  const visible = !$('view-simulator').hidden;
  if (!sim) return;
  if (S.playing && !sim.done) {
    const h = S.ts > 4 ? 1 / 120 : 1 / 240; acc += dtR * S.ts; let n = 0;
    while (acc >= h && n < 2400) { sim.step(h); acc -= h; n++; if (sim.t - teleT >= 0.1) { tele.push(sim.t, teleRow()); teleT = sim.t; } if (sim.done) break; }
    if (sim.done) { setPlaying(false); sim.log(sim.t, 'ok', S.replay ? 'Replay finished.' : 'Run complete.'); }
  }
  const wheelR = S.car.cls === 'f1' || S.car.cls === 'proto' ? 0.36 : 0.34;
  const omega = sim.v / wheelR; spinAng += omega * dtR * (S.playing ? Math.min(S.ts, 1) : 0);
  if (!visible) return;
  stage && stage.render(sim, dtR, { playing: S.playing, ts: S.ts, omega });
  renderHUD();
  if (now - lastRail > 90) { lastRail = now; renderRail(); renderLog(); renderCorners(); renderStrip(); tele.draw(sim.t); }
}

/* ================================================================== 3-D stage (separate module so the console still works without WebGL) */
function load3D() {
  $('loadTxt').textContent = 'Loading 3D engine';
  import('./scene/stage3d.js').then(async m => {
    stage = await m.createStage({ main: $('trackCv'), pip: $('brakeCv'), pipBox: $('pip'), stageEl: $('stage'), onStatus: t => $('loadTxt').textContent = t });
    stage.setCar(S.car); stage.setRun(sim, sim.track || null, S.replay ? 'replay' : S.mode); stage.setBrake({ mat: S.matA, D: S.geo.D, t: S.geo.t, car: S.car }); stage.setCam(S.cam); stage.setThermal(S.thermal);
    const ld = $('loading'); if (gsap && !reduced) gsap.to(ld, { opacity: 0, duration: .6, onComplete: () => ld.hidden = true }); else ld.hidden = true;
  }).catch(err => { console.error(err); $('loadTxt').textContent = '3D view unavailable on this device. The twin still runs.'; $('loading').querySelector('i').hidden = true; });
}
$('pip').addEventListener('click', () => { $('stage').classList.toggle('swapped'); stage && stage.swap(); });

/* ================================================================== public API for the other modules */
export const app = {
  S, get sim() { return sim; },
  openSim({ car, track, test, mat }) {
    location.hash = '#simulator';
    if (car) selectCar(car, true);
    if (mat) { S.matA = mat; $('matA').value = mat; }
    if (track) { S.mode = 'track'; setSegMode('track'); S.tests.track = track; S.run = track; selectRun(track); }
    else if (test) { S.mode = 'test'; setSegMode('test'); S.tests.test = test; S.run = test; selectRun(test); }
    else rebuild();
    setPlaying(true);
  },
  loadReplay(o) {
    // o: { name, car, matA, geo, env, replay, calib }
    S.replay = { name: o.name, setup: { replay: o.replay, car: o.car, matA: o.matA, matB: o.matB ?? null, geo: o.geo, env: o.env, calib: o.calib, prewarm: false } };
    S.car = o.car; S.matA = o.matA; S.geo = { ...o.geo }; S.env = { ...S.env, ...o.env };
    $('carSpec').innerHTML = specHTML(o.car); $('matA').value = o.matA;
    location.hash = '#simulator'; S.mode = 'test';
    stage && stage.setCar(o.car);
    rebuild(); setPlaying(true);
  }
};
window.brakeLab = app;

/* ================================================================== boot */
selectCar('f1-2025', true); renderRunList(); selectRun('monza'); setPlaying(false);
route(); requestAnimationFrame(frame);
import('gsap').then(m => { gsap = m.gsap || m.default; window.gsap = gsap; intro(); }).catch(() => {});
function intro() { if (reduced || !gsap) return; gsap.from('.sim > *', { opacity: 0, y: 14, duration: .7, stagger: .07, ease: 'power3.out', clearProps: 'all' }); }
load3D();
