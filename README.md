# sky-rings-flight-game

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/husseinbhaa2027-blip/sky-rings-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/husseinbhaa2027-blip/sky-rings-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Ember Isles Post Run: a pseudo-3D chase-view flight game. Fly the evening
mail across a chain of islands in three legs, threading golden harbour
rings before dusk while minding fuel, hull and a gusty crosswind, then land
her home on the strip. Lit instruments throughout: compass tape, airspeed
and altitude tapes, throttle/fuel/hull/climb gauges and an artificial
horizon. Arrow keys/WASD or mouse to steer, E/Q throttle, P pause, M mute.
Synthesized WebAudio engine and chimes, zero external assets, no network.

Source layout: `game/index.html` plus `game/src/world.js` (terrain),
`game/src/plane.js` (the aircraft), `game/src/hud.js` (instruments) and
`game/src/main.js` (simulation and missions). `main.ts` hands the entry in.

## Run it

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
