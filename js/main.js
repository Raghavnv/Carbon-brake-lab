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
  matA: 'cc', matB: 'ccm', side: false, cmp: { D: 278, t: 32, air: 1 }, geo: { D: 278, t: 32, vent: 3 }, env: { amb: 28, alt: 162, air: 1, bias: 0.58, wet: false },
  P: { v0: ms(200), I: 1 }, ts: 1, playing: false, thermal: false, cam: 'chase', replay: null
};
let REC = [], sim = null, stage = null, tele = null, lastEv = null, lastRail = 0, spinAng = 0, gTrail = [], teleT = -1;

/* ================================================================== routing */
const VIEWS = ['simulator', 'lab', 'data', 'learn', 'materials', 'course'];
const loaded = {};
function route() {
  const hv = location.hash.slice(1).split('?')[0], v = VIEWS.includes(hv) ? hv : 'simulator';
  for (const id of VIEWS) { const el = $('view-' + id); const on = id === v; if (on && el.hidden) { el.hidden = false; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); } else if (!on) el.hidden = true; }
  document.querySelectorAll('.nav a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (v === 'lab' && !loaded.lab) loaded.lab = import('./datalab.js').then(m => m.initLab(app)).catch(err => console.error(err));
  if (['data', 'learn', 'materials'].includes(v)) { loaded.pages ||= import('./pages.js'); loaded.pages.then(m => m.initPage(v, app)).catch(err => console.error(err)); }
  if (v === 'simulator') requestAnimationFrame(() => { tele && tele.draw(sim ? sim.t : 0); stage && stage.resize(); });
  if (route.done) window.scrollTo(0, 0); route.done = true;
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
for (const sel of [$('matA'), $('matB')]) sel.innerHTML = Object.values(MATS).map(m => `<option value="${m.key}">${m.short}</option>`).join('') + '';

const SL = {};
SL.D = slider($('sl-geo'), { key: 'D', label: 'Disc diameter', min: 260, max: 440, step: 2, value: 278, fmt: v => `${v} mm`, on: v => { S.geo.D = v; }, commit: rebuild });
SL.t = slider($('sl-geo'), { key: 't', label: 'Disc thickness', min: 20, max: 46, step: 1, value: 32, fmt: v => `${v} mm`, on: v => { S.geo.t = v; }, commit: rebuild });
SL.air = slider($('sl-geo'), { key: 'air', label: 'Cooling duct opening', min: 30, max: 200, step: 5, value: 100, fmt: v => `${v}%`, hint: 'Air reaching the disc. Smaller ducts keep carbon warm; bigger ones stop overheating.', on: v => { S.env.air = v / 100; if (sim) sim.env.air = v / 100; } });
SL.bias = slider($('sl-geo'), { key: 'bias', label: 'Front brake bias', min: 50, max: 75, step: 0.5, value: 58, fmt: v => `${v.toFixed(1)}%`, on: v => { S.env.bias = v / 100; if (sim) sim.env.bias = v / 100; } });
SL.amb = slider($('sl-env'), { key: 'amb', label: 'Air temperature', min: -10, max: 45, step: 1, value: 28, fmt: v => `${v} °C`, on: v => { S.env.amb = v; if (sim) sim.env.amb = v; } });
SL.alt = slider($('sl-env'), { key: 'alt', label: 'Altitude', min: 0, max: 3000, step: 10, value: 162, fmt: v => `${fmtN(v)} m · ρ ${airDensity(v, S.env.amb).toFixed(2)}`, hint: 'Thin air cools less and gives less downforce, as in Mexico City.', on: v => { S.env.alt = v; if (sim) sim.env.alt = v; } });
SL.cD = slider($('sl-cmp'), { key: 'cD', label: 'Compared disc diameter', min: 260, max: 440, step: 2, value: 278, fmt: v => `${v} mm`, on: v => { S.cmp.D = v; }, commit: rebuild });
SL.ct = slider($('sl-cmp'), { key: 'ct', label: 'Compared disc thickness', min: 20, max: 46, step: 1, value: 32, fmt: v => `${v} mm`, on: v => { S.cmp.t = v; }, commit: rebuild });
SL.cair = slider($('sl-cmp'), { key: 'cair', label: 'Compared cooling duct opening', min: 30, max: 200, step: 5, value: 100, fmt: v => `${v}%`, hint: 'Same as the main disc at first. Change one thing at a time to see its effect.', on: v => { S.cmp.air = v / 100; if (sim) sim.env.airB = v / 100; } });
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
const setSegMode = seg('#modeSeg', 'mode', m => { S.mode = m; S.run = S.tests[m]; S.replay = null; renderRunList(); selectRun(S.run); });
const setWet = seg('#wetSeg', 'wet', w => { S.env.wet = w === '1'; rebuild(); });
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
  S.cmp = { D: c.D, t: c.t, air: 1 }; SL.cD.set(c.D); SL.ct.set(c.t); SL.cair.set(100);
  SL.v0.set(Math.round(Math.min(200, c.top * 0.62) / 5) * 5); S.P.v0 = ms(+$('sl_v0').value);
  if (!keepRun) {
    // keep the run sensible for the new car: race cars belong on a circuit, heavy road vehicles on road tests
    const race = ['f1', 'proto', 'gt3'].includes(c.cls) || c.body === 'stock';
    const roadOnly = ['suv', 'hatch', 'van'].includes(c.cls);
    const bestTrack = c.cls === 'f1' ? (S.mode === 'track' && trackById(S.run)?.ref?.startsWith('f1') ? S.run : 'monza') : c.id === 'hyper963' || c.id === 'lmp2' ? 'lemans' : c.cls === 'gt3' || c.body === 'stock' ? 'spa' : 'nordschleife';
    if (roadOnly) { if (S.mode !== 'test' || !['ams10', 'alpine', 'city', 'cold', 'stop', 'fade', 'dyno', 'vmax'].includes(S.run)) { S.mode = 'test'; S.run = c.cls === 'van' ? 'alpine' : 'ams10'; } }
    else if (race && S.mode === 'test' && ['ams10', 'alpine', 'city', 'cold', 'dyno'].includes(S.run)) { S.mode = 'track'; S.run = bestTrack; }
    else if (S.mode === 'track' && c.cls !== 'f1' && trackById(S.run)?.ref?.startsWith('f1')) S.run = bestTrack;
    S.tests[S.mode] = S.run; setSegMode(S.mode); renderRunList();
    if (S.mode === 'track') { const t = trackById(S.run); S.env.amb = t.amb; S.env.alt = t.alt; SL.amb.set(t.amb); SL.alt.set(t.alt); }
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
function brakeSpecs() { return [{ mat: S.matA, D: S.geo.D, t: S.geo.t, car: S.car }, S.side && S.matB ? { mat: S.matB, D: S.cmp.D, t: S.cmp.t } : null]; }
function setSide(on) {
  S.side = on; if (on && !S.matB) S.matB = S.matA === 'iron' ? 'ccm' : 'iron';
  $('sideBtn').setAttribute('aria-pressed', on); $('sideBtn').lastChild.textContent = on ? 'Show one brake' : 'Compare two brakes';
  $('studio').classList.toggle('compare', on); $('mainHero').classList.toggle('cmp', on); requestAnimationFrame(() => stage && stage.resize()); $('vsCards').hidden = !on; $('h2h').hidden = !on;
  stage && stage.setBrake(...brakeSpecs()); renderRail(true);
}
$('sideBtn').addEventListener('click', () => setSide(!S.side));

/* ================================================================== simulation */
function rebuild() {
  const car = S.car, o = { car, env: { ...S.env, airB: S.cmp.air }, matA: S.matA, matB: S.matB || null, geo: { ...S.geo }, geoB: { ...S.geo, D: S.cmp.D, t: S.cmp.t } };
  if (S.replay) { Object.assign(o, S.replay.setup); }
  else if (S.mode === 'track') { const tr = trackById(S.run); prepareTrack(tr, carById(tr.ref)); o.track = tr; o.prewarm = true; }
  else { o.program = buildProgram(S.run, car, S.P); }
  sim = new Sim(o);
  if (o.program?.startV) sim.v = o.program.startV;
  tele.clear(); REC = []; teleT = -1; gTrail = []; lastEv = null;
  updateStatic();
  stage && stage.setRun(sim, o.track || null, S.replay ? 'replay' : S.mode);
  stage && stage.setBrake(...brakeSpecs());
  renderRail(true); renderStrip(); renderCorners(true); renderLog(true); renderReport();
  tele.legend($('teleLegend'));
}
function updateStatic() {
  const car = S.car, name = S.replay ? S.replay.name : S.mode === 'track' ? trackById(S.run).name : TESTS[S.run].name;
  $('discName').textContent = `${MATS[S.matA].short} disc · Ø${S.geo.D} × ${S.geo.t} mm`;
  $('ctxRunK').textContent = S.replay ? 'Replay' : S.mode === 'track' ? 'Circuit' : 'Test';
  $('ctxRun').textContent = name; $('ctxCar').textContent = car.name;
  buildThermo(); updateCtx();
  $('cmpRow').hidden = !sim.B;
  if (sim.B) { $('cmpName').textContent = `${sim.B.m.short} disc, Ø${S.cmp.D} × ${S.cmp.t} mm`; $('cmpSw').style.background = sim.B.m.look.base; }
  $('hudRegenRow').hidden = !car.regen;
  $('lapTabName').textContent = S.mode === 'track' && !S.replay ? 'Lap & corners' : S.replay ? 'Session' : 'Stops';
  renderRef();
  document.title = `${car.name} · ${name} · Carbon Brake Lab`;
}
function setPlaying(p) {
  S.playing = p; const b = $('play');
  b.innerHTML = p ? '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="3" height="10" fill="currentColor"/><rect x="9.5" y="3" width="3" height="10" fill="currentColor"/></svg>Pause' : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>Run twin';
  $('liveChip').classList.toggle('on', p); $('liveTxt').textContent = p ? 'Twin live' : 'Twin paused';
}
$('play').addEventListener('click', () => { setPlaying(!S.playing); if (!S.playing) renderReport(); });
$('reset').addEventListener('click', () => { rebuild(); });
$('thermal').addEventListener('click', e => { S.thermal = !S.thermal; e.currentTarget.setAttribute('aria-pressed', S.thermal); stage && stage.setThermal(S.thermal); renderRail(true); });
addEventListener('keydown', e => {
  if (e.target.closest?.('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '?') { toggleHelp(); return; }
  if (e.key === 'Escape' && !$('help').hidden) { toggleHelp(false); return; }
  if (location.hash && !location.hash.startsWith('#simulator')) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!S.playing); }
  else if (k === 'i') $('thermal').click(); else if (k === 'r') rebuild(); else if (k === 'c') setSide(!S.side); else if (k === 's') openDrawer('car'); else if (k === 'v') $('layoutBtn').click();
  else if (k >= '1' && k <= '6') document.querySelectorAll('#cams button')[+k - 1]?.click();
  else if (k === '[' || k === ']') { const bs = [...document.querySelectorAll('#tscale button')], i = bs.findIndex(b => b.getAttribute('aria-pressed') === 'true'); bs[clamp(i + (k === ']' ? 1 : -1), 0, bs.length - 1)].click(); }
});
function toggleHelp(on = $('help').hidden) { $('help').hidden = !on; if (on) $('helpClose').focus(); }
$('helpBtn').addEventListener('click', () => toggleHelp(true)); $('helpClose').addEventListener('click', () => toggleHelp(false));
$('help').addEventListener('click', e => { if (e.target.id === 'help') toggleHelp(false); });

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
  if (tab === 'disc' || force) { drawFace($('faceCv'), A, spinAng, spin, { thermal: S.thermal }); drawSection($('secCv'), A, { thermal: true }); }
  const tcol = T => T > m.tMax ? 'var(--crit)' : T > m.optHi ? 'var(--warn)' : T < m.optLo ? 'var(--cool-2)' : 'var(--fg)';
  $('rTs').innerHTML = deg(A.Ts); $('rTs').style.color = tcol(A.Ts);
  $('rTc').innerHTML = deg(A.Tc);
  $('rMu').innerHTML = `${A.mu.toFixed(2)}<small>${A.fade < 0.97 ? ` ${fmtN((A.fade - 1) * 100)}%` : ''}</small>`; $('rMu').style.color = A.fade < 0.85 ? 'var(--crit)' : A.fade < 0.95 ? 'var(--warn)' : 'var(--fg)';
  $('rPk').innerHTML = `${fmtN(A.peak)}°`;
  $('rMuSub').textContent = A.fade >= 0.95 ? 'pad grip on the disc' : A.Ts < m.optLo ? `${fmtN((1 - A.fade) * 100)}% down: disc too cold` : A.Ts > m.optHi ? `${fmtN((1 - A.fade) * 100)}% lost to heat fade` : `${fmtN((1 - A.fade) * 100)}% below peak grip`;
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
  $('rOut').textContent = `${fmtN(A.qout / 1000, 1)} kW leaving`; $('rOutT').textContent = `${fmtN(A.qout / 1000)} kW leaving by cooling`;
  $('chipsA').innerHTML = A.status().map(([t, c]) => `<span class="chip ${statusCls[c]}">${t}</span>`).join('');
  if (B) { const d = B.Ts - A.Ts; $('cmpV').innerHTML = `${fmtN(B.Ts)}°<small>${d >= 0 ? '+' : ''}${fmtN(d)}°</small>`; $('cmpSub').textContent = `μ ${B.mu.toFixed(2)} · ${B.status()[0][0].toLowerCase()} · ${fmtN(B.mass, 1)} kg`; }
  $('vsCards').hidden = !(S.side && B);
  if (S.side && B) { renderVs(); renderH2H(); compareStory(); } else renderStory();
  renderThermo(); updateCtx();
}

/* ================================================================== side-by-side comparison */
function zoneOf(d) { const m = d.m, T = d.Ts; return T > m.tMax ? ['Over limit', 'crit'] : T > m.optHi ? (d.fade < 0.85 ? ['Fading', 'crit'] : ['Hot', 'warn']) : T < m.optLo ? ['Cold', 'cool'] : ['In window', 'ok']; }
function vsCard(d, tag, geo, air) {
  const m = d.m, [zn, zc] = zoneOf(d), top = Math.ceil(m.tMax * 1.18 / 100) * 100, X = T => clamp(T / top * 100, 0, 100);
  return `<div class="vs-tag">${tag}</div><h3>${esc(m.short)}</h3><div class="vs-sub">Ø${geo.D} × ${geo.t} mm · ${fmtN(d.mass, 1)} kg${air !== 1 ? ` · ducts ${fmtN(air * 100)}%` : ''}</div>
    <div class="vs-big" style="color:${tColor(d.Ts)}">${fmtN(d.Ts)}<small>°C disc face</small></div>
    <span class="chip ${zc}">${zn}</span>
    <div class="vs-bar"><i style="left:0;width:${X(m.optLo)}%;background:rgba(54,195,239,.45)"></i><i style="left:${X(m.optLo)}%;width:${X(m.optHi) - X(m.optLo)}%;background:rgba(61,220,132,.45)"></i><i style="left:${X(m.optHi)}%;width:${X(m.tMax) - X(m.optHi)}%;background:rgba(242,193,78,.5)"></i><i style="left:${X(m.tMax)}%;right:0;background:rgba(255,90,90,.55)"></i><b style="left:${X(d.Ts)}%"></b><em style="left:${X(d.Tmax)}%"></em></div>
    <div class="vs-bar-l"><span>0</span><span>works best ${m.optLo}–${m.optHi} °C</span><span>${fmtN(top)}</span></div>
    <dl><div><dt>Pads</dt><dd>${fmtN(d.Tpad)} °C</dd></div><div><dt>Grip μ</dt><dd>${d.mu.toFixed(2)}</dd></div><div><dt>Fluid</dt><dd>${fmtN(d.Tfluid)} °C</dd></div><div><dt>Cooling</dt><dd>${fmtN(d.qout / 1000)} kW</dd></div></dl>`;
}
function renderVs() {
  $('vsA').innerHTML = vsCard(sim.A, 'A · Main disc', S.geo, S.env.air);
  $('vsB').innerHTML = vsCard(sim.B, 'B · Compared disc', S.cmp, S.cmp.air);
}
const H2H = [
  { n: 'Disc face now', u: '°C', f: d => d.Ts, better: 'window', note: 'closer to its working window is better' },
  { n: 'Hottest so far', u: '°C', f: d => d.peak, better: 'low', note: 'lower peak means more margin' },
  { n: 'Friction μ', u: '', dp: 2, f: d => d.mu, better: 'high', note: 'more grip for the same pedal' },
  { n: 'Pad temperature', u: '°C', f: d => d.Tpad, better: 'low' },
  { n: 'Brake fluid', u: '°C', f: d => d.Tfluid, better: 'low', note: 'further from boiling is safer' },
  { n: 'Heat being removed', u: 'kW', f: d => d.qout / 1000, better: 'high', note: 'faster cooling between stops' },
  { n: 'Pad wear this run', u: 'mm', dp: 4, f: d => d.padWear, better: 'low' },
  { n: 'Disc mass', u: 'kg', dp: 1, f: d => d.mass, better: 'low', note: 'unsprung, rotating weight' }
];
function renderH2H() {
  const A = sim.A, B = sim.B, winDist = d => d.Ts < d.m.optLo ? d.m.optLo - d.Ts : d.Ts > d.m.optHi ? d.Ts - d.m.optHi : 0;
  $('h2hRows').innerHTML = H2H.map(r => {
    const a = r.f(A), b = r.f(B), mx = Math.max(Math.abs(a), Math.abs(b), 1e-9);
    let w = 0; if (r.better === 'window') { const da = winDist(A), db = winDist(B); w = da < db - 5 ? -1 : db < da - 5 ? 1 : 0; } else { const rel = (b - a) / mx; if (Math.abs(rel) > 0.02) w = (r.better === 'high' ? rel > 0 : rel < 0) ? 1 : -1; }
    const fa = fmtN(a, r.dp || 0), fb = fmtN(b, r.dp || 0);
    return `<div class="h2h-row"><div class="h2h-n"><b>${r.n}</b>${r.note ? `<small>${r.note}</small>` : ''}</div>
      <div class="h2h-v ${w < 0 ? 'win' : ''}">${fa}<small>${r.u}</small></div>
      <div class="h2h-bars"><i class="a" style="width:${Math.abs(a) / mx * 50}%"></i><i class="b" style="width:${Math.abs(b) / mx * 50}%"></i></div>
      <div class="h2h-v ${w > 0 ? 'win' : ''}">${fb}<small>${r.u}</small></div>
      <div class="h2h-w">${w < 0 ? '<span class="pa">A ahead</span>' : w > 0 ? '<span class="pb">B ahead</span>' : '<span>even</span>'}</div></div>`;
  }).join('');
}
function compareStory() {
  const A = sim.A, B = sim.B, dT = B.Ts - A.Ts, dmu = (B.mu - A.mu) / Math.max(A.mu, 0.01) * 100, ph = sim.phase();
  const [za] = zoneOf(A), [zb] = zoneOf(B);
  const kEl = $('storyK'); kEl.textContent = ph; kEl.className = 'story-k ' + (ph === 'Braking' ? 'heat' : 'cool');
  $('storyT').textContent = fmtClock(sim.t);
  const h = Math.abs(dT) < 15 ? 'Both discs are running at about the same temperature' : `${dT < 0 ? 'B' : 'A'} (${(dT < 0 ? B : A).m.short.toLowerCase()}) is running ${fmtN(Math.abs(dT))} °C cooler`;
  if ($('storyH').textContent !== h) $('storyH').textContent = h;
  const why = [];
  if (A.m.key !== B.m.key) why.push(`the materials store and shed heat differently (${A.m.short.toLowerCase()} vs ${B.m.short.toLowerCase()})`);
  if (S.cmp.D !== S.geo.D || S.cmp.t !== S.geo.t) why.push(`disc B is ${S.cmp.D * S.cmp.t > S.geo.D * S.geo.t ? 'bigger, with more mass to soak up heat' : 'smaller, with less mass to soak up heat'}`);
  if (S.cmp.air !== S.env.air) why.push(`B's ducts are ${S.cmp.air > S.env.air ? 'more' : 'less'} open`);
  $('storyP').innerHTML = `Same car, same braking. A is <b>${za.toLowerCase()}</b> at ${fmtN(A.Ts)} °C; B is <b>${zb.toLowerCase()}</b> at ${fmtN(B.Ts)} °C. B grips <b>${Math.abs(dmu) < 2 ? 'about the same' : `${fmtN(Math.abs(dmu))}% ${dmu > 0 ? 'more' : 'less'}`}</b>${why.length ? `, because ${why.join(', and ')}` : ''}.`;
  $('glowKey').hidden = true;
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
  $('evCount').textContent = sim.events.length;
  if (!force && top && S.playing) toast(top);
  if (!force && gsap && !reduced) gsap.from('#log li:first-child', { opacity: 0, x: -8, duration: .35 });
}
const fmtClock = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };


