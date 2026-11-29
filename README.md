[![competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xingxing717/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xingxing717/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Toppleworks — a physics sandbox

An original 2D physics sandbox game for the desktop browser, built on a small rigid-body
engine written from scratch for this entry (boxes and circles, impulse contacts with
friction and restitution, sleeping stacks). No libraries, no network requests: open
`game/index.html` from any static server and play.

## Play it

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

- **Sandbox** — free building. Pick a tool and click the field to drop crates, balls,
  planks and ramps. Drag any piece to move it, flick to throw it. Flip gravity with the
  arrow buttons (or zero-g), tune its strength with the slider, pause and single-step
  the world, and clear the field to start over.
- **Tower Trial** — the challenge mode. Three levels of stacking against the clock:
  build a tower that reaches the gold target line and hold a piece above it for three
  seconds, using only the crates and planks each level hands out. Score comes from the
  level bonus, the time left on the clock and the pieces you never needed.

Keys: `1`–`6` tools, `R` rotate the ramp, `G` cycle gravity, `Space` pause, `.` step,
`C` clear, `Esc` back to the title.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the game itself: `index.html` plus ES modules under `src/`, one job each —
  `physics.js` (the engine), `world.js` (state and spawn tools), `challenge.js` (the
  Tower Trial), `render.js` (canvas drawing and the toolbar), `input.js` (pointer and
  keyboard), `shots.js` (the staged screenshot scenes and the autopilot), `main.js`
  (boot and the state machine), `config.js` and `random.js`.
- `screenshots/` — three renders of the game itself, staged with `?shot=start|play|end`
  and a fixed seed: the title over the showcase scene, a tower mid-collapse in the
  Trial, and the autopilot's finished tower under the level-complete screen.
- `serve.ts` — a tiny static server for local play.

A scripted playthrough: open `game/index.html?demo=challenge` and the autopilot plays
Tower Trial level 1 through the real rules, piece by piece, to the victory screen.

## License

MIT — see `LICENSE`.
