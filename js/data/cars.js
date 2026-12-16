/* Vehicle library. Approximate public figures (mass with driver, peak power, top speed, disc sizes).
   CdA / ClA are drag and downforce areas in m² (force = ½ρv²·area); muT is the tyre's peak grip coefficient.
   regen = electric braking power in kW that takes part of each stop off the friction brakes.
   body = which 3D body is used ('gt' road supercar, 'gtr' GT race car, 'proto', 'f1', 'suv', 'hatch', 'van', 'saloon', 'stock').
   Every figure is an approximation for teaching. There is no affiliation with any manufacturer. */
export const CAR_GROUPS = ['Road supercars', 'Hyper & electric', 'Performance everyday', 'GT race cars', 'Prototypes & open-wheel', 'Formula 1', 'Heavy duty & reference'];

export const CARS = [
  // ---- road supercars
  { id: 'sf90', group: 'Road supercars', name: 'Ferrari SF90 Stradale', cls: 'road', body: 'gt', mass: 1720, power: 735, top: 340, CdA: 0.66, ClA: 0.9, muT: 1.15, D: 398, t: 38, vent: 1.6, mat: 'ccm', bias: 0.66, regen: 120, awd: true, paint: '#b5121b', wr: 0.35,
    note: 'Plug-in hybrid. The front electric motors recover some energy, so the friction brakes do a little less work.' },
  { id: '911ts', group: 'Road supercars', name: 'Porsche 911 Turbo S (992)', cls: 'road', body: 'gt', mass: 1720, power: 478, top: 330, CdA: 0.68, ClA: 0.35, muT: 1.15, D: 420, t: 40, vent: 1.6, mat: 'ccm', bias: 0.66, awd: true, paint: '#3d4a57', wr: 0.35,
    note: 'Ceramic composite brakes are standard: 420 mm front discs with 10-piston calipers.' },
  { id: 'gt3rs', group: 'Road supercars', name: 'Porsche 911 GT3 RS (992)', cls: 'road', body: 'gt', mass: 1520, power: 386, top: 296, CdA: 0.75, ClA: 2.25, muT: 1.25, D: 410, t: 36, vent: 1.6, mat: 'ccm', bias: 0.64, paint: '#9aa3ab', wing: true, wr: 0.35,
    note: 'Track road car with very large downforce. Optional 410 mm ceramic discs; it topped a warm-brake 100–0 km/h ranking at 28.2 m.' },
  { id: 'revuelto', group: 'Road supercars', name: 'Lamborghini Revuelto', cls: 'road', body: 'gt', mass: 1880, power: 747, top: 350, CdA: 0.7, ClA: 1.0, muT: 1.15, D: 410, t: 38, vent: 1.6, mat: 'ccm', bias: 0.65, regen: 110, awd: true, paint: '#d68a12', wr: 0.36,
    note: 'V12 hybrid with carbon ceramic brakes as standard. Heavy, so each stop puts a lot of energy into the discs.' },
  { id: '750s', group: 'Road supercars', name: 'McLaren 750S', cls: 'road', body: 'gt', mass: 1480, power: 552, top: 332, CdA: 0.62, ClA: 0.6, muT: 1.15, D: 390, t: 34, vent: 1.6, mat: 'ccm', bias: 0.64, paint: '#e2611b', wr: 0.35,
    note: 'Light carbon-tub supercar with carbon ceramic brakes as standard.' },
  { id: 'amggtbs', group: 'Road supercars', name: 'Mercedes-AMG GT Black Series', cls: 'road', body: 'gt', mass: 1600, power: 537, top: 325, CdA: 0.72, ClA: 1.4, muT: 1.2, D: 402, t: 39, vent: 1.6, mat: 'ccm', bias: 0.63, paint: '#d9d4c7', wing: true, wr: 0.35,
    note: 'Front-engined track car with ceramic composite brakes and an adjustable rear wing.' },
  { id: 'z06', group: 'Road supercars', name: 'Chevrolet Corvette Z06 (C8, Z07)', cls: 'road', body: 'gt', mass: 1660, power: 500, top: 306, CdA: 0.7, ClA: 1.1, muT: 1.2, D: 398, t: 39, vent: 1.6, mat: 'ccm', bias: 0.64, paint: '#c4b81e', wing: true, wr: 0.35,
    note: 'Mid-engined V8. The Z07 pack adds carbon ceramic discs and more downforce.' },
  // ---- hyper & electric
  { id: 'chiron', group: 'Hyper & electric', name: 'Bugatti Chiron', cls: 'road', body: 'gt', mass: 2070, power: 1103, top: 420, CdA: 0.74, ClA: 0.6, muT: 1.15, D: 420, t: 40, vent: 1.7, mat: 'ccm', bias: 0.62, awd: true, paint: '#1c3b6e', wr: 0.37,
    note: 'Two tonnes from 400 km/h holds about 12.8 MJ of energy, enough to boil about 38 litres of water. The airbrake wing adds drag in hard stops.' },
  { id: 'taycan', group: 'Hyper & electric', name: 'Porsche Taycan Turbo S', cls: 'road', body: 'gt', mass: 2370, power: 560, top: 260, CdA: 0.6, ClA: 0.3, muT: 1.1, D: 420, t: 40, vent: 1.5, mat: 'ccm', bias: 0.65, regen: 290, awd: true, paint: '#5b6f7c', wr: 0.36,
    note: 'Electric. The motors handle most everyday braking (up to about 290 kW), so the discs mainly work in hard stops.' },
  { id: 'nevera', group: 'Hyper & electric', name: 'Rimac Nevera', cls: 'road', body: 'gt', mass: 2300, power: 1408, top: 412, CdA: 0.62, ClA: 0.5, muT: 1.2, D: 390, t: 36, vent: 1.6, mat: 'ccm', bias: 0.62, regen: 300, awd: true, paint: '#21445a', wr: 0.36,
    note: 'Electric hypercar. Strong regeneration, plus carbon ceramic discs for repeated stops from very high speed.' },
  // ---- performance everyday
  { id: 'rs6', group: 'Performance everyday', name: 'Audi RS 6 Avant performance', cls: 'road', body: 'saloon', mass: 2150, power: 463, top: 305, CdA: 0.78, ClA: 0.1, muT: 1.05, D: 440, t: 40, vent: 1.5, mat: 'ccm', bias: 0.68, awd: true, paint: '#5a5f63', wr: 0.37,
    note: 'Family estate with optional 440 mm ceramic front discs, among the largest fitted to any road car.' },
  { id: 'urus', group: 'Performance everyday', name: 'Lamborghini Urus Performante', cls: 'suv', body: 'suv', mass: 2250, power: 490, top: 306, CdA: 0.95, ClA: 0.1, muT: 1.05, D: 440, t: 40, vent: 1.5, mat: 'ccm', bias: 0.68, awd: true, paint: '#3e6b2e', wr: 0.39,
    note: 'Super-SUV. The mass and height make mountain descents and repeated stops hard on brakes.' },
  { id: 'hatch', group: 'Performance everyday', name: 'Family hatchback', cls: 'hatch', body: 'hatch', mass: 1250, power: 85, top: 185, CdA: 0.65, ClA: 0, muT: 0.95, D: 280, t: 24, vent: 1.3, mat: 'iron', bias: 0.72, paint: '#3a6ea5', wr: 0.31,
    note: 'Everyday reference: small iron discs, no downforce, road tyres.' },
  // ---- GT race cars
  { id: '296gt3', group: 'GT race cars', name: 'Ferrari 296 GT3', cls: 'gt3', body: 'gtr', mass: 1330, power: 441, top: 290, CdA: 0.8, ClA: 2.6, muT: 1.6, D: 390, t: 36, vent: 1.9, mat: 'iron', bias: 0.58, paint: '#b5121b', wr: 0.35,
    note: 'Customer GT3 racer. Like most GT3 cars it races on iron discs for cost and endurance.' },
  { id: 'huracangt3', group: 'GT race cars', name: 'Lamborghini Huracán GT3 EVO2', cls: 'gt3', body: 'gtr', mass: 1330, power: 430, top: 285, CdA: 0.8, ClA: 2.5, muT: 1.6, D: 380, t: 35, vent: 1.9, mat: 'iron', bias: 0.58, paint: '#5fa12a', wr: 0.35,
    note: 'V10 GT3 racer. Iron discs, slick tyres and large wings.' },
  { id: '911gt3r', group: 'GT race cars', name: 'Porsche 911 GT3 R (992)', cls: 'gt3', body: 'gtr', mass: 1340, power: 415, top: 285, CdA: 0.8, ClA: 2.6, muT: 1.6, D: 390, t: 35, vent: 1.9, mat: 'iron', bias: 0.57, paint: '#d8dde2', wr: 0.35,
    note: 'Rear-engined GT3 racer. Weight at the back means less brake bias to the front.' },
  { id: 'm4gt3', group: 'GT race cars', name: 'BMW M4 GT3', cls: 'gt3', body: 'gtr', mass: 1380, power: 440, top: 290, CdA: 0.85, ClA: 2.6, muT: 1.6, D: 380, t: 36, vent: 1.9, mat: 'iron', bias: 0.6, paint: '#1f4fa3', wr: 0.35,
    note: 'Front-engined GT3 racer with iron discs and an ABS tuned for endurance racing.' },
  { id: 'nascar', group: 'GT race cars', name: 'NASCAR Next Gen (road course)', cls: 'gt3', body: 'stock', mass: 1590, power: 500, top: 300, CdA: 0.95, ClA: 1.1, muT: 1.4, D: 381, t: 36, vent: 1.8, mat: 'iron', bias: 0.6, paint: '#f2c230', wr: 0.36,
    note: 'Heavy stock car on iron discs. On road courses the brakes are a real limit.' },
  // ---- prototypes & open wheel
  { id: 'hyper963', group: 'Prototypes & open-wheel', name: 'Le Mans Hypercar (LMDh)', cls: 'proto', body: 'proto', mass: 1060, power: 500, top: 340, CdA: 0.95, ClA: 3.0, muT: 1.75, D: 380, t: 32, vent: 1.8, mat: 'cc', bias: 0.6, regen: 50, paint: '#e8e8e8', wr: 0.36,
    note: 'Hybrid prototype on carbon-carbon brakes. At Le Mans the challenge is keeping them warm enough at night.' },
  { id: 'lmp2', group: 'Prototypes & open-wheel', name: 'LMP2 prototype', cls: 'proto', body: 'proto', mass: 950, power: 445, top: 335, CdA: 0.9, ClA: 3.1, muT: 1.75, D: 355, t: 32, vent: 3.0, mat: 'cc', bias: 0.58, paint: '#1d77b7', wr: 0.35,
    note: 'Customer prototype. Its carbon discs are drilled with dozens of cooling holes and work from about 250 to 850 °C.' },
  { id: 'indy', group: 'Prototypes & open-wheel', name: 'IndyCar (road course)', cls: 'f1', body: 'f1', mass: 800, power: 520, top: 320, CdA: 1.1, ClA: 3.4, muT: 1.75, D: 328, t: 32, vent: 3.0, mat: 'cc', bias: 0.57, paint: '#e43d2f', wr: 0.34,
    note: 'Spec chassis on carbon-carbon brakes. Heavier and less aerodynamic than an F1 car.' },
  // ---- Formula 1
  { id: 'f1-2026', group: 'Formula 1', name: 'F1 car · 2026 rules', cls: 'f1', body: 'f1', mass: 768, power: 750, top: 345, CdA: 1.0, ClA: 3.4, muT: 1.8, D: 328, t: 32, vent: 3.4, mat: 'cc', bias: 0.56, regen: 350, paint: '#1f4fb4', wr: 0.36,
    note: 'Lighter, less downforce, and a 350 kW electric motor that recovers much of the braking energy at the rear.' },
  { id: 'f1-2025', group: 'Formula 1', name: 'F1 car · 2022–25 ground effect', cls: 'f1', body: 'f1', mass: 800, power: 740, top: 345, CdA: 1.38, ClA: 4.2, muT: 1.72, D: 328, t: 32, vent: 3.4, mat: 'cc', bias: 0.565, regen: 120, paint: '#c8102e', wr: 0.36,
    note: 'Reference car for the published Brembo circuit data: 18-inch wheels, 328 mm discs with about 1,400 cooling holes.' },
  { id: 'f1-2014', group: 'Formula 1', name: 'F1 car · 2014 hybrid era', cls: 'f1', body: 'f1', mass: 760, power: 630, top: 340, CdA: 1.2, ClA: 3.8, muT: 1.8, D: 278, t: 32, vent: 3.0, mat: 'cc', bias: 0.56, regen: 120, paint: '#9aa6b2', wr: 0.33,
    note: 'First turbo-hybrid season, with small 278 mm carbon-carbon discs.' },
  { id: 'f1-2004', group: 'Formula 1', name: 'F1 car · 2004 V10 era', cls: 'f1', body: 'f1', mass: 650, power: 690, top: 360, CdA: 1.2, ClA: 4.2, muT: 1.85, D: 278, t: 28, vent: 2.8, mat: 'cc', bias: 0.57, paint: '#d12b2b', wr: 0.33,
    note: 'Very light, very high downforce: among the hardest-braking cars ever raced.' },
  // ---- heavy duty
  { id: 'pickup', group: 'Heavy duty & reference', name: 'Pickup truck, loaded (3.2 t)', cls: 'van', body: 'van', mass: 3200, power: 300, top: 180, CdA: 1.3, ClA: 0, muT: 0.9, D: 350, t: 32, vent: 1.4, mat: 'iron', bias: 0.66, paint: '#7b2a24', wr: 0.42,
    note: 'Heavy and tall: on a long descent the brakes, not the tyres, are the limit. Engine braking matters.' },
  { id: 'van', group: 'Heavy duty & reference', name: 'Delivery van (3.5 t)', cls: 'van', body: 'van', mass: 3500, power: 130, top: 160, CdA: 1.6, ClA: 0, muT: 0.85, D: 330, t: 30, vent: 1.3, mat: 'iron', bias: 0.68, paint: '#e6e6e6', wr: 0.37,
    note: 'Fully laden van. Mountain descents are the classic brake-fluid boiling case.' }
];
export const carById = id => CARS.find(c => c.id === id);