/* ================================================================== story caption: what is happening to the brake, in words */
const fmtP = q => q > 1e6 ? `${(q / 1e6).toFixed(2)} MW` : `${fmtN(q / 1000)} kW`;
function glowWord(T) { return T > 1000 ? 'bright yellow-orange' : T > 850 ? 'orange' : T > 700 ? 'cherry red' : T > 550 ? 'dull red' : null; }
let storyKey = '';
function renderStory() {
  const A = sim.A, m = A.m, ph = sim.phase(), v = kmh(sim.v), g = -sim.acc / G, glow = glowWord(A.Tmax);
  let k, cls, h, p;
  const win = `${m.optLo}–${m.optHi} °C`;
  if (!S.playing && sim.t < 0.05) { k = 'Ready'; cls = ''; h = 'Press Run to start the twin'; p = `The ${m.short.toLowerCase()} disc starts at <b>${fmtN(A.Ts)} °C</b>. It grips best between <b>${win}</b>. The labels on the brake update live as it heats and cools.`; }
  else if (A.Ts > m.tMax) { k = 'Over limit'; cls = 'crit'; h = `The disc is past its ${fmtN(m.tMax)} °C limit`; p = `At ${fmtN(A.Ts)} °C the friction material breaks down and wear speeds up${m.oxA ? ', and the carbon starts to oxidise' : ''}. Bigger ducts, a larger disc or a gentler brake bias would bring it back.`; }
  else if (ph === 'Braking') {
    k = 'Braking'; cls = 'heat';
    h = `${fmtP(A.qin)} of heat going into the disc`;
    p = `Braking at <b>${g.toFixed(1)} g</b> from ${fmtN(v)} km/h. The pads turn the car's speed into heat right at the rubbing surface, so the face (<b>${fmtN(A.Ts)} °C</b>) heats far faster than the core (${fmtN(A.Tc)} °C).`;
    if (glow) p += ` Hot enough to glow <b>${glow}</b>.`;
    if (A.fade < 0.9) p += A.Ts <= m.optHi ? ` The disc is not yet at its best temperature, so grip is down <b>${fmtN((1 - A.fade) * 100)}%</b>; this stop will warm it.` : ` Grip is down <b>${fmtN((1 - A.fade) * 100)}%</b> from heat fade, so the driver needs more pedal.`;
  }
  else if (ph === 'Stopped') { k = 'Heat soak'; cls = 'warn'; h = 'Stopped, so the heat has nowhere to go'; p = `With no airflow, the disc loses heat only by radiating it and by slow natural convection. The heat soaks into the caliper (${fmtN(A.Tcal)} °C) and the brake fluid (${fmtN(A.Tfluid)} °C).`; }
  else if (ph === 'Descending') { k = 'Holding speed'; cls = 'heat'; h = 'A long descent, braking all the way'; p = `The brakes absorb the car's height energy continuously at ${fmtP(A.qin)}. The face sits at <b>${fmtN(A.Ts)} °C</b> and climbs while heat in is more than the ${fmtP(A.qout)} the air can take away.`; }
  else {
    k = A.Ts > m.optHi ? 'Cooling' : A.Ts < m.optLo ? 'Cold' : 'In window'; cls = A.Ts > m.optHi ? 'cool' : A.Ts < m.optLo ? 'cool' : 'ok';
    h = A.Ts > m.optHi ? `${ph} · the air is pulling heat out` : A.Ts < m.optLo ? `${ph} · the disc is too cold to grip well` : `${ph} · the disc is in its working window`;
    p = `At ${fmtN(v)} km/h the air takes <b>${fmtP(A.qout)}</b> away through the vanes and over the faces. The face is at <b>${fmtN(A.Ts)} °C</b> against a working window of ${win}.`;
    if (A.qrad > 0.2 * A.qout) p += ` About ${fmtN(A.qrad / Math.max(1, A.qout) * 100)}% leaves as visible light.`;
  }
  const key = k + h; const kEl = $('storyK');
  kEl.textContent = k; kEl.className = 'story-k ' + cls;
  $('storyT').textContent = fmtClock(sim.t);
  $('storyP').innerHTML = p;
  if (key !== storyKey) { storyKey = key; $('storyH').textContent = h; if (gsap && !reduced) gsap.fromTo('#storyH', { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: .35 }); }
  $('glowKey').hidden = !(A.Tmax > 450 && !S.thermal);
}

