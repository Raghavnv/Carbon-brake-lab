/* Circuits and test procedures.

   Each circuit is a list of corners: apex position along the lap (m), the minimum speed the reference car carries
   through it (km/h) and the corner's arc length. The corner radius is worked out once from the reference car and is
   then a fixed property of the track, so every other car gets its own apex speed from its own grip and downforce.

   pub = figures published by the brake supplier (Brembo) and reported by the press, quoted as reported.
   Everything without pub is an estimate made for this model from the track layout. */

export const TRACKS = [
  {
    id: 'monza', name: 'Monza', full: 'Autodromo Nazionale Monza', country: 'Italy', length: 5793, alt: 162, amb: 28, ref: 'f1-2025', kind: 'F1 circuit',
    laps: 53, refLap: { t: 79.327, label: '2024 F1 pole lap' },
    facts: ['Brembo rates Monza 5 on its 1–5 brake difficulty scale (2024).', 'Six braking zones and just under 8 s of braking per lap (2024).', 'Average deceleration in the braking zones of about 4.5 g or more.', 'Long full-throttle straights make it hard to keep carbon discs warm; teams close the brake ducts.', 'F1 feature: brakes can reach up to 1,200 °C.'],
    corners: [
      { name: 'T1 Rettifilo', at: 900, vMin: 87, arc: 60, pub: { year: 2025, vIn: 318, vOut: 87, time: 3.22, dist: 153, g: 4.5, note: 'Brembo simulation figures' } },
      { name: 'T3 Curva Grande', at: 1520, vMin: 290, arc: 280 },
      { name: 'T4 Roggia', at: 2160, vMin: 119, arc: 60, pub: { vIn: 334, vOut: 119, time: 2.09, dist: 117, g: 4.9, pedal: 133 } },
      { name: 'T6 Lesmo 1', at: 2560, vMin: 185, arc: 80 },
      { name: 'T7 Lesmo 2', at: 2830, vMin: 175, arc: 70 },
      { name: 'T8 Ascari', at: 3880, vMin: 200, arc: 160 },
      { name: 'T11 Parabolica', at: 5080, vMin: 215, arc: 230 }
    ],
    sources: [['F1Technical: Monza first chicane', 'https://www.f1technical.net/news/27738'], ['Motorionline: Brembo on Monza', 'https://f1grandprix.motorionline.com/en/formula-1-gp-italia-brembo-analizza-limpegno-dei-sistemi-frenanti-sul-tracciato-di-monza/'], ['GPblog: Brembo 2024 Italian GP analysis', 'https://www.gpblog.com/en/news/brembo-analysis-on-2024-italian-grand-prix.html'], ['Formula1.com: braking at Monza', 'https://www.formula1.com/en/latest/article/watch-the-drivers-rely-heavily-on-their-brakes-at-high-speed-monza-so-how-do.3SBdVFYO9vIr1XM9nLVs1S']]
  },
  {
    id: 'montreal', name: 'Montréal', full: 'Circuit Gilles Villeneuve', country: 'Canada', length: 4361, alt: 13, amb: 24, ref: 'f1-2025', kind: 'F1 circuit',
    laps: 70, refLap: { t: 72.0, label: '2024 F1 pole lap' },
    facts: ['Known as a "brake killer": six of seven braking zones are rated very demanding (2023).', 'Hardest stops at Turns 6, 8, 10 and 13.', 'Peak deceleration of the 2017 season: 5.6 g at the final chicane, halving speed in under 50 m.', 'Short straights between stops leave little time for the discs to cool.'],
    corners: [
      { name: 'T1–2 Senna', at: 330, vMin: 95, arc: 120 },
      { name: 'T3–4', at: 920, vMin: 150, arc: 70 },
      { name: 'T6–7', at: 1700, vMin: 120, arc: 70 },
      { name: 'T8–9', at: 2290, vMin: 130, arc: 70 },
      { name: 'T10 Hairpin', at: 2960, vMin: 65, arc: 40, pub: { vIn: 290, vOut: 65, time: 2.6, g: 5.25, pedal: 141 } },
      { name: 'T13–14 Final chicane', at: 4150, vMin: 140, arc: 60, pub: { year: 2017, g: 5.6, note: 'peak deceleration of the season' } }
    ],
    sources: [['Formula1.com: why brakes feel the strain in Canada', 'https://www.formula1.com/en/latest/article/under-pressure-why-brake-systems-feel-the-strain-in-canada.7CXceKaKp85uu52wrUhkjK'], ['Motorsport.com: the biggest stop of the season (2017)', 'https://www.motorsport.com/f1/news/braking-power-whats-the-biggest-stop-of-the-formula-1-season/3221934/'], ['Autosport: Montreal braking demands', 'https://www.autosport.com/f1/news/how-formula-1-teams-tackle-montreals-extreme-braking-demands-5320281/5320281/']]
  },
  {
    id: 'bahrain', name: 'Bahrain', full: 'Bahrain International Circuit', country: 'Bahrain', length: 5412, alt: 7, amb: 26, ref: 'f1-2025', kind: 'F1 circuit',
    laps: 57, refLap: { t: 89.179, label: '2024 F1 pole lap' },
    facts: ['Eight braking zones: four hard, three medium, one light.', '15.9 s of braking per lap (Brembo, 2025).', 'Turn 1 follows a 1.1 km straight and is the hardest stop.'],
    corners: [
      { name: 'T1', at: 640, vMin: 66, arc: 40, pub: { year: 2025, vIn: 313, vOut: 66, time: 2.89, dist: 124, g: 4.2, kW: 2112 } },
      { name: 'T3', at: 1000, vMin: 230, arc: 80 },
      { name: 'T4', at: 1500, vMin: 115, arc: 60 },
      { name: 'T5–7 Esses', at: 1900, vMin: 190, arc: 250 },
      { name: 'T8', at: 2350, vMin: 85, arc: 40 },
      { name: 'T10', at: 2860, vMin: 95, arc: 50 },
      { name: 'T11', at: 3350, vMin: 170, arc: 80 },
      { name: 'T12', at: 3700, vMin: 260, arc: 150 },
      { name: 'T13', at: 4200, vMin: 105, arc: 50 },
      { name: 'T14', at: 4900, vMin: 115, arc: 50 },
      { name: 'T15', at: 5160, vMin: 210, arc: 80 }
    ],
    sources: [['Motorsport.com: biggest stops (2017)', 'https://www.motorsport.com/f1/news/braking-power-whats-the-biggest-stop-of-the-formula-1-season/3221934/'], ['ConceptCarz: Brembo brake facts, Bahrain', 'https://www.conceptcarz.com/a45649/brembo-formula-1-bahrain.aspx'], ['The Paddock Magazine: Brembo brake facts, Bahrain', 'https://www.thepaddockmagazine.com/brembo-brake-facts-bahrain/']]
  },
  {
    id: 'singapore', name: 'Singapore', full: 'Marina Bay Street Circuit', country: 'Singapore', length: 4940, alt: 15, amb: 30, ref: 'f1-2025', kind: 'F1 street circuit', night: true,
    laps: 62, refLap: { t: 89.525, label: '2024 F1 pole lap' },
    facts: ['15 braking sections: four demanding, five medium, six light (2023).', 'About 23% of each lap is spent braking.', 'Nine stops need more than 100 kg on the pedal and at least 3.4 g.', 'Hot, humid night race with little time to cool between corners.'],
    corners: [
      { name: 'T1–2', at: 420, vMin: 130, arc: 100 },
      { name: 'T3', at: 600, vMin: 90, arc: 40 },
      { name: 'T5', at: 1120, vMin: 225, arc: 80 },
      { name: 'T7 Memorial', at: 1520, vMin: 96, arc: 40, pub: { year: 2013, vIn: 266, vOut: 96, time: 1.89, dist: 86, g: 4.45, pedal: 116, note: 'older layout and cars' } },
      { name: 'T8', at: 1760, vMin: 115, arc: 40 },
      { name: 'T9', at: 2060, vMin: 120, arc: 40 },
      { name: 'T10', at: 2420, vMin: 130, arc: 40 },
      { name: 'T11–12', at: 2760, vMin: 138, arc: 60 },
      { name: 'T13 Hairpin', at: 3060, vMin: 90, arc: 30 },
      { name: 'T14', at: 3650, vMin: 90, arc: 40, pub: { year: 2023, vIn: 289, vOut: 90, time: 2.28, dist: 96 } },
      { name: 'T16–17', at: 4060, vMin: 115, arc: 80 },
      { name: 'T18–19', at: 4450, vMin: 126, arc: 60 },
      { name: 'T20–23', at: 4760, vMin: 140, arc: 100 }
    ],
    sources: [['ConceptCarz: Brembo brake facts, Singapore', 'https://www.conceptcarz.com/view/a51549/view/eras.aspx?eraID=1'], ['ScuderiaFans: Brembo preview, Marina Bay', 'https://scuderiafans.com/f1-singapore-gp-brembo-preview-the-critical-factor-for-brakes-at-marina-bay/'], ['Formula1.it: 2013 Singapore ID card (PDF)', 'https://www.formula1.it/2013/ID%20Card%20Singapore.pdf']]
  },
  {
    id: 'spa', name: 'Spa-Francorchamps', full: 'Circuit de Spa-Francorchamps', country: 'Belgium', length: 7004, alt: 400, amb: 18, ref: 'f1-2025', kind: 'F1 circuit',
    laps: 44, refLap: { t: 113.159, label: '2024 F1 fastest qualifying lap' },
    facts: ['Brembo rates Spa 4 on its 1–5 scale; three of seven braking zones are demanding.', 'Average deceleration in the braking zones of 4.2 g (2019).', 'Only about 12% of the lap is spent braking, so discs cool a lot on the long flat-out sections.'],
    corners: [
      { name: 'T1 La Source', at: 390, vMin: 70, arc: 40, pub: { vOut: 70, note: 'Renault: speed drops to about 70 km/h' } },
      { name: 'Eau Rouge–Raidillon', at: 920, vMin: 290, arc: 200 },
      { name: 'T5 Les Combes', at: 2160, vMin: 125, arc: 80, pub: { dv: 210, time: 1.23, dist: 118, note: 'speed drop quoted, not entry and exit' } },
      { name: 'T8 Bruxelles', at: 2760, vMin: 110, arc: 60 },
      { name: 'T9 Rivage', at: 3150, vMin: 92, arc: 50 },
      { name: 'T10 Pouhon', at: 3760, vMin: 205, arc: 250 },
      { name: 'T12 Fagnes', at: 4500, vMin: 145, arc: 80 },
      { name: 'T15 Stavelot', at: 4960, vMin: 150, arc: 120 },
      { name: 'Blanchimont', at: 5900, vMin: 300, arc: 200 },
      { name: 'T18 Bus Stop', at: 6720, vMin: 92, arc: 70, pub: { vIn: 333, vOut: 92, dist: 134 } }
    ],
    sources: [['The Brake Report: Spa tough on brakes', 'https://thebrakereport.com/spa-f1-circuit-tough-on-brakes/'], ['The Paddock Magazine: Brembo brake facts, Belgium', 'https://www.thepaddockmagazine.com/brembo-brake-facts-belgium'], ['Motorsport.com: Renault on the Belgian GP', 'https://motorsport.com/f1/news/renault-sport-point-of-view-on-belgian-gp/439206/']]
  },
  {
    id: 'yas', name: 'Abu Dhabi', full: 'Yas Marina Circuit', country: 'UAE', length: 5281, alt: 5, amb: 27, ref: 'f1-2025', kind: 'F1 circuit', night: true,
    laps: 58, refLap: { t: 82.595, label: '2024 F1 pole lap' },
    facts: ['Hardest stop after a 1.2 km straight: 322 to 74 km/h in 120 m at 5.4 g.', 'One Brembo release quotes 2,343 kW of braking power and 169 kg of pedal load.', 'Rated 3 on Brembo\'s 1–5 difficulty scale.'],
    corners: [
      { name: 'T1', at: 330, vMin: 125, arc: 60 },
      { name: 'T2–4', at: 800, vMin: 245, arc: 200 },
      { name: 'T5 Hairpin', at: 1250, vMin: 92, arc: 40 },
      { name: 'T6–7 Chicane', at: 2560, vMin: 74, arc: 60, pub: { vIn: 322, vOut: 74, time: 2.63, dist: 120, g: 5.4 } },
      { name: 'T9', at: 3600, vMin: 100, arc: 50 },
      { name: 'T12', at: 4060, vMin: 148, arc: 60 },
      { name: 'T14–15', at: 4500, vMin: 126, arc: 80 },
      { name: 'T16', at: 4860, vMin: 172, arc: 80 }
    ],
    sources: [['ConceptCarz: Brembo brake facts, Abu Dhabi', 'https://www.conceptcarz.com/a48505/brembo-formula-1-abu-dhabi.aspx'], ['Sky Sport Italia: Turn 6 analysis (2023)', 'https://sport.sky.it/formula-1/2023/11/24/f1-gp-abu-dhabi-curva-6-freni-video'], ['The Paddock Magazine: Brembo brake facts, Abu Dhabi', 'https://thepaddockmagazine.com/brembo-brake-facts-abu-dhabi']]
  },
  {
    id: 'mexico', name: 'Mexico City', full: 'Autódromo Hermanos Rodríguez', country: 'Mexico', length: 4304, alt: 2240, amb: 21, ref: 'f1-2025', kind: 'F1 circuit · high altitude',
    laps: 71, refLap: { t: 75.946, label: '2024 F1 pole lap' },
    facts: ['At 2,240 m the air is about 22% thinner, so it carries away much less heat. Teams ran discs with about 1,400 cooling holes here.', 'Ten braking zones: three demanding, seven light. Brembo rates it 4 of 5.', 'One stop quoted at 372 to 110 km/h in 2.6 s (corner not named; most likely Turn 1).'],
    corners: [
      { name: 'T1', at: 1150, vMin: 110, arc: 60, pub: { vIn: 372, vOut: 110, time: 2.6, note: 'corner not named in the source' } },
      { name: 'T4', at: 1760, vMin: 80, arc: 40, pub: { year: 2021, dv: 225, dist: 126, g: 4.5 } },
      { name: 'T6', at: 2160, vMin: 95, arc: 40 },
      { name: 'T7–11 Esses', at: 2700, vMin: 180, arc: 300 },
      { name: 'T12', at: 3250, vMin: 120, arc: 60 },
      { name: 'T13 Stadium', at: 3660, vMin: 70, arc: 40 },
      { name: 'T16', at: 4060, vMin: 115, arc: 60 }
    ],
    sources: [['ConceptCarz: Brembo brake facts, Mexico', 'https://www.conceptcarz.com/a52002/brembo-formula-1-mexico-grand-prix.aspx'], ['Autosport: Ferrari\'s 1,400-hole brake disc', 'https://www.autosport.com/f1/news/ferrari-first-f1-team-to-try-ground-breaking-1400-hole-brake-disc-5284399/5284399/'], ['The Brake Report: Mexico City brake challenges', 'https://thebrakereport.com/mexico-city-gp-brembo-details-brake-challenges/']]
  },
  {
    id: 'lemans', name: 'Le Mans', full: 'Circuit de la Sarthe', country: 'France', length: 13626, alt: 50, amb: 14, ref: 'hyper963', kind: 'Endurance · 24 hours', night: true,
    laps: 380, refLap: { t: 205, label: 'typical Hypercar qualifying lap (≈3:25)' },
    facts: ['Braking in 8 of the 21 corners; deceleration stays under about 3–3.5 g.', 'Brakes are used up to 4,000 times in 24 hours.', 'Disc temperature averages about 400 °C over the race, with peaks above 1,000 °C in heavy stops.', 'Carbon discs lose 3–4 mm of thickness over the race; iron discs about 1 mm, but their pads lose about 20 mm.', 'At night the problem flips: teams fight to keep carbon brakes warm enough.'],
    corners: [
      { name: 'Dunlop chicane', at: 700, vMin: 130, arc: 100 },
      { name: 'Tertre Rouge', at: 1700, vMin: 165, arc: 200 },
      { name: 'Chicane 1 (Mulsanne)', at: 3900, vMin: 130, arc: 80 },
      { name: 'Chicane 2 (Mulsanne)', at: 6200, vMin: 130, arc: 80 },
      { name: 'Mulsanne corner', at: 8000, vMin: 85, arc: 40 },
      { name: 'Indianapolis', at: 10400, vMin: 160, arc: 100 },
      { name: 'Arnage', at: 11000, vMin: 80, arc: 40 },
      { name: 'Porsche Curves', at: 12000, vMin: 190, arc: 500 },
      { name: 'Ford chicanes', at: 13200, vMin: 100, arc: 120 }
    ],
    refTemps: { avg: 400, peak: 1000 },
    sources: [['24h-lemans.com: Brembo on Hypercar brakes', 'https://www.24h-lemans.com/en/news/brembo-sheds-light-on-24-hours-of-le-mans-hypercar-brake-systems-59607'], ['24h-lemans.com: why brakes glow red', 'https://www.24h-lemans.com/en/news/why-do-brakes-glow-red-during-the-24-hours-of-le-mans-59648'], ['Autocar: managing brakes in a 24-hour race', 'https://www.autocar.co.uk/node/87174'], ['The Drive: F1 vs LMP1 braking systems', 'https://www.thedrive.com/accelerator/21435/the-difference-between-formula-1-and-lmp1-braking-systems']]
  },
  {
    id: 'nordschleife', name: 'Nürburgring Nordschleife', full: 'Nürburgring Nordschleife (20.8 km)', country: 'Germany', length: 20832, alt: 600, amb: 16, ref: 'gt3rs', kind: 'Road-car benchmark',
    laps: 1, refLap: { t: 409.3, label: 'road-car record class (≈6:49)' },
    facts: ['The benchmark for road-car development: 20.8 km, about 300 m of height change and over 70 corners.', 'No published brake data per corner was found; all corner speeds here are estimates for a track-focused road car.', 'Long flat-out sections let discs cool, but heavy stops into Aremberg, Breidscheid and the Karussell build heat.'],
    corners: [
      { name: 'Hatzenbach', at: 1600, vMin: 100, arc: 300 }, { name: 'Hocheichen', at: 2700, vMin: 110, arc: 80 },
      { name: 'Flugplatz', at: 4000, vMin: 165, arc: 150 }, { name: 'Aremberg', at: 5100, vMin: 82, arc: 60 },
      { name: 'Adenauer Forst', at: 6400, vMin: 88, arc: 80 }, { name: 'Metzgesfeld', at: 7300, vMin: 128, arc: 150 },
      { name: 'Kallenhard', at: 8000, vMin: 100, arc: 80 }, { name: 'Wehrseifen', at: 8800, vMin: 70, arc: 40 },
      { name: 'Breidscheid', at: 9400, vMin: 74, arc: 50 }, { name: 'Ex-Mühle', at: 9900, vMin: 85, arc: 40 },
      { name: 'Lauda-Links', at: 10500, vMin: 115, arc: 60 }, { name: 'Bergwerk', at: 11000, vMin: 100, arc: 60 },
      { name: 'Klostertal', at: 12500, vMin: 95, arc: 60 }, { name: 'Karussell', at: 13400, vMin: 68, arc: 120 },
      { name: 'Hohe Acht', at: 14300, vMin: 128, arc: 100 }, { name: 'Brünnchen', at: 15900, vMin: 110, arc: 100 },
      { name: 'Pflanzgarten', at: 16600, vMin: 145, arc: 150 }, { name: 'Schwalbenschwanz', at: 17600, vMin: 115, arc: 100 },
      { name: 'Kleines Karussell', at: 17950, vMin: 88, arc: 50 }, { name: 'Galgenkopf', at: 18600, vMin: 128, arc: 100 },
      { name: 'Hohenrain chicane', at: 20700, vMin: 105, arc: 60 }
    ],
    sources: [['Porsche: PCCB explained', 'https://www.porsche.com/stories/innovation/porsche-ceramic-composite-brakes-pccb-explained/']]
  }
];
export const trackById = id => TRACKS.find(t => t.id === id);

