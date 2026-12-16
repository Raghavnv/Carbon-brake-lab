// Model check: prints the twin's predictions next to the published figures for every circuit.
// Run with:  node tools/check.mjs [trackId] [carId] [laps]
import { Sim, buildProfile, prepareTrack, airDensity, kmh, fmtLap } from '../js/physics.js';
import { TRACKS, trackById } from '../js/data/tracks.js';
import { carById } from '../js/data/cars.js';

const [, , onlyTrack, onlyCar, lapsArg] = process.argv;
const tracks = onlyTrack ? [trackById(onlyTrack)] : TRACKS;
for (const tr of tracks) {
  const ref = carById(tr.ref); prepareTrack(tr, ref);
  const car = onlyCar ? carById(onlyCar) : ref;
  const rho = airDensity(tr.alt, tr.amb);
  const P = buildProfile(tr, car, { rho, wet: false });
  let brakeT = 0; P.corners.forEach(c => { if (c.brakeDist > 5) brakeT += c.brakeTime; });
  console.log(`\n== ${tr.name} (${car.name})  lap ${fmtLap(P.lapTime)}  ref ${fmtLap(tr.refLap.t)}  (${((P.lapTime / tr.refLap.t - 1) * 100).toFixed(1)}%)  braking ${brakeT.toFixed(1)} s/lap  rho ${rho.toFixed(3)}`);
  for (const c of P.corners) {
    const p = c.pub || {};
    console.log(`  ${c.name.padEnd(22)} in ${kmh(c.vEntry).toFixed(0).padStart(4)} apex ${kmh(c.vMinCar).toFixed(0).padStart(4)}  brk ${c.brakeDist.toFixed(0).padStart(4)} m ${c.brakeTime.toFixed(2)} s` +
      (c.pub ? `   | pub in ${p.vIn ?? '-'} out ${p.vOut ?? '-'} d ${p.dist ?? '-'} t ${p.time ?? '-'} g ${p.g ?? '-'}` : ''));
  }
  const laps = +(lapsArg || 4);
  const geo = { D: car.D, t: car.t, vent: car.vent };
  const sim = new Sim({ car, env: { amb: tr.amb, alt: tr.alt, air: 1, bias: car.bias, wet: false }, matA: car.mat, matB: null, geo, track: tr, prewarm: true });
  const dt = 1 / 120; let tmax = 0, tsum = 0, n = 0, fl = 0;
  while (sim.lap < laps && sim.t < 3600) { sim.step(dt); if (sim.lap >= 1) { tsum += sim.A.Ts; n++; tmax = Math.max(tmax, sim.A.Tmax); fl = Math.max(fl, sim.A.Tfluid); } }
  const last = sim.cornerLog.filter(r => r.lap === laps);
  console.log(`  sim laps: ${sim.lapTimes.map(fmtLap).join(' ')}  disc avg ${(tsum / n).toFixed(0)} °C  peak ${tmax.toFixed(0)} °C  pad ${sim.A.padPeak.toFixed(0)}  fluid ${fl.toFixed(0)}  mass ${sim.A.mass.toFixed(2)} kg  ox ${sim.A.ox.toFixed(3)}%  overshoots ${sim.overshoot}`);
  for (const r of last) console.log(`    ${r.name.padEnd(22)} ${kmh(r.vIn).toFixed(0)}→${kmh(r.vOut).toFixed(0)}  ${r.dist.toFixed(0)} m ${r.time.toFixed(2)} s  ${r.g.toFixed(2)} g  T ${r.T.toFixed(0)}`);
}
