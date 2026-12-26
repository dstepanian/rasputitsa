# Rasputitsa (Распутица)

A 3D off-road driving game for the browser. September 1978: it has rained for eleven days, the roads of the Kedrovka valley have dissolved, and the motor pool still has orders to deliver. You drive a UAZ-469, a Niva or a GAZ-66 through mud, over a ford and across a timber bridge.

The valley, vehicles, sounds and texts are made in code. There are no model or sound files; the only pictures are the home-screen icons and three small photographs of the vehicles for phones, and `tools/art.mjs` takes those from the game itself.

**Play it: https://dstepanian.github.io/rasputitsa/** (on a computer with a graphics card, or on a phone or tablet)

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

## On a phone

Phones and tablets get their own layout and a lighter picture of the same valley. Hold the phone sideways.

- Left thumb: slide on the bar to steer. Above it are **Car** (drive mode, locks, tyres, horn, back 20 m, to the road) and **Winch**.
- Right thumb: **Go**, **Brake** (then reverse) and **Hand**. The thumb can roll from one pedal to the other.
- Winch: tap once to mark a tree, tap again to hook it, then hold **Pull in**. **Other tree** picks another one.
- Drag on the picture to look around, two fingers to come closer. Tap the small map for the big one.
- Picture quality sets itself. Settings has 30 or 60 pictures a second and full screen.
- On an iPhone, Share and then Add to Home Screen opens the game without the browser bars.

To try your own copy on a phone, connect both to the same Wi-Fi and run:

```powershell
npm run phone
```

It prints the address to open on the phone. Everyone on that network can open it until you press Ctrl+C.

To see the phone version on a computer, add `?phone=1` to the address.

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
- `src/ui` display, map, menus, touch buttons; `pad.js` and `phone.css` are the phone layout
- `src/game/pace.js`, `src/fx/post-phone.js`, `src/cars/lite.js` make the picture light enough for phones
- `tools` driving tests: `node tools/drive.mjs`, `tools/phone.mjs` (plays the game with touch in an invisible Chrome), and helpers used in the browser during development

Every push to `main` puts the new version online by itself.

Progress is saved in the browser. "Start again" in the title menu erases it.
