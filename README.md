# Voidlight Surveyor

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/InfoScout-X/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/InfoScout-X/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original space exploration game for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

Chart 8 uncharted worlds in the Vela Expanse in the survey skiff SS Vela, mind your fuel, and dock home at Kestrel Waystation before the 8-minute clock runs out. Scan planets, mine asteroids, read anomalies, buy upgrades — and stay clear of the star.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files. Keyboard (WASD/arrows + E) and mouse (click the sky to set a course) both work; touch drag steers on mobile.

## Layout

- `game/index.html` — page, HUD and screens
- `game/src/config.js` — tuning, palette, the eight worlds
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — the rules (physics, fuel, survey, mining, win/lose)
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/audio.js` — synthesised sound effects (WebAudio, no files)
- `game/src/render.js` — canvas drawing: sky, worlds, ship, minimap
- `game/src/shots.js` — screenshot scenes (`?shot=start|play|end`)
- `game/src/main.js` — the loop, screens and HUD wiring
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — 3 real renders of the game's own code (start, play, end)
- `test/world.test.mjs` — rules tests (`node --test test/world.test.mjs`)

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
