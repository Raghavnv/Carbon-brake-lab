/* Carbon Brake Lab · physics core
   Pure functions and classes, no DOM. Shared by the live simulator, the Data Lab and the calibration tools.
   Units are SI inside (m, s, kg, W, °C for temperatures). */

export const G = 9.81, SIGMA = 5.670e-8, RGAS = 8.314;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const kmh = v => v * 3.6;
export const ms = v => v / 3.6;

/* ------------------------------------------------------------------ materials
   Typical values from published literature for each material family. Specific heat rises with temperature,
   which matters: a C/C disc at 1000 °C stores about twice the heat per degree it does when cold. */
export const MATS = {
  iron: {
    key: 'iron', name: 'Grey cast iron', short: 'Cast iron', family: 'Metal',
    rho: 7200, kr: 50, kz: 48, eps: 0.55, E: 110e9, alpha: 11e-6, nu: 0.26, uts: 250e6,
    cp: T => 460 + 0.36 * clamp(T, 0, 900),
    tMax: 750, optLo: 0, optHi: 550, glowFrom: 525,
    oxOn: null, oxA: 0, oxEa: 0,
    muRef: 0.42,
    mu: [[-20, 0.39], [100, 0.41], [300, 0.42], [450, 0.42], [550, 0.39], [650, 0.32], [750, 0.25], [1000, 0.17], [1400, 0.13]],
    pad: { name: 'Sintered metallic race pad', k: 3.5, rho: 2900, cp: 900, wear: 0.012 },
    look: { base: '#70767d', caliper: '#b8322c', pattern: 'iron' },
    note: 'Iron grips well from cold and is cheap, but fades above about 550 °C and is heavy.'
  },
  ccm: {
    key: 'ccm', name: 'Carbon ceramic (C/SiC)', short: 'Carbon ceramic', family: 'Ceramic matrix composite',
    rho: 2450, kr: 35, kz: 20, eps: 0.85, E: 35e9, alpha: 2.8e-6, nu: 0.2, uts: 120e6,
    cp: T => 720 + 0.55 * clamp(T, 0, 1150),
    tMax: 1000, optLo: 150, optHi: 900, glowFrom: 525,
    oxOn: 450, oxA: 45, oxEa: 110e3,
    muRef: 0.43,
    mu: [[-20, 0.31], [20, 0.33], [100, 0.37], [200, 0.42], [700, 0.43], [900, 0.42], [1050, 0.37], [1200, 0.31], [1500, 0.25]],
    pad: { name: 'CCM-specific ceramic pad', k: 4, rho: 2500, cp: 950, wear: 0.009 },
    look: { base: '#3a3d42', caliper: '#e3b51c', pattern: 'ccm' },
    note: 'About half the mass of iron, stable friction to about 1,000 °C, but needs heat to bite and oxidises on track.'
  },
  cc: {
    key: 'cc', name: 'Carbon-carbon (C/C)', short: 'Carbon-carbon', family: 'Carbon composite',
    rho: 1800, kr: 60, kz: 25, eps: 0.9, E: 15e9, alpha: 1.2e-6, nu: 0.2, uts: 110e6,
    cp: T => 720 + 0.85 * clamp(T, 0, 1250),
    tMax: 1200, optLo: 350, optHi: 1000, glowFrom: 525,
    oxOn: 500, oxA: 500, oxEa: 110e3,
    muRef: 0.56,
    mu: [[-20, 0.16], [100, 0.2], [250, 0.3], [400, 0.47], [500, 0.55], [900, 0.58], [1100, 0.52], [1300, 0.42], [1600, 0.32]],
    pad: { name: 'Carbon-carbon pad', k: 25, rho: 1800, cp: 1100, wear: 0.006 },
    look: { base: '#26282c', caliper: '#2c3138', pattern: 'cc' },
    note: 'Lightest and strongest when hot, almost useless when cold, and burns away quickly above 500 °C.'
  }
};
export function muAt(m, T) {
  const t = m.mu; if (T <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (T <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (T - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
  return t[t.length - 1][1];
}
export const effusivity = (k, rho, cp) => Math.sqrt(k * rho * cp);

export const FLUIDS = {
  dot4: { name: 'DOT 4 (road)', dry: 230, wet: 155 },
  race: { name: 'Racing fluid', dry: 312, wet: 204 },
  none: { name: 'Sealed race system', dry: 330, wet: 230 }
};

/* ------------------------------------------------------------------ air */
export function airDensity(altM = 0, TambC = 20) { return 1.225 * Math.exp(-altM / 8434) * (288.15 / (273.15 + TambC)); }

/* ------------------------------------------------------------------ disc thermal model
   A 2-D (radius × thickness) finite-difference model of one friction plate of a ventilated disc, plus lumped
   nodes for the hat, the pad and the caliper/fluid. Heat enters the face under the pad band, weighted by radius
   (sliding speed ∝ r). It leaves by convection (faces, vane channels, rim), radiation and conduction into the hat. */
export const NR = 8, NZ = 6;

export class Disc {
  constructor(matKey, geo, opts = {}) {
    this.key = matKey; this.m = MATS[matKey]; this.fluid = FLUIDS[opts.fluid || 'race'];
    this.calib = { h: 1, gamma: 1, ...opts.calib };
    this.setGeo(geo);
  }
  setGeo(g) {
    const m = this.m;
    this.Dmm = g.D; this.tmm = g.t; this.vent = g.vent ?? 1.6; this.solid = g.solid ?? (this.vent >= 2.8 ? 0.62 : 1);
    const Ro = g.D / 2000, Ri = Ro * (g.inner ?? 0.6), t = g.t / 1000;
    const tp = t * (g.plate ?? 0.3), tv = Math.max(0.002, t - 2 * tp);
    Object.assign(this, { Ro, Ri, t, tp, tv });
    const dr = (Ro - Ri) / NR, dz = tp / NZ; this.dr = dr; this.dz = dz;
    this.rc = new Float64Array(NR); this.Aface = new Float64Array(NR); this.V = new Float64Array(NR * NZ);
    this.Gz = new Float64Array(NR); this.Gr = new Float64Array(NR - 1);
    const p1 = Ri + 0.12 * (Ro - Ri), p2 = Ro - 0.02 * (Ro - Ri);
    this.padW = new Float64Array(NR); let wsum = 0;
    for (let i = 0; i < NR; i++) {
      const r0 = Ri + i * dr, r1 = r0 + dr, rc = (r0 + r1) / 2; this.rc[i] = rc;
      const A = Math.PI * (r1 * r1 - r0 * r0); this.Aface[i] = A;
      for (let j = 0; j < NZ; j++) this.V[i * NZ + j] = A * dz * this.solid;
      this.V[i * NZ + NZ - 1] += A * tv * 0.5 * 0.3 * this.solid;               // half the vane volume belongs to this plate
      this.Gz[i] = m.kz * A / dz;
      if (i < NR - 1) this.Gr[i] = m.kr * (2 * Math.PI * r1 * dz) / dr;
      const ov = Math.max(0, Math.min(r1, p2) - Math.max(r0, p1)) / dr;
      this.padW[i] = ov * A * rc; wsum += this.padW[i];
    }
    for (let i = 0; i < NR; i++) this.padW[i] /= wsum;
    this.padBand = [p1, p2];
    let vol = 0; for (let k = 0; k < NR * NZ; k++) vol += this.V[k];
    this.mass = 2 * vol * m.rho;                                     // two plates
    this.hatMass = (m.key === 'iron' ? 1.6 : 1.0) * (g.D / 380) ** 2; // aluminium or steel bell
    this.Ghat = (m.key === 'iron' ? 9 : 5) * (g.D / 380);           // W/K per plate through the bobbins / co-cast joint
    const padArea = 2 * (p2 - p1) * (p2 - p1) * 2.4;                 // two pads, each about 2.4× as long as tall
    this.padArea = padArea; this.padMass = padArea * (m.key === 'cc' ? 0.024 : 0.014) * m.pad.rho;
    this.calMass = clamp(2.2 * (g.D / 380) ** 1.5, 1.2, 4.5);
    const eD = effusivity(m.kz, m.rho, m.cp(300)), eP = effusivity(m.pad.k, m.pad.rho, m.pad.cp);
    this.gamma0 = eD / (eD + eP);
    this.T = new Float64Array(NR * NZ); this.Tn = new Float64Array(NR * NZ);
  }
  get gamma() { return clamp(this.gamma0 * this.calib.gamma, 0.3, 0.98); }
  reset(T0, Tpad = T0) {
    this.T.fill(T0); this.Thub = T0; this.Tpad = Tpad; this.Tcal = T0; this.Tfluid = T0;
    this.Ts = T0; this.Tc = T0; this.Tmax = T0; this.peak = T0; this.ox = 0; this.fat = 0; this.cycles = 0;
    this._cyc = false; this._cp = 0; this.qin = 0; this.qout = 0; this.qconv = 0; this.qrad = 0; this.qvent = 0;
    this.E = 0; this.sr = 0; this.padWear = 0; this.tAbove = 0; this.tInWin = 0; this.tTotal = 0; this.fluidPeak = T0;
    this.calPeak = T0; this.padPeak = Tpad;
  }
  /* temperature at the face, radius fraction f in [0,1] from inner to outer */
  faceAt(f) { const x = clamp(f * NR - 0.5, 0, NR - 1), i = Math.floor(x), k = x - i; const a = this.T[i * NZ], b = this.T[Math.min(NR - 1, i + 1) * NZ]; return a + (b - a) * k; }
  get mu() { return muAt(this.m, this.Ts); }
  get fade() { return this.mu / this.m.muRef; }
  h(v, rho, air) { return this.calib.h * air * (10 + 7.0 * Math.pow(Math.max(v, 0) * rho / 1.2, 0.8)); }
  /* Pin: braking power into this disc+pad pair (W). v: car speed. */
  step(Pin, v, Ta, rho, air, dt) {
    const m = this.m, T = this.T, Tn = this.Tn, h = this.h(v, rho, air);
    const hv = h * this.vent * 1.25 * (0.35 + 0.65 * clamp(v / 30, 0, 1)) + 6; // vanes pump air even at low speed
    // pads: incoming heat splits by effusivity; a pad hotter than the disc face hands heat back while in contact
    const Gc = Pin > 0 ? 60000 * this.padArea : 60 * this.padArea;
    const Qback = Gc * (this.Tpad - this.Ts);
    const Pd = Pin * this.gamma, Pplate = (Pd + Qback) / 2;
    let qc = 0, qr = 0, qv = 0;
    const TaK4 = (Ta + 273.15) ** 4;
    // stable sub-steps
    let cmin = Infinity;
    for (let i = 0; i < NR; i++) { const C = this.V[i * NZ] * m.rho * m.cp(T[i * NZ]); const Gs = 2 * this.Gz[i] + 2 * (this.Gr[Math.min(i, NR - 2)] || 0); cmin = Math.min(cmin, C / Gs); }
    const n = Math.max(1, Math.ceil(dt / (0.45 * cmin))), h_ = dt / n;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < NR; i++) for (let j = 0; j < NZ; j++) {
        const k = i * NZ + j, Tk = T[k];
        let q = 0;
        if (j > 0) q += this.Gz[i] * (T[k - 1] - Tk);
        if (j < NZ - 1) q += this.Gz[i] * (T[k + 1] - Tk);
        if (i > 0) q += this.Gr[i - 1] * (T[k - NZ] - Tk);
        if (i < NR - 1) q += this.Gr[i] * (T[k + NZ] - Tk);
        const A = this.Aface[i];
        if (j === 0) {
          q += Pplate * this.padW[i];
          const free = 1 - 0.15 * (this.padW[i] > 0 ? 1 : 0);      // pads shade part of the swept face
          const c = h * A * free * (Tk - Ta), r = m.eps * SIGMA * A * free * ((Tk + 273.15) ** 4 - TaK4);
          q -= c + r; if (s === n - 1) { qc += c; qr += r; }
        }
        if (j === NZ - 1) { const c = hv * A * (Tk - Ta); q -= c; if (s === n - 1) qv += c; }
        if (i === NR - 1) { const A2 = 2 * Math.PI * this.Ro * this.dz; const c = h * 1.4 * A2 * (Tk - Ta) + m.eps * SIGMA * A2 * ((Tk + 273.15) ** 4 - TaK4); q -= c; if (s === n - 1) qc += c; }
        if (i === 0) { const c = this.Ghat / NZ * (Tk - this.Thub); q -= c; }
        Tn[k] = Tk + q * h_ / (this.V[k] * m.rho * m.cp(Tk));
      }
      T.set(Tn);
      // hat / hub
      let qh = 0; for (let j = 0; j < NZ; j++) qh += this.Ghat / NZ * (T[j] - this.Thub);
      this.Thub += (2 * qh - h * 0.05 * (this.Thub - Ta)) * h_ / (this.hatMass * 900);
    }
    // pad and caliper / fluid (lumped)
    const Pp = Pin - Pd;
    const Gpc = 0.9, hp = h * 0.6;
    this.Tpad += (Pp - Qback - Gpc * (this.Tpad - this.Tcal) - hp * this.padArea * 0.6 * (this.Tpad - Ta)) * dt / (this.padMass * m.pad.cp);
    const view = m.eps * SIGMA * (this.Aface.reduce((a, b) => a + b, 0)) * 0.06 * ((this.Ts + 273.15) ** 4 - (this.Tcal + 273.15) ** 4);
    this.Tcal += (Gpc * (this.Tpad - this.Tcal) + view - (h * 1.2 + 8) * 0.07 * (this.Tcal - Ta)) * dt / (this.calMass * 900);
    this.Tfluid += (this.Tcal - this.Tfluid) * dt / 25;
    // summaries
    let ts = 0, tc = 0, tm = -1e9;
    for (let i = 0; i < NR; i++) { ts += T[i * NZ] * this.padW[i]; tc += T[i * NZ + NZ - 1] / NR; tm = Math.max(tm, T[i * NZ]); }
    this.Ts = ts; this.Tc = tc; this.Tmax = tm;
    this.qin = Pd + Qback; this.qconv = 2 * qc; this.qrad = 2 * qr; this.qvent = 2 * qv; this.qout = this.qconv + this.qrad + this.qvent;
    this.E += Pd * dt; if (tm > this.peak) this.peak = tm;
    this.fluidPeak = Math.max(this.fluidPeak, this.Tfluid); this.calPeak = Math.max(this.calPeak, this.Tcal); this.padPeak = Math.max(this.padPeak, this.Tpad);
    this.tTotal += dt; if (this.Ts > m.optHi) this.tAbove += dt; else if (this.Ts >= m.optLo) this.tInWin += dt;
    // thermal stress and fatigue (restrained surface, through-thickness gradient)
    let dT = 0; for (let i = 0; i < NR; i++) dT = Math.max(dT, T[i * NZ] - T[i * NZ + NZ - 1]);
    this.sr = 0.5 * m.E * m.alpha * Math.abs(dT) / (1 - m.nu) / m.uts;
    if (!this._cyc && this.sr > 0.15) { this._cyc = true; this._cp = this.sr; }
    if (this._cyc) { this._cp = Math.max(this._cp, this.sr); if (this.sr < 0.06) { this._cyc = false; this.cycles++; this.fat += 100 / (50 * Math.pow(1 / this._cp, 12)); } }
    // oxidation: Arrhenius over face nodes, % of disc mass
    if (m.oxA) { let r = 0; for (let i = 0; i < NR; i++) { const TK = T[i * NZ] + 273.15; r += m.oxA * Math.exp(-m.oxEa / (RGAS * TK)) * this.Aface[i]; } this.ox += r / (this.Aface.reduce((a, b) => a + b, 0)) * dt; }
    // pad wear, mm: grows with energy and with temperature above the material's window
    this.padWear += m.pad.wear * (Pp + Pd) / 1e6 * dt * (1 + Math.exp((this.Tpad - m.optHi) / 90)) * 0.5;
  }
  status() {
    const m = this.m, T = this.Ts, out = [];
    if (T > m.tMax) out.push(['Over limit', 'crit']);
    else if (this.fade < 0.85 && T > m.optHi) out.push(['Fading', 'crit']);
    else if (T > m.optHi) out.push(['Hot', 'warn']);
    else if (T < m.optLo && this.fade < 0.92) out.push(['Cold', 'cool']);
    else out.push(['In window', 'ok']);
    if (this.Tmax > 525) out.push(['Glowing', 'heat']);
    if (m.oxOn != null && this.Tmax > m.oxOn) out.push(['Oxidising', 'violet']);
    if (this.Tfluid > this.fluid.dry - 40) out.push(['Fluid near boiling', 'crit']);
    return out;
  }
}

/* ------------------------------------------------------------------ vehicle helpers */
export function aero(car, v, rho) { const q = 0.5 * rho * v * v; return { drag: q * car.CdA, down: q * car.ClA }; }
/* maximum deceleration the tyres allow, m/s² (without fade) */
export function gripDecel(car, v, rho, wet) { const { down, drag } = aero(car, v, rho); const mu = car.muT * (wet ? 0.68 : 1); return mu * (G + down / car.mass) + drag / car.mass + 0.012 * G; }
export function driveAccel(car, v, rho, wet) {
  const { down, drag } = aero(car, v, rho); const mu = car.muT * (wet ? 0.68 : 1);
  const traction = mu * (car.mass * G + down) * (car.awd ? 0.95 : 0.6);
  const F = Math.min(car.power * 1000 * 0.9 / Math.max(v, 3), traction);
  return (F - drag - 0.012 * car.mass * G) / car.mass;
}
export function apexSpeedFor(car, R, rho, wet) {
  const mu = car.muT * (wet ? 0.68 : 1);
  const den = car.mass / R - mu * 0.5 * rho * car.ClA;
  const top = car.top / 3.6;
  if (den <= 0) return top;
  return Math.min(top, Math.sqrt(mu * G * car.mass / den));
}
export function radiusFor(ref, vMin, rho) { // invert apexSpeedFor for the reference car
  const v = vMin / 3.6; return car_R(ref, v, rho);
}
function car_R(car, v, rho) { return v * v / (car.muT * (G + 0.5 * rho * car.ClA * v * v / car.mass)); }
/* give every corner a fixed radius worked out from the reference car at the track's own air density */
export function prepareTrack(track, refCar) {
  if (track._prepared) return track;
  const rho = airDensity(track.alt, track.amb);
  track.corners.forEach(c => { c.R = car_R(refCar, c.vMin / 3.6, rho); });
  track.corners.sort((a, b) => a.at - b.at);
  track._prepared = true; return track;
}

/* ------------------------------------------------------------------ lap speed profile (quasi-steady-state)
   The track is a list of corners: apex distance (m), corner radius (m, fixed for every car) and arc length.
   Forward pass = full throttle limited by power and traction; backward pass = braking limited by tyre grip
   and downforce; the profile is the lower of the two everywhere. */
export const DS = 2;
export function buildProfile(track, car, env) {
  const rho = env.rho, wet = env.wet, L = track.length, n = Math.ceil(L / DS);
  const lim = new Float64Array(n).fill(car.top / 3.6);
  const corners = track.corners.map(c => {
    const vA = apexSpeedFor(car, c.R, rho, wet), half = (c.arc || 40) / 2;
    for (let s = c.at - half; s <= c.at + half; s += DS) { const i = ((Math.round(s / DS) % n) + n) % n; lim[i] = Math.min(lim[i], vA); }
    return { ...c, vApex: vA, idx: ((Math.round(c.at / DS) % n) + n) % n };
  });
  let v = new Float64Array(n);
  // start from the slowest point so the lap wraps cleanly
  let i0 = 0; for (let i = 1; i < n; i++) if (lim[i] < lim[i0]) i0 = i;
  // forward
  v[i0] = lim[i0];
  for (let k = 1; k <= n; k++) { const i = (i0 + k) % n, p = (i0 + k - 1) % n; const a = driveAccel(car, v[p], rho, wet); v[i] = Math.min(lim[i], Math.sqrt(Math.max(0, v[p] * v[p] + 2 * Math.max(a, 0) * DS))); }
  // backward (twice round to settle wrap-around)
  for (let k = 0; k < 2 * n; k++) { const i = ((i0 - k) % n + n) % n, nx = (i + 1) % n; const a = gripDecel(car, v[nx], rho, wet) * 0.985; const vb = Math.sqrt(v[nx] * v[nx] + 2 * a * DS); if (vb < v[i]) v[i] = vb; }
  // lap time
  let t = 0; for (let i = 0; i < n; i++) t += DS / Math.max(v[i], 1);
  // braking zones per corner: walk back from apex while speed is rising backwards
  for (const c of corners) {
    let i = c.idx, steps = 0, plateau = 0;
    while (plateau < (c.arc || 40) / DS) { const p = (i - 1 + n) % n; if (v[p] <= v[i] + 0.01) { i = p; plateau++; } else break; }
    while (steps < n / 2) { const p = (i - 1 + n) % n; if (v[p] > v[i] + 0.01) { i = p; steps++; } else break; }
    c.vEntry = v[i]; c.brakeStart = i * DS; c.brakeDist = steps * DS;
    let bt = 0; for (let k = 0; k < steps; k++) { const j = (i + k) % n; bt += DS / Math.max(v[j], 1); } c.brakeTime = bt;
    c.vMinCar = v[c.idx];
  }
  return { v, n, L, lapTime: t, corners };
}
export function profileAt(P, s) { const x = ((s % P.L) + P.L) % P.L / DS, i = Math.floor(x) % P.n, k = x - Math.floor(x); return P.v[i] + (P.v[(i + 1) % P.n] - P.v[i]) * k; }

/* ------------------------------------------------------------------ the simulation
   One car, one front-left disc modelled in detail (both front discs see the same load), an optional comparison disc
   that receives exactly the same braking power, and a lumped rear disc for the visuals. */
export class Sim {
  constructor(o) { this.setup(o); }
  setup(o) {
    Object.assign(this, o); // car, env, matA, matB, geo, program|track|replay, calib
    const fluid = this.car.cls === 'road' || this.car.cls === 'suv' || this.car.cls === 'hatch' || this.car.cls === 'van' ? 'dot4' : 'race';
    this.A = new Disc(o.matA, o.geo, { fluid, calib: o.calib });
    this.B = o.matB ? new Disc(o.matB, o.geoB || o.geo, { fluid, calib: o.calib }) : null; // comparison disc: same car and braking, its own material/size
    this.R = new Disc(o.matA, { ...o.geo, D: o.geo.D * 0.92, t: o.geo.t * 0.85 }, { fluid, calib: o.calib });
    this.reset();
  }
  get rho() { return airDensity(this.env.alt || 0, this.env.amb); }
  reset() {
    this.t = 0; this.s = 0; this.lap = 0; this.lapT0 = 0; this.lapTimes = []; this.v = 0; this.b = 0; this.thr = 0; this.acc = 0; this.grade = 0;
    this.peakG = 0; this.events = []; this.flags = {}; this.stop = null; this.lastStop = null; this.stops = [];
    this.pedalEffort = 0; this.done = false; this.ci = 0; this.ct = 0; this.overshoot = 0; this.regenP = 0; this.Pfront = 0;
    const T0 = this.prewarm ? Math.max(this.env.amb, this.A.m.optLo + 120) : this.env.amb;
    this.A.reset(T0); this.B && this.B.reset(this.prewarm ? Math.max(this.env.amb, this.B.m.optLo + 120) : this.env.amb); this.R.reset(this.prewarm ? T0 * 0.7 : this.env.amb);
    // after an out lap the caliper and fluid are warm, not at disc temperature
    for (const d of [this.A, this.B, this.R]) if (d && this.prewarm) { const a = this.env.amb; d.Tcal = a + 0.22 * (d.Ts - a); d.Tfluid = a + 0.18 * (d.Ts - a); d.Thub = a + 0.4 * (d.Ts - a); d.fluidPeak = d.Tfluid; d.calPeak = d.Tcal; }
    if (this.track) { this.P = buildProfile(this.track, this.car, { rho: this.rho, wet: this.env.wet }); this.v = profileAt(this.P, 0); this.cornerI = 0; this.cornerLog = []; }
    if (this.program) { this.v = this.program.cmds[0].v ?? 0; }
    if (this.replay) { this.ri = 0; this.v = this.replay.v[0]; }
    this.log(0, 'ok', this.prewarm ? 'Discs pre-warmed to working temperature, as on an out lap.' : 'Discs start at outside temperature.');
  }
  log(t, cls, text) { this.events.unshift({ t, cls, text }); if (this.events.length > 60) this.events.pop(); }

  step(dt) {
    const car = this.car, m = car.mass, rho = this.rho, wet = !!this.env.wet, v = this.v;
    const { drag, down } = aero(car, v, rho); const roll = v > 0.05 ? 0.012 * m * G : 0; const Fg = m * G * Math.sin(Math.atan(this.grade));
    const muT = car.muT * (wet ? 0.68 : 1);
    const Fgrip = muT * (m * G + down);
    const fadeK = this.A.fade;
    const cap = 1.25 * Fgrip * fadeK;                       // brake system torque at full pedal, in tyre-force units
    let Freq = 0, thr = 0;                                   // requested retarding force from friction+regen
    if (this.track) ({ Freq, thr } = this.driveTrack(dt, drag, roll, Fg, Fgrip));
    else if (this.program) ({ Freq, thr } = this.driveProgram(dt, drag, roll, Fg, Fgrip));
    else if (this.replay) return this.stepReplay(dt);
    // regeneration takes part of the stop
    const regenF = car.regen ? Math.min(Freq, car.regen * 1000 / Math.max(v, 3)) : 0;
    let Ff = Math.max(0, Freq - regenF);
    let b = cap > 0 ? Ff / cap : 0; if (b > 1) { b = 1; }
    // pedal rate limit, like a real foot
    const bTarget = b; b = this.b + clamp(bTarget - this.b, -dt * 12, dt * 14);
    Ff = Math.min(b * cap, Fgrip); if (v <= 0.05) Ff = 0;
    const Fdrive = thr > 0 ? Math.min(thr * car.power * 1000 * 0.9 / Math.max(v, 3), muT * (m * G + down) * (car.awd ? 0.95 : 0.6)) : 0;
    let nv = v + (Fdrive + Fg - Ff - regenF - drag - roll) / m * dt; if (nv < 0) nv = 0;
    this.acc = (nv - v) / dt; this.v = nv; this.s += nv * dt; this.t += dt; this.b = b; this.thr = thr; this.regenP = regenF * v;
    this.pedalEffort = b * (1 / Math.max(fadeK, 0.2)) * 0.8;
    if (b > 0.02) this.peakG = Math.max(this.peakG, -this.acc / G);
    this.applyHeat(Ff * v, dt);
    this.checkEvents();
  }
  applyHeat(Pfric, dt) {
    const bias = this.env.bias, env = this.env, rho = this.rho, v = this.v;
    const Pf = Pfric * bias / 2, Pr = Pfric * (1 - bias) / 2; this.Pfront = Pf;
    this.A.step(Pf, v, env.amb, rho, env.air, dt); if (this.B) this.B.step(Pf, v, env.amb, rho, env.airB ?? env.air, dt);
    this.R.step(Pr, v, env.amb, rho, env.air * 0.8, dt);
  }
  driveTrack(dt, drag, roll, Fg, Fgrip) {
    const P = this.P, car = this.car, m = car.mass, v = this.v;
    const look = v * 0.12 + 1;
    const vt = profileAt(P, this.s + look);
    // stopping-distance logic: brake when the speed needed for the next limit requires it
    let aCmd = (vt - v) / 0.16;
    let Freq = 0, thr = 0;
    if (aCmd < -0.4) { Freq = Math.max(0, -aCmd * m - drag - roll + Fg); }
    else thr = clamp(aCmd / 3 + (vt > v - 0.5 ? 1 : 0), 0, 1);
    // laps and corners
    const lapS = this.s - this.lap * P.L;
    if (lapS >= P.L) { const lt = this.t - this.lapT0; this.lapTimes.push(lt); this.lap++; this.lapT0 = this.t; this.log(this.t, 'ok', `Lap ${this.lap} complete in ${fmtLap(lt)}.`); this.cornerI = 0; }
    const c = P.corners[this.cornerI];
    if (c) {
      const sl = this.s - this.lap * P.L;
      if (!this.stop && sl >= c.brakeStart - 1 && sl < c.at && c.brakeDist > 5) this.stop = { c, s0: this.s, v0: v, t0: this.t, peakG: 0, peakT: 0, E0: this.A.E };
      if (this.stop) { this.stop.peakG = Math.max(this.stop.peakG, -this.acc / G); this.stop.peakT = Math.max(this.stop.peakT, this.A.Tmax); }
      if (sl >= c.at) {
        if (this.stop) { const st = this.stop; const rec = { lap: this.lap + 1, name: c.name, vIn: st.v0, vOut: v, dist: this.s - st.s0, time: this.t - st.t0, g: st.peakG, T: st.peakT, E: this.A.E - st.E0, target: c.vApex, ref: c };
          this.cornerLog.push(rec); if (this.cornerLog.length > 400) this.cornerLog.shift(); this.lastStop = rec;
          if (v > c.vApex * 1.04) { this.log(this.t, 'crit', `${c.name}: arrived ${fmtN(kmh(v - c.vApex))} km/h too fast. The brakes could not slow the car in the usual distance.`); this.overshoot++; }
          this.stop = null; }
        // corner limits speed (tyres scrub off any overshoot; that energy goes into the tyres, not the brakes)
        this.cornerI++;
      }
      if (sl > c.at - (c.arc || 40) / 2 && sl < c.at + (c.arc || 40) / 2 && v > c.vApex * 1.06) this.v = lerp(v, c.vApex * 1.06, dt * 4);
    }
    return { Freq, thr };
  }
  driveProgram(dt, drag, roll, Fg, Fgrip) {
    const cmds = this.program.cmds, car = this.car, m = car.mass, v = this.v; let cmd = cmds[this.ci];
    let Freq = 0, thr = 0, done = false; this.ct += dt;
    const brakeF = a => Math.max(0, a * m - drag - roll + Fg);
    switch (cmd.do) {
      case 'cruise': { const vt = cmd.v; thr = clamp((drag + roll - Fg) * Math.max(v, 2) / (car.power * 1000) + 0.25 * (vt - v), 0, 1); if (v > vt + 1.5) Freq = brakeF(0.6 * (v - vt)); done = this.ct >= cmd.dur; break; }
      case 'accel': thr = cmd.thr ?? 1; done = v >= cmd.to || this.ct >= (cmd.max ?? 40); break;
      case 'brake': { const a = cmd.g != null ? cmd.g * G : cmd.b * Fgrip / m; Freq = brakeF(a); done = cmd.to <= 0 ? v <= 0.05 : v <= cmd.to; break; }
      case 'wait': done = this.ct >= cmd.dur; break;
      case 'hold': { const need = Fg - drag - roll; Freq = Math.max(0, need + 0.6 * (v - cmd.v) * m); thr = v < cmd.v - 1 && need < 0 ? 0.2 : 0; done = this.ct >= cmd.dur; break; }
      case 'grade': this.grade = cmd.value; done = true; break;
      case 'mark': this.log(this.t, cmd.cls || 'ok', cmd.text); done = true; break;
    }
    if (cmd.do === 'brake' && !this.stop && v > 3) this.stop = { s0: this.s, v0: v, t0: this.t, peakG: 0, peakT: 0, E0: this.A.E, name: cmd.name };
    if (this.stop) { this.stop.peakG = Math.max(this.stop.peakG, -this.acc / G); this.stop.peakT = Math.max(this.stop.peakT, this.A.Tmax); }
    if (done) {
      if (cmd.do === 'brake' && this.stop) { const st = this.stop, rec = { name: st.name || `Stop ${this.stops.length + 1}`, vIn: st.v0, vOut: v, dist: this.s - st.s0, time: this.t - st.t0, g: st.peakG, T: st.peakT, E: this.A.E - st.E0, fade: this.A.fade };
        this.stops.push(rec); this.lastStop = rec; this.stop = null;
        this.log(this.t, 'ok', `${rec.name}: ${v < 0.5 ? 'stopped' : 'slowed'} from ${fmtN(kmh(rec.vIn))}${v < 0.5 ? '' : ' to ' + fmtN(kmh(v))} km/h in ${fmtN(rec.dist)} m (${rec.time.toFixed(1)} s).`); }
      this.ci++; this.ct = 0;
      if (this.ci >= cmds.length) { if (this.program.loop != null) this.ci = this.program.loop; else { this.ci = cmds.length - 1; this.done = true; } }
    }
    return { Freq, thr };
  }
  /* replay a recorded speed trace (Data Lab): kinematics are prescribed, braking force comes from the deceleration */
  stepReplay(dt) {
    const R = this.replay, car = this.car, m = car.mass, rho = this.rho;
    this.t += dt; while (this.ri < R.t.length - 2 && R.t[this.ri + 1] <= this.t) this.ri++;
    if (this.t >= R.t[R.t.length - 1]) { this.done = true; }
    const i = this.ri, k = clamp((this.t - R.t[i]) / Math.max(1e-6, R.t[i + 1] - R.t[i]), 0, 1);
    const v = lerp(R.v[i], R.v[i + 1], k), a = lerp(R.a[i], R.a[i + 1], k);
    const { drag } = aero(car, v, rho); const roll = 0.012 * m * G, Fg = m * G * Math.sin(Math.atan(R.grade ? lerp(R.grade[i], R.grade[i + 1], k) : 0));
    let Freq = Math.max(0, -a * m - drag - roll + Fg - (car.engineBrake ?? 0.06) * m * G);
    if (R.brake) { const bp = lerp(R.brake[i], R.brake[i + 1], k); if (bp < 0.03) Freq = 0; }
    const regenF = car.regen ? Math.min(Freq, car.regen * 1000 / Math.max(v, 3)) : 0;
    const Ff = Math.max(0, Freq - regenF);
    this.acc = a; this.v = v; this.s += v * dt; this.b = clamp(Ff / (car.muT * (m * G + aero(car, v, rho).down) * 1.25 * this.A.fade), 0, 1); this.thr = a > 0.3 ? clamp(a / 6, 0, 1) : 0;
    this.applyHeat(Ff * v, dt);
    if (this.b > 0.02) this.peakG = Math.max(this.peakG, -a / G);
    this.checkEvents();
  }
  checkEvents() {
    const say = (d, who, id, on, off, msg, cls) => { const key = who + id; if (!this.flags[key] && on) { this.flags[key] = true; this.log(this.t, cls, `${who} (${d.m.short}): ${msg}`); } else if (this.flags[key] && off) this.flags[key] = false; };
    for (const [d, who] of [[this.A, 'Main disc'], [this.B, 'Comparison disc']]) {
      if (!d) continue; const m = d.m, T = d.Ts;
      say(d, who, 'glow', d.Tmax > 525, d.Tmax < 470, 'passed 525 °C and glows dull red.', 'heat');
      if (m.key === 'iron') say(d, who, 'eut', d.Tmax > 727, d.Tmax < 660, 'face above 727 °C, the eutectoid line on the Fe–C diagram. Hot spots that cool fast can turn to martensite, a cause of judder.', 'crit');
      say(d, who, 'fade', d.fade < 0.85 && T > m.optHi, d.fade > 0.95, `fade: friction down ${fmtN((1 - d.fade) * 100)}%, the driver needs more pedal for the same stop.`, 'crit');
      say(d, who, 'cold', T < m.optLo && this.b > 0.05 && d.fade < 0.9, T > m.optLo + 40, `cold bite: below about ${m.optLo} °C friction is only ${fmtN(d.fade * 100)}% of normal.`, 'cool');
      if (m.oxOn != null) say(d, who, 'ox', d.Tmax > m.oxOn, d.Tmax < m.oxOn - 60, `oxidation started above about ${m.oxOn} °C; the disc slowly loses mass.`, 'violet');
      say(d, who, 'over', d.Tmax > m.tMax, d.Tmax < m.tMax - 80, `over its working limit of ${fmtN(m.tMax)} °C.`, 'crit');
      say(d, who, 'fluid', d.Tfluid > d.fluid.dry - 40, d.Tfluid < d.fluid.dry - 70, `brake fluid at ${fmtN(d.Tfluid)} °C, close to its ${d.fluid.dry} °C boiling point. Vapour would give a long, soft pedal.`, 'crit');
    }
  }
  phase() {
    if (this.program) { const c = this.program.cmds[this.ci]?.do; if (c === 'hold') return 'Descending'; if (c === 'wait') return this.v < 0.1 ? 'Stopped' : 'Coasting'; }
    if (this.b > 0.03) return 'Braking'; if (this.thr > 0.05 && this.acc > 0.2) return 'Accelerating'; if (this.v < 0.1) return 'Stopped'; return 'Cruising';
  }
}

export const fmtN = (x, d = 0) => Number(x).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtLap = t => { if (!isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