/* ================================================================== thermometer: disc temperature against the material's zones */
let TH = null;
function buildThermo() {
  const m = MATS[S.matA], top = Math.ceil(m.tMax * 1.18 / 100) * 100, Y = T => (1 - clamp(T, 0, top) / top) * 100;
  const zones = [
    { n: 'Over limit', d: 'damage', lo: m.tMax, hi: top, c: 'var(--crit)', bg: 'rgba(255,90,90,.55)' },
    { n: 'Hot', d: 'grip falls', lo: m.optHi, hi: m.tMax, c: 'var(--warn)', bg: 'rgba(242,193,78,.45)' },
    { n: 'Working window', d: `${m.optLo}–${m.optHi} °C`, lo: m.optLo, hi: m.optHi, c: 'var(--ok)', bg: 'rgba(61,220,132,.4)' }
  ];
  if (m.optLo > 0) zones.push({ n: 'Cold', d: 'less grip', lo: 0, hi: m.optLo, c: 'var(--cool-2)', bg: 'rgba(54,195,239,.4)' });
  const ticks = []; for (let T = 0; T <= top; T += top > 1000 ? 400 : 200) ticks.push(T);
  $('thermo').innerHTML = `<div class="th-bar">${zones.map(z => `<i style="top:${Y(z.hi)}%;bottom:${100 - Y(z.lo)}%;background:${z.bg}"></i>`).join('')}</div>
    ${zones.map((z, i) => `<div class="th-zone" data-i="${i}" style="top:${(Y(z.hi) + Y(z.lo)) / 2}%;--zc:${z.c}"><b>${z.n}</b>${z.d}</div>`).join('')}
    <div class="th-peak" id="thPeak"></div><div class="th-mark" id="thMark"></div>`;
  TH = { zones, Y, top };
}
function renderThermo() {
  if (!TH) return; const A = sim.A;
  $('thMark').style.top = TH.Y(A.Ts) + '%'; $('thPeak').style.top = TH.Y(A.Tmax) + '%';
  const i = TH.zones.findIndex(z => A.Ts >= z.lo && A.Ts < z.hi);
  $('thermo').querySelectorAll('.th-zone').forEach(el => el.classList.toggle('on', +el.dataset.i === (i < 0 ? 0 : i)));
}

