/* Reference pages: circuits & data (twin vs published), how brakes work, materials. */
import { MATS, muAt, Sim, prepareTrack, buildProfile, airDensity, kmh, fmtN, fmtLap } from './physics.js';
import { CARS, CAR_GROUPS, carById } from './data/cars.js';
import { TRACKS, TESTS, REFERENCES } from './data/tracks.js';
import { XYChart, C } from './ui/charts.js';
import { drawMicro } from './ui/viz.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const done = {};
const tick = () => new Promise(r => setTimeout(r, 0));

export function initPage(v, app) { if (done[v]) return; done[v] = true; ({ data, learn, materials })[v](app); }

/* ================================================================== circuits & data */
function data(app) {
  const pubCorners = TRACKS.reduce((a, t) => a + t.corners.filter(c => c.pub).length, 0);
  $('dataKpis').innerHTML = [['Circuits', TRACKS.length, 'with braking-zone data'], ['Published corners', pubCorners, 'press figures from brake supplier briefings'], ['Vehicles', CARS.length, 'road, GT, prototype, F1, heavy'], ['Reference facts', REFERENCES.length, 'temperatures, wear, mass']].map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><em>${c}</em></div>`).join('');
  // twin vs published per corner (speed profile only, instant)
  const rows = [];
  for (const t of TRACKS) {
    const ref = carById(t.ref); prepareTrack(t, ref);
    const P = buildProfile(t, ref, { rho: airDensity(t.alt, t.amb), wet: false });
    rows.push(`<tr class="hl"><td colspan="2"><b>${esc(t.name)}</b> <span class="hint">${esc(ref.name)}</span></td><td class="n" colspan="2">lap ${fmtLap(P.lapTime)}<span class="d cell-pub">${fmtLap(t.refLap.t)}</span></td><td class="n" colspan="2">${dev(P.lapTime, t.refLap.t)}</td><td class="n" colspan="2" id="tt-${t.id}"><span class="hint">running…</span></td></tr>`);
    for (const c of P.corners.filter(c => c.pub)) {
      const p = c.pub;
      rows.push(`<tr><td>${esc(c.name)} <span class="tag pub">pub${p.year ? ' ' + p.year : ''}</span></td><td class="n">${cell(kmh(c.vEntry), p.vIn)}</td><td class="n">${cell(kmh(c.vMinCar), p.vOut)}</td><td class="n">${cell(c.brakeDist, p.dist)}</td><td class="n">${cell(c.brakeTime, p.time, 2)}</td><td class="n">${p.g ? `–<span class="d cell-pub">${p.g}</span>` : '–'}</td><td class="n">${p.vIn ? dev(kmh(c.vEntry), p.vIn) : '–'}</td><td class="hint">${esc(p.note || '')}</td></tr>`);
    }
  }
  $('valTbl').innerHTML = `<thead><tr><th>Corner</th><th class="n">Entry km/h</th><th class="n">Apex km/h</th><th class="n">Brake m</th><th class="n">Brake s</th><th class="n">Peak g</th><th class="n">Entry error</th><th>Disc avg / peak (2 laps)</th></tr></thead><tbody>${rows.join('')}</tbody>`;
  $('valTbl').insertAdjacentHTML('beforebegin', '<p class="hint" style="padding:10px 12px 0">Each cell: <b>twin</b> with the <span class="cell-pub">published figure</span> beneath. Error is twin minus published.</p>');
  // run the thermal model two laps per circuit in the background for average and peak temperatures
  (async () => { for (const t of TRACKS) { await tick(); const ref = carById(t.ref); const s = new Sim({ car: ref, env: { amb: t.amb, alt: t.alt, air: 1, bias: ref.bias, wet: false }, matA: ref.mat, matB: null, geo: { D: ref.D, t: ref.t, vent: ref.vent }, track: t, prewarm: true }); let sum = 0, n = 0, k = 0; while (s.lap < 2 && s.t < 1200) { s.step(0.01); if (s.lap >= 1) { sum += s.A.Ts; n++; } if (++k % 8000 === 0) await tick(); } const el = $('tt-' + t.id); if (el) el.innerHTML = `${fmtN(sum / Math.max(n, 1))}° / ${fmtN(s.A.peak)}°${t.refTemps ? `<span class="d cell-pub">≈${t.refTemps.avg}° / &gt;${fmtN(t.refTemps.peak)}°</span>` : ''}`; } })();
  $('refTbl').innerHTML = `<thead><tr><th>Topic</th><th>Published figure</th><th>Source</th></tr></thead><tbody>${REFERENCES.map(r => `<tr><td><b>${esc(r.topic)}</b></td><td>${esc(r.fact)}</td><td><a href="${r.src[1]}" target="_blank" rel="noopener">${esc(r.src[0])} ↗</a></td></tr>`).join('')}</tbody>`;
  $('testCards').innerHTML = Object.entries(TESTS).map(([id, t]) => `<article class="panel tick card"><span class="k">${esc(t.tag)}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><button class="btn sm" data-test="${id}" type="button">Run in the simulator</button></article>`).join('');
  $('testCards').querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () => app.openSim({ test: b.dataset.test })));
}
function cell(tw, pub, dp = 0) { return `${tw != null && isFinite(tw) ? fmtN(tw, dp) : '–'}${pub != null ? `<span class="d cell-pub">${fmtN(pub, dp)}</span>` : ''}`; }
function dev(a, b) { const d = (a - b) / b * 100; return `<span class="dev ${Math.abs(d) < 5 ? 'good' : ''}">${d >= 0 ? '+' : ''}${d.toFixed(1)}%</span>`; }

/* ================================================================== learn */
function learn(app) {
  $('keCar').innerHTML = CAR_GROUPS.map(g => `<optgroup label="${g}">${CARS.filter(c => c.group === g).map(c => `<option value="${c.id}" ${c.id === 'gt3rs' ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
  const upd = () => {
    const c = carById($('keCar').value), v = +$('keV').value, E = 0.5 * c.mass * (v / 3.6) ** 2, disc = E * c.bias / 2;
    const m = MATS[c.mat], ro = c.D / 2000, mass = Math.PI * (ro * ro - (ro * 0.6) ** 2) * c.t / 1000 * 0.7 * m.rho, dT = disc * 0.9 / (mass * m.cp(300));
    $('keVo').textContent = `${v} km/h`; $('keV').style.setProperty('--p', (v - 20) / 400 * 100 + '%');
    $('keOut').innerHTML = [['Energy in one stop', E > 1e6 ? `${(E / 1e6).toFixed(2)}<small>MJ</small>` : `${fmtN(E / 1000)}<small>kJ</small>`, 'all of it becomes heat'], ['Into each front disc', `${fmtN(disc / 1000)}<small>kJ</small>`, `${fmtN(c.bias * 100)}% front bias`], ['Disc temperature rise', `+${fmtN(dT)}<small>°C</small>`, `${fmtN(mass, 1)} kg ${m.short.toLowerCase()} disc, if no heat escaped`, 'heat'], ['Same as lifting the car', `${fmtN(E / (c.mass * 9.81))}<small>m</small>`, 'straight up']].map(([a, b, d, cls]) => `<div class="kpi ${cls || ''}"><span>${a}</span><b>${b}</b><em>${d}</em></div>`).join('');
  };
  $('keCar').addEventListener('change', upd); $('keV').addEventListener('input', upd); upd();
  const ideas = [
    ['Fade', 'Too hot to grip', 'Past its working window, a disc\'s friction drops. The pedal goes long and stops get longer. Iron fades first.', { car: '296gt3', test: 'fade', mat: 'iron' }],
    ['Cold bite', 'Carbon needs heat', 'Carbon-carbon barely grips below about 350 °C. On the road or a cold morning it is worse than iron.', { car: 'gt3rs', test: 'cold', mat: 'cc' }],
    ['Energy ∝ v²', 'Top speed is the big one', 'A stop from 400 km/h holds four times the energy of a stop from 200 km/h.', { car: 'chiron', test: 'vmax' }],
    ['Heat soak', 'The danger after stopping', 'With no airflow the hot disc heats the caliper and fluid for minutes after the car stops.', { car: 'van', test: 'alpine' }],
    ['Thin air', 'Altitude cools less', 'Mexico City\'s air is about 20% thinner: less downforce and less cooling for the same duct.', { car: 'f1-2025', track: 'mexico' }],
    ['Regeneration', 'Motors share the work', 'Hybrid and electric cars recover part of each stop, so the friction brakes run cooler.', { car: 'taycan', test: 'ams10' }],
    ['Night race', 'Keeping carbon warm', 'At Le Mans at night teams fight to keep the discs hot enough to work.', { car: 'hyper963', track: 'lemans' }],
    ['Brake killer', 'No time to cool', 'Montréal stacks hard stops between short straights; heat builds lap after lap.', { car: 'f1-2025', track: 'montreal' }]
  ];
  $('concepts').innerHTML = ideas.map(([k, h, p], i) => `<article class="panel tick card"><span class="k">${k}</span><h3>${h}</h3><p>${p}</p><button class="btn sm" type="button" data-i="${i}">See it live</button></article>`).join('');
  $('concepts').querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => app.openSim(ideas[+b.dataset.i][3])));
}

/* ================================================================== materials */
function materials() {
  drawMicro();
  const x = Array.from({ length: 141 }, (_, i) => i * 10), d = { x };
  for (const k of Object.keys(MATS)) d[k] = x.map(T => muAt(MATS[k], T));
  const ch = new XYChart($('muCv'), { xlabel: '°C', xfmt: v => fmtN(v) + '°', panes: [{ title: 'μ', h: 1, l: { min: 0, max: 0.7, dp: 2 }, refs: [], series: [{ key: 'iron', label: 'Cast iron', short: 'iron', color: '#b8322c', w: 2, dp: 2 }, { key: 'ccm', label: 'Carbon ceramic', short: 'C/SiC', color: C.warn, w: 2, dp: 2 }, { key: 'cc', label: 'Carbon-carbon', short: 'C/C', color: C.cool, w: 2, dp: 2 }] }] });
  ch.set(d);
  const rows = [['Density', m => `${fmtN(m.rho)} kg/m³`], ['Thermal conductivity (in plane / through)', m => `${m.kr} / ${m.kz} W/m·K`], ['Specific heat at 20 → 800 °C', m => `${fmtN(m.cp(20))} → ${fmtN(m.cp(800))} J/kg·K`], ['Emissivity', m => m.eps], ['Young\'s modulus', m => `${fmtN(m.E / 1e9)} GPa`], ['Thermal expansion', m => `${(m.alpha * 1e6).toFixed(1)} µm/m·K`], ['Strength used for stress', m => `${fmtN(m.uts / 1e6)} MPa`], ['Working window', m => `${m.optLo}–${m.optHi} °C`], ['Upper limit', m => `${fmtN(m.tMax)} °C`], ['Oxidation starts', m => m.oxOn ? `≈${m.oxOn} °C` : '–'], ['Reference μ', m => m.muRef.toFixed(2)], ['Pad', m => m.pad.name]];
  const ms = Object.values(MATS);
  $('propTable').innerHTML = `<thead><tr><th>Property</th>${ms.map(m => `<th>${m.short}</th>`).join('')}</tr></thead><tbody>${rows.map(([l, f]) => `<tr><td>${l}</td>${ms.map(m => `<td class="num">${f(m)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
