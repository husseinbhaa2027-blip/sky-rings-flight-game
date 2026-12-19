# sky-rings-flight-game

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/husseinbhaa2027-blip/sky-rings-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/husseinbhaa2027-blip/sky-rings-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Ember Isles Post Run: a pseudo-3D flight game with chase and cockpit views.
Fly the evening mail across a chain of islands in three legs, threading
golden harbour rings before dusk while minding fuel, hull and a gusty
crosswind, then land her home on the strip. Patchwork fields with crop
rows and hedgerows, a winding river and road, villages with a church
tower, barns, hay bales, fishing boats, a lighthouse and the sea glittering
at the island edges; stars and a crescent moon come out as dusk deepens,
and the third leg flies through slanting drizzle. Lit instruments
throughout: compass tape, airspeed and altitude tapes, round gauges and an
artificial horizon — or press C to sit in the cockpit, with a riveted
panel, moving yoke, throttle quadrant and warning lamps. Arrow keys/WASD
or mouse to steer, E/Q throttle, C cockpit, P pause, M mute. Synthesized
WebAudio engine, wind rush and chimes, zero external assets, no network.

Source layout: `game/index.html` plus `game/src/world.js` (terrain),
`game/src/plane.js` (the aircraft), `game/src/hud.js` (instruments),
`game/src/cockpit.js` (inside view) and `game/src/main.js` (simulation
and missions). `main.ts` hands the entry in.

## Run it

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