/* ================================================================== callouts around the 3D brake */
const ANNO = [
  { k: 'disc', name: 'Disc face', val: A => deg(A.Ts), sub: A => `peak ${fmtN(A.Tmax)}° · core ${fmtN(A.Tc)}°`, cls: A => A.Ts > A.m.tMax ? 'crit' : A.Ts > A.m.optHi ? 'hot' : '' },
  { k: 'pad', name: 'Brake pads', val: A => deg(A.Tpad), sub: A => `μ ${A.mu.toFixed(2)} · ${A.fade >= 0.95 ? 'full grip' : A.Ts < A.m.optLo ? 'cold, less grip' : A.Ts > A.m.optHi ? `heat fade −${fmtN((1 - A.fade) * 100)}%` : `grip −${fmtN((1 - A.fade) * 100)}%`}`, cls: A => A.fade < 0.85 && A.Ts > A.m.optHi ? 'crit' : A.Tpad > 600 ? 'hot' : '' },
  { k: 'caliper', name: 'Caliper', val: A => deg(A.Tcal), sub: () => 'heat soaking from the pads', cls: A => A.Tcal > 250 ? 'hot' : '' },
  { k: 'fluid', name: 'Brake fluid', val: A => deg(A.Tfluid), sub: A => `boils at ${A.fluid.dry} °C`, cls: A => A.Tfluid > A.fluid.dry - 40 ? 'crit' : A.Tfluid > A.fluid.dry * 0.7 ? 'hot' : '' },
  { k: 'vanes', name: 'Cooling vanes', val: A => `${fmtN(A.qout / 1000)}<small> kW out</small>`, sub: A => `${fmtN(A.qvent / Math.max(1, A.qout) * 100)}% through the vanes`, cls: () => 'cool' }
];
const annoEl = $('anno'), annoSvg = $('annoSvg'), annoState = {};
for (const a of ANNO) { const el = document.createElement('div'); el.className = 'al'; el.innerHTML = '<span></span><b></b><em></em>'; annoEl.appendChild(el); annoState[a.k] = { el, x: null, y: null }; }
let annoTick = 0;
function renderAnno(now) {
  const pts = stage?.anchors?.(); if (!pts || S.thermal || S.side || $('studio').classList.contains('swapped')) { annoEl.style.opacity = 0; return; }
  annoEl.style.opacity = 1;
  const W = annoEl.clientWidth, H = annoEl.clientHeight, c = pts.bell, A = sim.A, text = now - annoTick > 150; if (text) annoTick = now;
  const head = $('studio').querySelector('.studio-head').getBoundingClientRect(), box = annoEl.getBoundingClientRect();
  const yMin = head.bottom - box.top + 16, story = $('story').getBoundingClientRect(), yMax = story.top - box.top - 70;
  const xMax = W - (W > 900 ? 170 : 16);
  // engineering-drawing style: labels sit in a column either side of the brake, leaders run out horizontally
  const px = ANNO.map(a => pts[a.k].x), cx = (Math.min(...px) + Math.max(...px)) / 2, half = Math.max(...px.map(x => Math.abs(x - cx)));
  const L = ANNO.map(a => { const p = pts[a.k], st = annoState[a.k], lw = st.el.offsetWidth || 150, lh = st.el.offsetHeight || 58;
    const left = p.x < cx || (a.k === 'disc' && false);
    let tx = left ? cx - half - 70 - lw : cx + half + 70;
    tx = clamp(tx, 16, xMax - lw);
    const ym = left ? yMax + 56 : H - 24;
    return { a, p, st, left, tx, ym, ty: clamp(p.y - lh / 2, yMin, Math.max(yMin, ym - lh)), lw, lh }; });
  const PRIO = ['disc', 'pad', 'fluid', 'vanes', 'caliper'];
  for (const o of L) o.show = true;
  for (const side of [true, false]) {
    let col = L.filter(o => o.left === side);
    // drop the least important labels when a column has no room for all of them
    while (col.length > 1 && col.reduce((a, o) => a + o.lh + 10, 0) > col[0].ym - yMin) { const drop = col.reduce((w, o) => PRIO.indexOf(o.a.k) > PRIO.indexOf(w.a.k) ? o : w); drop.show = false; col = col.filter(o => o !== drop); }
    col = col.sort((u, v) => u.ty - v.ty);
    for (let i = 1; i < col.length; i++) col[i].ty = Math.max(col[i].ty, col[i - 1].ty + col[i - 1].lh + 10);
    const over = col.length ? col[col.length - 1].ty + col[col.length - 1].lh - Math.max(yMin + 1, col[0].ym) : 0;
    if (over > 0) for (const o of col) o.ty = Math.max(yMin, o.ty - over);
  }
  let svg = '';
  for (const o of L) {
    o.st.el.style.display = o.show ? '' : 'none'; if (!o.show) continue;
    const st = o.st, k = st.x == null ? 1 : 0.18; st.x = st.x == null ? o.tx : st.x + (o.tx - st.x) * k; st.y = st.y == null ? o.ty : st.y + (o.ty - st.y) * k;
    st.el.style.transform = `translate(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px)`;
    if (text) { const cl = o.a.cls(A); st.el.className = 'al ' + cl; st.el.children[0].textContent = o.a.name; st.el.children[1].innerHTML = o.a.val(A); st.el.children[2].textContent = o.a.sub(A); }
    const ex = o.left ? st.x + o.lw : st.x, ey = st.y + o.lh / 2, mx = ex + (o.left ? 1 : -1) * Math.max(14, Math.abs(o.p.x - ex) * 0.45), hot = st.el.classList.contains('hot') || st.el.classList.contains('crit');
    svg += `<path class="${hot ? 'hot' : ''}" d="M${ex.toFixed(1)},${ey.toFixed(1)} L${mx.toFixed(1)},${ey.toFixed(1)} L${o.p.x.toFixed(1)},${o.p.y.toFixed(1)}"/><circle class="ring" cx="${o.p.x.toFixed(1)}" cy="${o.p.y.toFixed(1)}" r="6"/><circle cx="${o.p.x.toFixed(1)}" cy="${o.p.y.toFixed(1)}" r="2.5"/>`;
  }
  annoSvg.innerHTML = svg;
}