/* ---------------------------------------------------------------- test procedures */
export const TESTS = {
  stop: { name: 'Single hard stop', tag: 'Test', desc: 'Cruise at the start speed, then one full stop. Shows the spike from one big stop and how slowly a parked disc cools.' },
  ams10: { name: '10-stop warm test', tag: 'Magazine test', desc: 'Nine full stops from 100 km/h to heat the brakes, then the 10th stop is measured, as in auto motor und sport\'s warm-brake ranking.' },
  fade: { name: 'Fade test', tag: 'Test', desc: 'Eight hard stops back to back with short sprints between them. Heat builds faster than it escapes.' },
  vmax: { name: 'Stop from top speed', tag: 'Test', desc: 'One full stop from 97% of the car\'s top speed. Energy grows with speed squared, so this is the biggest single load.' },
  dyno: { name: 'Dyno fade sequence', tag: 'Lab procedure', desc: 'Fifteen stops from 100 km/h at 0.4 g in quick succession, inspired by the fade section of SAE J2522 (AK Master). Simplified: real dyno tests also control start temperature.' },
  alpine: { name: 'Alpine pass descent', tag: 'OEM test', desc: 'A Grossglockner-style descent: about 13 km at an average 9% slope with hairpins, then parked with the brakes held. Watch the brake fluid keep heating after the car stops.' },
  city: { name: 'City traffic', tag: 'Road', desc: 'Gentle stops from 50 km/h every few seconds. Iron is happy here; carbon discs may never reach working temperature.' },
  cold: { name: 'Cold morning', tag: 'Road', desc: '4 °C outside, four stops from 80 km/h with the same pedal each time. Carbon discs bite less until they warm up.' }
};

