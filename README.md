# SenjaWorks — Bengkel Fisika

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zaidanainunn/senjaworks-physics-sandbox/rank.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zaidanainunn/senjaworks-physics-sandbox/reward.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox in a sunset workshop valley — build bridges, carts, rockets
and balloons from wood, steel, rope, wheels and cargo, then test them until they
fly or fall apart. Vanilla JS canvas, hand-written verlet physics (no engine, no
library, no network).

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Build mode (paused): pick a part from the toolbar (or keys 1–8), drag to draw a
beam or rope, click to place a wheel, rocket, balloon, cargo or weight. Parts snap
to a 20 px grid and joints merge when they touch. Press **Space** (or Main) to run
the simulation; **R** resets, **G** toggles low gravity, **W** toggles wind.

## Goals (100 points each, +2 per part placed)

1. **Kargo ke seberang** — get a cargo crate across the chasm onto the far platform.
2. **Capai langit** — lift a rocket or balloon above the sky line.
3. **Tahan beban** — hold the iron weight on a structure over the chasm for 2 seconds.

Links snap under strain (wood 0.34, steel 0.26, rope 0.55), so a bridge that holds
is one you built well — and one that breaks teaches you how to build it better.

## How it is built

- `game/src/config.js` — all the numbers: field, simulation, parts, goals, palette.
- `game/src/random.js` — a seeded random source (mulberry32) for deterministic scenes.
- `game/src/physics.js` — verlet points and distance links, ground/point/beam
  collision, link breaking, static friction for structures at rest.
- `game/src/parts.js` — the parts: beams, ropes, wheels, rockets, balloons, cargo,
  the iron weight; joint merging and lift-out-of-ground on spawn.
- `game/src/world.js` — build/sim modes, the three goals, scoring, particles, wind,
  rocket thrust and balloon lift.
- `game/src/tools.js` — the toolbar, mouse drag, ghost preview, snap-to-grid, erase.
- `game/src/render.js` — all the drawing: sunset sky, hills, shed, terrain, parts, HUD.
- `game/src/audio.js` — WebAudio synth (clicks, thuds, snaps, fanfare, rocket hiss).
- `game/src/input.js` — pointer and keyboard input.
- `game/src/shots.js` — the deterministic `?shot=cover|build|fly|goal` scenes.
- `game/src/main.js` — boot and the fixed-step loop.

Screenshots are real renders of the game in headless Chromium
(`?shot=…&seed=7`), taken with the rig in the notes folder of the build session.

## License

MIT — see [LICENSE](LICENSE).