/* ================================================================== toasts for new events */
function note(text, cls = 'ok') {
  let box = $('notes'); if (!box) { box = document.createElement('div'); box.id = 'notes'; box.className = 'notes'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const el = document.createElement('div'); el.className = 'note ' + cls; el.textContent = text; box.append(el);
  requestAnimationFrame(() => el.classList.add('in')); setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, 4200);
}
function toast(e) {
  const box = $('toasts'), el = document.createElement('div'); el.className = 'toast ' + e.cls; el.textContent = e.text; box.prepend(el);
  while (box.children.length > 2) box.lastChild.remove();
  if (gsap && !reduced) gsap.from(el, { opacity: 0, y: 8, duration: .3 });
  setTimeout(() => { if (gsap && !reduced) gsap.to(el, { opacity: 0, duration: .4, onComplete: () => el.remove() }); else el.remove(); }, 5200);
}

/* ================================================================== run-bar summary */
function updateCtx() {
  $('ctxBrake').textContent = `${MATS[S.matA].short} · Ø${S.geo.D} mm`;
  $('ctxEnv').textContent = `${S.env.wet ? 'Wet' : 'Dry'} · ${fmtN(S.env.amb)} °C${S.env.alt > 400 ? ` · ${fmtN(S.env.alt)} m` : ''}`;
}

