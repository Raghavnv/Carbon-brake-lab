// Suggests apex positions so the reference car reaches the published entry speed at corners that have one.
import { buildProfile, prepareTrack, airDensity, kmh } from '../js/physics.js';
import { TRACKS } from '../js/data/tracks.js';
import { carById } from '../js/data/cars.js';
for (const tr of TRACKS) {
  const ref = carById(tr.ref); prepareTrack(tr, ref); const rho = airDensity(tr.alt, tr.amb);
  for (let it = 0; it < 30; it++) {
    const P = buildProfile(tr, ref, { rho });
    let moved = false;
    P.corners.forEach((c, k) => { const pub = c.pub?.vIn; if (!pub) return; const err = kmh(c.vEntry) - pub; if (Math.abs(err) > 2) { tr.corners[k].at -= Math.sign(err) * Math.min(60, Math.abs(err) * 3); moved = true; } });
    if (!moved) break;
  }
  const P = buildProfile(tr, ref, { rho });
  console.log(tr.id, P.corners.filter(c => c.pub?.vIn).map(c => `${c.name}: at ${c.at.toFixed(0)} in ${kmh(c.vEntry).toFixed(0)}/${c.pub.vIn}`).join(' | '), 'lap', P.lapTime.toFixed(1), '/', tr.refLap.t);
}
