# Carbon Brake Lab

A live **digital twin of a race-car brake**. It solves heat flow through a carbon ceramic (C/SiC), carbon-carbon (C/C) or cast-iron disc while a car laps real circuits, runs standard brake tests, or replays **your own logged telemetry**. Then it shows how hot the disc, pad and fluid get, when the brakes fade, and what change would help.

Built as an Experiential Learning project for **Material Science for Engineers (ME232TB)**, RV College of Engineering.

## What's inside

- **Simulator console.** A 3D car on the circuit with HDR lighting, shadows and bloom. A live brake-studio close-up where the disc glows at its real computed temperature. An infrared camera mode, six camera angles, and a HUD with speed, pedals, a g-meter and phase. A disc face map and through-thickness section, readouts, a heat-out breakdown, an event log, stacked telemetry with crosshair, a lap map, and a corner table comparing the twin with published figures.
- **27 vehicles.** Road supercars, hyper and electric cars (with regeneration), everyday performance cars, GT3 cars, NASCAR, a Le Mans Hypercar, LMP2, IndyCar, four eras of F1, a loaded pickup and a delivery van.
- **9 circuits** built from published braking data: Monza, Montréal, Bahrain, Singapore (night), Spa, Abu Dhabi (night), Mexico City (2,240 m altitude), Le Mans (night, Hypercar) and the Nürburgring Nordschleife.
- **8 test procedures:** single hard stop, the 10-stop warm test used in magazine rankings, fade test, stop from top speed, an SAE J2522-style dyno fade sequence, an alpine descent with heat soak, city traffic and a cold morning.
- **Data Lab.** Upload a CSV or TSV log (MoTeC, AiM, VBOX, RaceCapture or any spreadsheet export). It detects the header and units rows and maps channels (time, speed, brake pressure, throttle, long g, measured disc temperature, grade). The twin replays the session. If you logged disc temperatures, it **tunes itself** to them (cooling and heat-split factors fitted by RMS error). It then tests what-ifs (duct size, disc size and thickness, bias, other materials) and ranks recommendations. It also builds a braking-event table, exports a CSV, and can replay the session live in the 3D simulator. Your data never leaves the browser.
- **Reference pages:** twin vs published corner by corner, reference facts with sources, an energy calculator, concept cards that open live demos, material microstructures, μ(T) curves and property tables, the manufacturing process, and syllabus mapping.

## Real data vs estimates vs synthetic

| Tag | Meaning |
|---|---|
| `pub` | Published figure (mostly brake-supplier circuit briefings as reported by the press, plus Le Mans, endurance and road-test reports). Sources are linked in the app. |
| `est` | Estimate made for this model (for example corner speeds without a published source, most car parameters). |
| `syn` | **Synthetic.** The Data Lab sample sessions are generated in the browser by the twin itself, with a hidden calibration and sensor noise. They are **not real telemetry** and are labelled as synthetic in the file header, the UI and the exports. |

The twin is a teaching model, not a team's validated tool. On the reference cars it lands within a few percent of published lap times and entry speeds on most circuits. Its average disc temperatures are close to the published Le Mans figure (≈400 °C). Its peaks are lower than the published >1,000 °C, because one front disc is averaged over the pad band.

## How to run

Static site with no build step. Modules load from a CDN, so serve it over HTTP:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. For GitHub Pages, deploy from the `main` branch.

Model checks run in Node without a browser:

```bash
node tools/check.mjs monza f1-2025 3
```

## The model (js/physics.js)

- **Disc:** 2-D explicit finite differences (8 radial × 6 through-thickness nodes) in one friction plate. Heat enters under the pad band weighted by radius. It leaves by face convection, vane-channel convection, rim convection, radiation and conduction into the bell. cp(T) rises with temperature. Drilled F1 discs carry less solid material.
- **Pad, caliper, fluid:** lumped nodes. Heat splits disc/pad by thermal effusivity, with back-conduction while in contact. The fluid lags the caliper (τ = 25 s) and is compared with DOT 4 or racing-fluid boiling points.
- **Car:** aero drag and downforce, air density from altitude and temperature, a wet-grip factor, regeneration and AWD traction. Brake torque capacity falls with fade.
- **Laps:** quasi-steady-state speed profile (corner radii fixed from the reference car, forward power/traction pass, backward grip pass), followed by a driver model with a pedal rate limit. If the brakes fade the car overshoots corners, and this is logged.
- **Damage:** thermal stress `σ = ½EαΔT/(1−ν)`, Basquin S–N with Miner's rule, Arrhenius oxidation (`E_a = 110 kJ/mol`), and pad wear that grows above the working window.

## Project layout

```
index.html            app shell (all views)
css/app.css           engineering-console theme
js/main.js            routing, simulator console, HUD, readouts
js/physics.js         thermal + vehicle model (no DOM; also runs in Node)
js/data/cars.js       vehicle library
js/data/tracks.js     circuits, published data, tests, references
js/scene/stage3d.js   3D track scene + brake studio, IR mode, cameras
js/scene/cars3d.js    GLB and procedural cars with live brakes
js/scene/brake.js     procedural brake assembly + temperature shader
js/scene/layout.js    schematic circuit centre line from corner data
js/ui/charts.js       telemetry and XY charts
js/ui/viz.js          disc face/section maps, g-meter, microstructures
js/datalab.js         upload, mapping, replay, calibration, recommendations
js/pages.js           data, learn and materials pages
tools/check.mjs       command-line model check against published figures
```

Circuit layouts in 3D are **schematic**. They are generated from each circuit's length, corner order and corner radii, not surveyed maps.

## Credits

- 3D engine: [three.js](https://threejs.org) (MIT). Animation: [GSAP](https://gsap.com).
- GT car body: "Ferrari 458 Italia" model by vicent091036 (CC-BY), as distributed with the three.js examples. It is used as a representative GT body for all GT cars, repainted per car.
- HDRI skies and asphalt textures: [Poly Haven](https://polyhaven.com) (CC0).
- Fonts: Inter, Barlow Condensed, JetBrains Mono (Google Fonts, OFL).
- Car figures are approximate public values. There is no affiliation with any manufacturer or brake supplier.