/* ================================================================== analysis tabs */
let tab = 'tele';
const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
function setTab(t) {
  tab = t; tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.tabpanel').forEach(p => p.hidden = p.dataset.panel !== t);
  $('teleLegend').hidden = $('teleWin').hidden = t !== 'tele';
  requestAnimationFrame(() => { if (!sim) return; if (t === 'tele') tele.draw(sim.t); if (t === 'disc') renderRail(true); if (t === 'lap') { renderStrip(); renderCorners(true); } });
}
tabs.forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

/* ================================================================== setup drawer */
const drawer = $('drawer'), scrim = $('scrim');
function openDrawer(sec) {
  drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); scrim.hidden = false;
  const el = $('sec-' + sec); if (el) { setTimeout(() => { el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }, 120); }
  setTimeout(() => (el?.querySelector('select,input,button') || $('drawerClose')).focus({ preventScroll: true }), 380);
}
function closeDrawer() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); scrim.hidden = true; }
document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openDrawer(b.dataset.open)));
$('drawerClose').addEventListener('click', closeDrawer); scrim.addEventListener('click', closeDrawer);
$('drawerGo').addEventListener('click', () => { closeDrawer(); setPlaying(true); });
addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) closeDrawer(); });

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

/* ================================================================== run report & exports */
function runStats(d, key) {
  const m = d.m, rows = REC.filter(r => r.t > 1), braking = rows.filter(r => r.b > 5), dt = 0.1;
  const mus = braking.map(r => key === 'B' ? r.muB : r.mu).filter(Number.isFinite), fades = rows.filter(r => (key === 'B' ? r.TB : r.Ts) > m.optHi).map(r => key === 'B' ? r.fadeB : r.fade).filter(Number.isFinite), coldF = braking.filter(r => (key === 'B' ? r.TB : r.Ts) < m.optLo).map(r => key === 'B' ? r.fadeB : r.fade).filter(Number.isFinite);
  const ts = rows.map(r => key === 'B' ? r.TB : r.Ts);
  return { peak: d.peak, fluidPeak: Math.max(d.Tfluid, ...rows.map(r => r.Tfl)), padPeak: Math.max(d.Tpad, ...rows.map(r => r.Tpad)),
    overHot: ts.filter(T => T > m.optHi).length * dt, overLim: ts.filter(T => T > m.tMax).length * dt, cold: braking.length ? braking.filter(r => (key === 'B' ? r.TB : r.Ts) < m.optLo).length / braking.length : 0,
    muMin: mus.length ? Math.min(...mus) : d.mu, muAvg: mus.length ? mus.reduce((a, b) => a + b, 0) / mus.length : d.mu, fadeMin: fades.length ? Math.min(...fades) : 1, coldMin: coldF.length ? Math.min(...coldF) : 1,
    brakeTime: braking.length * dt, wear: d.padWear, ox: d.ox, boil: d.fluid.dry };
}
function verdictOf(st, d) {
  const m = d.m, F = [], R = [];
  let lvl = 0; const bump = l => { lvl = Math.max(lvl, l); };
  if (st.overLim > 0) { bump(2); F.push(['crit', `The disc went past its ${m.tMax} °C limit for ${fmtN(st.overLim, 1)} s (peak ${fmtN(st.peak)} °C). That damages the material.`]); }
  else if (st.overHot > 2) { bump(1); F.push(['warn', `The disc ran above its best range (over ${m.optHi} °C) for ${fmtN(st.overHot, 1)} s, peaking at ${fmtN(st.peak)} °C.`]); }
  else F.push(['ok', `Peak disc temperature ${fmtN(st.peak)} °C, inside the ${m.tMax} °C limit.`]);
  if (st.coldMin < 0.85 && st.brakeTime > 1) F.push(['cool', `When cold, this disc only gave ${fmtN(st.coldMin * 100)}% of its normal grip (cold bite, not fade). It recovers once it warms past ${m.optLo} °C.`]);
  if (st.cold > 0.4 && st.brakeTime > 3) { bump(1); F.push(['cool', `${fmtN(st.cold * 100)}% of the braking happened below ${m.optLo} °C, where this disc grips less.`]); R.push('The disc is running cold: close the cooling ducts a little, or try a disc that works at lower temperatures (cast iron or carbon ceramic for road use).'); }
  if (st.fluidPeak > st.boil - 20) { bump(2); F.push(['crit', `Brake fluid reached ${fmtN(st.fluidPeak)} °C, close to its ${st.boil} °C boiling point. A soft pedal is likely.`]); R.push('Fit higher-boiling racing fluid and direct cooling air at the calipers.'); }
  else if (st.fluidPeak > st.boil - 70) { bump(1); F.push(['warn', `Brake fluid peaked at ${fmtN(st.fluidPeak)} °C, ${fmtN(st.boil - st.fluidPeak)} °C below boiling.`]); }
  else F.push(['ok', `Brake fluid peaked at ${fmtN(st.fluidPeak)} °C, well below its ${st.boil} °C boiling point.`]);
  if (st.fadeMin < 0.8) { bump(2); F.push(['crit', `Friction fell to ${fmtN(st.fadeMin * 100)}% of normal while hot: the driver would feel real fade.`]); }
  else if (st.fadeMin < 0.93) { bump(1); F.push(['warn', `Friction dropped to ${fmtN(st.fadeMin * 100)}% of normal at its worst.`]); }
  if (st.brakeTime > 1) F.push(['ok', `Average friction while braking μ ${st.muAvg.toFixed(2)}, lowest ${st.muMin.toFixed(2)}.`]);
  if (sim.overshoot) { bump(2); F.push(['crit', `${sim.overshoot} braking zone${sim.overshoot > 1 ? 's were' : ' was'} missed: the brakes could not slow the car in time.`]); }
  if (sim.lapTimes.length) F.push(['ok', `${sim.lapTimes.length} lap${sim.lapTimes.length > 1 ? 's' : ''}, best ${fmtLap(Math.min(...sim.lapTimes))}.`]);
  if (st.overLim > 0 || st.overHot > 2) R.push(`Give the disc more capacity: a larger diameter (now Ø${S.geo.D} mm) or thicker disc stores more heat, and wider ducts remove it faster.`);
  if ((st.overLim > 0 || st.fadeMin < 0.85) && m.key === 'iron') R.push('Cast iron is out of its depth here. Carbon ceramic tolerates far higher temperatures with less fade.');
  if (st.fadeMin < 0.9) R.push('Use a pad compound rated for higher temperatures, or move brake bias slightly rearward to share the heat.');
  if (!R.length) R.push(lvl === 0 && st.brakeTime > 3 ? 'This setup has margin. Try a smaller, lighter disc to save unsprung mass, then re-run to check it still copes.' : 'Run longer or pick a harder circuit or test to see where this brake reaches its limit.');
  if (S.side && sim.B) R.push('Compare mode is on: read the head-to-head table above to see whether disc B would fix these points.');
  return { lvl: st.brakeTime < 1 ? -1 : lvl, F, R };
}
function renderReport() {
  if (!sim) return;
  const A = sim.A, st = runStats(A, 'A'), v = verdictOf(st, A), L = [['–', 'Waiting for braking', 'idle'], ['Pass', 'These brakes cope comfortably', 'ok'], ['Marginal', 'These brakes cope, but with little margin', 'warn'], ['Fail', 'These brakes are being pushed past safe limits', 'crit']][v.lvl + 1];
  $('repBadge').textContent = L[0]; $('repVerdict').className = 'rep-verdict ' + L[2];
  $('repTitle').textContent = v.lvl < 0 ? 'Run the twin to get a verdict' : L[1];
  $('repSub').textContent = v.lvl < 0 ? 'Press Run twin. The report fills in once the brakes have done some work.' : `${MATS[S.matA].short} disc, Ø${S.geo.D} × ${S.geo.t} mm, on the ${S.car.name}. ${sim.done ? 'Final result.' : `Live, after ${fmtClock(sim.t)} of running.`}`;
  const kp = [['Peak disc', fmtN(st.peak), '°C', `limit ${A.m.tMax}`], ['Fluid peak', fmtN(st.fluidPeak), '°C', `boils ${st.boil}`], ['Lowest grip', st.muMin.toFixed(2), 'μ', `avg ${st.muAvg.toFixed(2)}`], ['Hot fade', fmtN((1 - st.fadeMin) * 100), '%', 'grip lost when hot'], ['Time braking', fmtN(st.brakeTime, 1), 's', `of ${fmtN(sim.t, 0)} s`], ['Pad wear', fmtN(st.wear, 3), 'mm', 'this run']];
  $('repKpis').innerHTML = kp.map(k => `<div><span>${k[0]}</span><b>${k[1]}<small>${k[2]}</small></b><em>${k[3]}</em></div>`).join('');
  $('repFind').innerHTML = v.lvl < 0 ? '<li class="idle">Nothing yet.</li>' : v.F.map(f => `<li class="${f[0]}">${f[1]}</li>`).join('');
  $('repRec').innerHTML = v.lvl < 0 ? '<li class="idle">Suggestions appear once the brakes have been used.</li>' : v.R.map(r => `<li>${r}</li>`).join('');
  renderReport.last = { st, v };
}
function download(name, data, type) { const a = document.createElement('a'); a.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); }
const fileBase = () => `brake-lab_${S.car.id}_${S.run}_${S.matA}`.replace(/[^\w-]+/g, '-');
$('dlCsv').addEventListener('click', () => {
  if (!REC.length) return note('Run the twin first: there is no telemetry yet.', 'warn');
  const cols = [['t', 'time_s'], ['v', 'speed_kmh'], ['b', 'brake_pct'], ['thr', 'throttle_pct'], ['Ts', 'disc_face_C'], ['Tc', 'disc_core_C'], ['Tpad', 'pad_C'], ['Tfl', 'fluid_C'], ['mu', 'mu'], ['q', 'heat_in_kW'], ['fade', 'fade_factor'], ['TB', 'cmp_disc_face_C'], ['muB', 'cmp_mu']];
  const use = cols.filter(([k]) => REC.some(r => Number.isFinite(r[k])));
  const csv = '# Carbon Brake Lab synthetic model output (syn). ' + `${S.car.name} / ${S.run} / ${MATS[S.matA].short}\n` + use.map(c => c[1]).join(',') + '\n' + REC.map(r => use.map(([k]) => Number.isFinite(r[k]) ? +r[k].toFixed(k === 'mu' || k === 'muB' || k === 'fade' || k === 'fadeB' ? 3 : 1) : '').join(',')).join('\n');
  download(fileBase() + '.csv', csv, 'text/csv'); note(`Saved ${REC.length.toLocaleString()} rows of telemetry.`, 'ok');
});
$('dlJson').addEventListener('click', () => {
  renderReport(); const { st, v } = renderReport.last;
  const out = { tool: 'Carbon Brake Lab', note: 'Model output (synthetic). Not measured data.', created: new Date().toISOString(), link: shareURL(),
    setup: { car: S.car.name, run: S.run, mode: S.mode, disc: { material: MATS[S.matA].short, ...S.geo }, env: S.env, compare: S.side && sim.B ? { material: MATS[S.matB].short, ...S.cmp } : null },
    simTime_s: +sim.t.toFixed(1), verdict: ['none', 'pass', 'marginal', 'fail'][v.lvl + 1], stats: st, findings: v.F.map(f => ({ level: f[0], text: f[1] })), recommendations: v.R, lapTimes_s: sim.lapTimes, events: sim.events };
  download(fileBase() + '_report.json', JSON.stringify(out, null, 2), 'application/json');
});
$('dlPng').addEventListener('click', () => { if (!stage?.snapshot) return note('The 3D view is still loading.', 'warn'); download(fileBase() + '.png', stage.snapshot()); });
$('printRep').addEventListener('click', () => { renderReport(); document.body.classList.add('print-report'); print(); setTimeout(() => document.body.classList.remove('print-report'), 500); });
function shareURL() {
  const q = new URLSearchParams({ car: S.car.id, mode: S.mode, run: S.run, a: S.matA, D: S.geo.D, t: S.geo.t });
  if (S.side && S.matB) { q.set('b', S.matB); q.set('bD', S.cmp.D); q.set('bt', S.cmp.t); q.set('bair', S.cmp.air); }
  return `${location.origin}${location.pathname}#simulator?${q}`;
}
$('shareBtn').addEventListener('click', async () => { const u = shareURL(); try { await navigator.clipboard.writeText(u); note('Link copied. Anyone opening it gets this exact setup.', 'ok'); } catch { prompt('Copy this link:', u); } });
function applyShared() {
  const qs = location.hash.split('?')[1]; if (!qs) return false;
  const q = new URLSearchParams(qs), car = q.get('car'); if (!car || !CARS.some(c => c.id === car)) return false;
  selectCar(car, true);
  const mode = q.get('mode') === 'test' ? 'test' : 'track', run = q.get('run');
  if (run && (mode === 'track' ? TRACKS.some(t => t.id === run) : TESTS[run])) { S.mode = mode; setSegMode(mode); S.tests[mode] = run; S.run = run; renderRunList(); }
  if (MATS[q.get('a')]) { S.matA = q.get('a'); $('matA').value = S.matA; }
  const n = (k, lo, hi) => { const x = +q.get(k); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
  if (n('D', 200, 460)) { S.geo.D = n('D', 200, 460); SL.D.set(S.geo.D); } if (n('t', 16, 50)) { S.geo.t = n('t', 16, 50); SL.t.set(S.geo.t); }
  if (MATS[q.get('b')]) { S.matB = q.get('b'); $('matB').value = S.matB; S.cmp = { D: n('bD', 200, 460) || S.geo.D, t: n('bt', 16, 50) || S.geo.t, air: n('bair', 0.2, 2.5) || 1 }; SL.cD.set(S.cmp.D); SL.ct.set(S.cmp.t); SL.cair.set(S.cmp.air * 100); setSide(true); }
  selectRun(S.run); return true;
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
    while (acc >= h && n < 2400) { sim.step(h); acc -= h; n++; if (sim.t - teleT >= 0.1) { const r = teleRow(); tele.push(sim.t, r); if (REC.length < 60000) REC.push({ t: sim.t, ...r, fade: sim.A.fade, fadeB: sim.B ? sim.B.fade : NaN }); teleT = sim.t; } if (sim.done) break; }
    if (sim.done) { setPlaying(false); sim.log(sim.t, 'ok', S.replay ? 'Replay finished.' : 'Run complete.'); renderReport(); note('Run complete. The report in section 05 is final.', 'ok'); }
  }
  const wheelR = S.car.cls === 'f1' || S.car.cls === 'proto' ? 0.36 : 0.34;
  const omega = sim.v / wheelR; spinAng += omega * dtR * (S.playing ? Math.min(S.ts, 1) : 0);
  if (!visible) return;
  stage && stage.render(sim, dtR, { playing: S.playing, ts: S.ts, omega });
  renderHUD();
  renderAnno(now);
  if (now - lastRail > 90) { lastRail = now; renderRail(); renderLog(); if (tab === 'lap') { renderCorners(); renderStrip(); } if (tab === 'tele') tele.draw(sim.t); }
  if (now - (frame.rep || 0) > 1000) { frame.rep = now; renderReport(); }
}