export function buildProgram(id, car, P) {
  const G = 9.81, top = car.top / 3.6, c = [];
  const v100 = 100 / 3.6;
  if (id === 'stop') { c.push({ do: 'cruise', v: P.v0, dur: 3 }, { do: 'brake', to: 0, b: P.I, name: 'Hard stop' }, { do: 'wait', dur: Infinity }); return { cmds: c }; }
  if (id === 'vmax') { const v = top * 0.97; c.push({ do: 'accel', to: v, max: 120 }, { do: 'cruise', v, dur: 2 }, { do: 'brake', to: 0, b: 1, name: 'Stop from top speed' }, { do: 'wait', dur: Infinity }); return { cmds: c, startV: v }; }
  if (id === 'ams10') { c.push({ do: 'cruise', v: v100, dur: 2 }); for (let i = 0; i < 10; i++) { c.push({ do: 'brake', to: 0, b: 1, name: i < 9 ? `Heating stop ${i + 1}` : 'Measured 10th stop' }, { do: 'wait', dur: 1 }, { do: 'accel', to: v100, max: 20 }, { do: 'cruise', v: v100, dur: 1.5 }); } c.push({ do: 'wait', dur: Infinity }); return { cmds: c }; }
  if (id === 'fade') { c.push({ do: 'cruise', v: P.v0, dur: 2 }); for (let i = 0; i < 8; i++) c.push({ do: 'brake', to: P.v0 * 0.35, b: P.I, name: `Fade stop ${i + 1}` }, { do: 'accel', to: P.v0, max: 18 }); c.push({ do: 'cruise', v: Math.min(100 / 3.6, P.v0), dur: Infinity }); return { cmds: c }; }
  if (id === 'dyno') { c.push({ do: 'cruise', v: v100, dur: 2 }); for (let i = 0; i < 15; i++) c.push({ do: 'brake', to: 5 / 3.6, g: 0.4, name: `Fade stop ${i + 1}` }, { do: 'accel', to: v100, max: 25 }, { do: 'cruise', v: v100, dur: 4 }); c.push({ do: 'mark', text: 'Fade sequence complete; recovery at constant speed.' }, { do: 'cruise', v: 80 / 3.6, dur: Infinity }); return { cmds: c }; }
  if (id === 'alpine') {
    const v = 50 / 3.6; c.push({ do: 'cruise', v, dur: 3 }, { do: 'grade', value: 0.09 }, { do: 'mark', text: 'Descent starts: 9% average slope.' });
    for (let i = 0; i < 22; i++) c.push({ do: 'hold', v, dur: 30 }, { do: 'brake', to: 25 / 3.6, g: 0.35, name: `Hairpin ${i + 1}` }, { do: 'hold', v: 25 / 3.6, dur: 4 }, { do: 'grade', value: 0.09 });
    c.push({ do: 'grade', value: 0 }, { do: 'brake', to: 0, g: 0.3, name: 'Park at the bottom' }, { do: 'mark', text: 'Parked with the brakes held. No airflow now: heat soaks from the disc into the caliper and fluid.', cls: 'violet' }, { do: 'wait', dur: Infinity });
    return { cmds: c };
  }
  if (id === 'city') { c.push({ do: 'accel', to: 50 / 3.6, thr: 0.35, max: 15 }, { do: 'cruise', v: 50 / 3.6, dur: 6 }, { do: 'brake', to: 0, g: 0.3, name: 'City stop' }, { do: 'wait', dur: 4 }); return { cmds: c, loop: 0 }; }
  if (id === 'cold') { c.push({ do: 'cruise', v: 80 / 3.6, dur: 2 }); for (let i = 0; i < 4; i++) c.push({ do: 'brake', to: 0, g: 0.45, name: `Cold stop ${i + 1}` }, { do: 'wait', dur: 3 }, { do: 'accel', to: 80 / 3.6, thr: 0.6, max: 15 }, { do: 'cruise', v: 80 / 3.6, dur: 2 }); c.push({ do: 'brake', to: 0, g: 0.45, name: 'Cold stop 5' }, { do: 'wait', dur: Infinity }); return { cmds: c }; }
}

