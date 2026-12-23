# Harbor Drift GP

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/lili09-li/harbor-drift-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/lili09-li/harbor-drift-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A container-port kart racer for the make.fun bounty
[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
Built fresh for that round; original idea, art, sounds and names.

![Drifting the gantry-crane hairpin, orange sparks flying](screenshots/1-drift.jpg)

## The race

Dusk at the container port. Eight karts, three laps, one circuit:
gantry-crane hairpin, container S-bends, a waterside sweep and the main
straight under the start gantry. You start 6th.

- **Drift is the core skill.** Hold `SHIFT` through a corner and the
  sparks charge white → cyan → orange (0.6 s / 1.2 s / 2.0 s). Release
  for a mini-turbo worth +12% / +18% / +24% top speed. Run off the
  tarmac and the charge is gone.
- **Items tilt by position.** Leaders draw shields and peels; the back
  of the field draws turbos, homing shells and stars. `SPACE` or click
  to spend one. A shield blocks exactly one hit; a peel spins you for
  0.65 s and cuts speed to 55%.
- **The shortcut is a gamble.** A narrow dockside alley cuts the final
  corner for about 0.67 s, with no boost pad and walls that punish a
  wide entry.
- **Fair AI.** All eight karts run identical physics. Rubber-banding is
  capped at ±3% top speed / ±6% acceleration with a 120-unit dead zone,
  smoothed over 1.5 s and halved on the final stretch — no teleports,
  no hidden grip. Rivals drift, use items, and make line errors.
- **Time trial + ghost.** Race your own best lap, kept in
  `localStorage`, with the ghost kart on track beside you.

## How to play

- **Keyboard:** `WASD` / arrows drive, `SHIFT` drift, `SPACE` item,
  `P` pause, `R` restart, `M` mute, `T` time trial from the title.
- **Mouse:** click a title button to start; click during a race to use
  your item.
- **Touch:** on-screen buttons (76 px, multi-touch) appear on coarse
  pointers.
- Countdown lights, lap/position/timer HUD, live minimap, drift-charge
  bar with tier ticks, results podium with total and best-lap times.
- All sound is synthesised with WebAudio — engine, tyre squeal, item
  chimes, countdown beeps and a foghorn finish. No audio files.

## Run it

Static files, no network, no build step:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

Or hand it in the make.fun way (Node 22):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell and touch controls
- `game/src/track.js` — Catmull-Rom circuit, shortcut, checkpoints, port dressing
- `game/src/karts.js` — fixed-step physics, three-tier drift, AI, items
- `game/src/render.js` — the whole port drawn in canvas paths and gradients
- `game/src/main.js` — race state, input, ghost recording, screenshot scenes
- `game/src/audio.js` — WebAudio-synthesised sound, no audio files
- `main.ts` + `vendor/makefun-game.ts` — make.fun dossier hand-in
- `screenshots/` — real renders of the game (drift, shortcut, shield, finish)

## License

MIT — see `LICENSE`.