/* ================================================================== 3-D stage (separate module so the console still works without WebGL) */
function load3D() {
  $('loadTxt').textContent = 'Loading 3D engine';
  import('./scene/stage3d.js').then(async m => {
    stage = await m.createStage({ main: $('trackCv'), pip: $('brakeCv'), onStatus: t => $('loadTxt').textContent = t });
    stage.setCar(S.car); stage.setRun(sim, sim.track || null, S.replay ? 'replay' : S.mode); stage.setBrake(...brakeSpecs()); stage.setCam(S.cam); stage.setThermal(S.thermal);
    const ld = $('loading'); if (gsap && !reduced) gsap.to(ld, { opacity: 0, duration: .6, onComplete: () => ld.hidden = true }); else ld.hidden = true;
  }).catch(err => { console.error(err); $('loadTxt').textContent = '3D view unavailable on this device. The twin still runs.'; $('loading').querySelector('i').hidden = true; });
}
function setSplit(on) {
  if (on && $('studio').classList.contains('swapped')) $('swapBtn').click();
  const hero = $('mainHero');
  if (on) hero.prepend($('trackview')); else $('trackHero').append($('trackview'));
  hero.classList.toggle('split', on); $('trackSec').hidden = $('trackHero').hidden = on; $('swapBtn').hidden = on;
  $('layoutBtn').setAttribute('aria-pressed', on); try { localStorage.setItem('cbl.split', on ? '1' : '0'); } catch {}
  requestAnimationFrame(() => stage && stage.resize());
}
$('layoutBtn').addEventListener('click', () => setSplit($('layoutBtn').getAttribute('aria-pressed') !== 'true'));
{ let pref = null; try { pref = localStorage.getItem('cbl.split'); } catch {} setSplit(pref ? pref === '1' : innerWidth >= 1000); }
$('swapBtn').addEventListener('click', () => { $('studio').classList.toggle('swapped'); $('trackview').classList.toggle('swapped'); stage && stage.swap(); });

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
try { if (applyShared()) note('Loaded a shared setup. Press Run twin to start.', 'ok'); } catch (err) { console.warn('Shared link ignored', err); }
setTab("tele"); route(); requestAnimationFrame(frame);
import('gsap').then(m => { gsap = m.gsap || m.default; window.gsap = gsap; intro(); }).catch(() => {});
function intro() { if (reduced || !gsap) return; gsap.from('.page-lead, .runbar, .studio, .tiles > *, .trackview, .analysis, .report', { opacity: 0, y: 14, duration: .7, stagger: .07, ease: 'power3.out', clearProps: 'all' }); }
load3D();