/* General reference figures used in the Data page and to check the model. */
export const REFERENCES = [
  { topic: 'F1 carbon-carbon discs', fact: 'Disc temperatures up to about 1,200 °C in the hardest stops; a working range of roughly 200–900 °C is often quoted.', src: ['Formula1.com', 'https://www.formula1.com/en/latest/article/watch-the-drivers-rely-heavily-on-their-brakes-at-high-speed-monza-so-how-do.3SBdVFYO9vIr1XM9nLVs1S'] },
  { topic: 'Le Mans Hypercar', fact: 'Disc temperature averages about 400 °C over 24 h with peaks above 1,000 °C; braking force stays under about 3.5 g.', src: ['24h-lemans.com', 'https://www.24h-lemans.com/en/news/brembo-sheds-light-on-24-hours-of-le-mans-hypercar-brake-systems-59607'] },
  { topic: 'Endurance working windows', fact: 'About 300–750 °C for cast-iron discs and 350–800 °C for carbon discs.', src: ['Autocar', 'https://www.autocar.co.uk/node/87174'] },
  { topic: 'LMP2 carbon discs', fact: 'Drilled with 48 ventilation holes; working range about 250–850 °C.', src: ['Brembo via VehicleServicePros', 'https://www.vehicleservicepros.com/industry-news/service-repair/article/21190552/brembos-lightweight-high-performance-braking-systems-for-the-24-hours-of-le-mans'] },
  { topic: 'Disc wear over 24 h', fact: 'Carbon discs lose 3–4 mm of thickness; iron discs about 1 mm while their pads lose about 20 mm.', src: ['The Drive', 'https://www.thedrive.com/features/how-brembo-makes-brakes-for-le-mans-f1-and-your-project-car'] },
  { topic: 'Carbon ceramic mass', fact: 'C/SiC discs weigh roughly half as much as grey cast-iron discs; about 20 kg saved per car.', src: ['SGL Carbon / Porsche', 'https://www.porsche.com/stories/innovation/porsche-ceramic-composite-brakes-pccb-explained/'] },
  { topic: 'Warm-brake road test', fact: '911 GT3 RS on 410 mm ceramic discs: 100–0 km/h in 28.2 m on warm brakes (10th of ten stops).', src: ['The Brake Report', 'https://thebrakereport.com/best-braking-cars-are-stopped-by-brembo/'] },
  { topic: 'MotoGP carbon discs', fact: 'Front carbon discs typically run from 600 °C to over 1,000 °C during a race.', src: ['MotoGP.com', 'https://www.motogp.com/en/news/2017/03/13/why-do-motogp-bikes-use-carbon-brakes/1020533'] },
  { topic: 'C/SiC tribology', fact: 'Carbon-ceramic discs can show unstable "saddle-curve" friction with some pad materials; stable friction films form at higher pressure.', src: ['Open Ceramics (2023)', 'https://doaj.org/article/2b8909b3369647029db2521c2ce7e23a'] },
  { topic: 'Alpine descent test', fact: 'Heat-up with near-constant drag braking, then a cool-down with pads held on the disc; brake fluid peaks minutes after the descent ends.', src: ['Chalmers University', 'https://research.chalmers.se/publication/512719/file/512719_Fulltext.pdf'] }
];
