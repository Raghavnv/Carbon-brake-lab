# Carbon Brake Lab

A live digital twin of a car's front brake. It shows how **carbon ceramic (C/SiC)** brake discs heat up, cool down and wear in different driving situations, and compares them side by side with **cast iron** and **carbon-carbon (C/C)** discs.

Built as an Experiential Learning project for **Material Science for Engineers (ME232TB)**, RV College of Engineering.

## Features

- **11 cars:** road supercars, GT3 race cars, three eras of F1 car, and a family hatchback for reference.
- **6 scenarios:** race lap, single hard stop, fade test, mountain descent, city traffic and cold morning.
- **Adjustable inputs:** start speed, braking intensity, disc diameter and thickness, outside temperature, cooling airflow and front brake bias.
- **Live 3D view** (Three.js) with glowing discs and five camera angles. You can load your own `.glb` car model.
- **Disc close-ups** with a thermal-camera mode, live readouts and status alerts (in window, fading, cold, glowing, oxidising).
- **Telemetry charts:** speed and pedals, disc temperature, heat in vs heat out, and friction with deceleration.
- **Learning pages** on how brakes work, disc materials, and how each syllabus unit appears in the simulator.

## How to run

The whole app is a single file, `index.html`. The 3D engine loads as a module from the internet, so open it through a local web server rather than by double-clicking it:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

To publish it online, turn on **GitHub Pages** (Settings → Pages → deploy from the `main` branch).

## The model

| Part | Equation |
|---|---|
| Kinetic energy | `E = ½ m v²` |
| Tyre grip limit with downforce | `a_max = μ_tyre (g + ½ρ·ClA·v² / m)` |
| Braking power into one front disc | `P = F_brake · v · bias / 2` |
| Disc temperature (surface and core) | conduction + convection + radiation heat balance |
| Thermal stress | `σ = ½ · E · α · ΔT / (1 − ν)` |
| Thermal fatigue | S–N (Basquin) curve with Miner's rule |
| Oxidation mass loss | Arrhenius rate, `E_a = 110 kJ/mol` |

## Syllabus links (ME232TB)

| Unit | Where it appears |
|---|---|
| I | Thermal stress, thermal fatigue (S–N curve), brittle vs ductile behaviour |
| II | Carbon fibres toughening the brittle SiC matrix (composite strengthening) |
| III | Fe–C diagram: alert when iron passes the 727 °C eutectoid line |
| IV | Repeated heating and cooling of disc faces; pyrolysis during manufacture |
| V | Oxidation and diffusion; silicon infiltration to form SiC |

## Limits

This is a simplified teaching model. Rear brakes, pads, brake fluid and regenerative braking are not simulated. Car figures are approximate public values and material properties are typical values from published papers. The built-in car bodies are generic shapes; there is no affiliation with any car manufacturer.

## Credits

3D car models loaded into the simulator belong to their creators. Credit each model's author and licence here when you add one.
