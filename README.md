# Rasputitsa (Распутица)

A 3D off-road driving game for the browser. September 1978: it has rained for eleven days, the roads of the Kedrovka valley have dissolved, and the motor pool still has orders to deliver. You drive a UAZ-469, a Niva or a GAZ-66 through mud, over a ford and across a timber bridge.

The valley, vehicles, sounds and texts are made in code. There are no model, picture or sound files.

**Play it: https://dstepanian.github.io/rasputitsa/** (best on a computer with a graphics card)

## Run it

You need Node.js 20 or newer.

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5200. `npm run build` makes the finished site in `dist`, and `npm run preview` shows it.

## Controls

| Key | What it does |
| --- | --- |
| W S or arrows | Go, brake and reverse |
| A D or arrows | Steer |
| Space | Handbrake |
| G | Drive mode: 2H, 4H, 4L |
| X | Diff locks |
| [ ] | Tyre pressure down, up |
| F | Winch: first press marks a tree, second press hooks it. Press again to unhook |
| T | Choose another tree |
| E Q | Winch: pull in, let out |
| Z | Go back 20 metres |
| R | Recover to the nearest road |
| C | Camera: chase, bonnet, driver |
| Mouse | Look around, wheel to zoom |
| L, H | Headlamps, horn |
| M | Field map. Click it to lay a route |
| J | Orders |
| P | Hide the display |
| Esc | Pause and settings |

Gamepads work, and touch buttons appear when you touch the screen.

## Getting through mud

- Lower the tyres before soft ground: a wider tyre sinks less. Pump them up again on gravel.
- Use 4L and the locks early. Spinning wheels only dig.
- Stuck? Winch to a tree. If that fails, Z or R always gets you out.
- The GAZ-66 crosses the bog by itself. The Niva needs its winch there.
- Deep water stops an engine. The raised air intake in the workshop prevents that.

## Where things are

- `src/world` land, forest, water, sky and buildings
- `src/sim` driving physics, soil, winch
- `src/cars` the vehicles, cabins and driver's hands
- `src/fx` mud, spray, rain and lamps
- `src/game` input, cameras, sound, orders, saving
- `src/ui` display, map, menus, touch buttons
- `tools` driving tests: `node tools/drive.mjs`, and helpers used in the browser during development

Every push to `main` puts the new version online by itself.

Progress is saved in the browser. "Start again" in the title menu erases it.
