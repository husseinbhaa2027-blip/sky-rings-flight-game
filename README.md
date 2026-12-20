# sky-rings-flight-game

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/husseinbhaa2027-blip/sky-rings-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/husseinbhaa2027-blip/sky-rings-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Ember Isles Post Run: a pseudo-3D flight game with chase and cockpit views.
Fly the evening mail across six legs — harbour rings, the lighthouse turn,
a thunderstorm with lightning, a snowy mountain pass, a coastal city at
dusk, and a finale ascending into space: aliens have stolen the mail, and
Captain Zarg's mothership waits beyond the Golden Gate — threading golden rings against a delivery clock
while minding fuel, hull, crosswind and fellow mail planes sharing the sky
(close passes pay a near-miss bonus). Hold SHIFT to burn the nitro boost
(FOV kick, wind lines; rings refill it), double-tap A/D for a barrel roll,
double-tap W for a loop-the-loop, and keep the combo streak burning: gold
fire at ×4, blue flame at ×7, with dynamic music layers that intensify as
the combo climbs. Choose her paint in the menu (six liveries), chase the
local best-sorties table, and land inside par for the time bonus. Lit
instruments throughout: compass tape, airspeed and altitude tapes, round
gauges and an artificial horizon — or press C to sit in the cockpit, with a
riveted panel, moving yoke, throttle quadrant and warning lamps. Collect stars, grab magnet/shield/slow-mo/fuel orbs, dodge hot-air
balloons and plasma orbs, and fight back: SPACE fires tracers at saucers
and rival rogues (Baron von Blimp, Madame Vortex, Captain Zarg — all
original). Minimap, combo announcer, photo mode (F), landing scored out
of 10, crowd cheering and fireworks at the home field, a whale and
dolphins in the sea, seagulls over the harbour, planets overhead. Arrow
keys/WASD or mouse to steer, E/Q throttle, SPACE fire, C cockpit, F photo,
P pause, M mute.
Synthesized WebAudio engine, wind, thunder, boost whoosh, explosions and
music (sample-accurate scheduling, with a driving boss layer), zero external
assets, no network. `?quality=0|1|2` pins render quality for capture.

Source layout: `game/index.html` plus `game/src/world.js` (terrain),
`game/src/plane.js` (the aircraft), `game/src/hud.js` (instruments),
`game/src/cockpit.js` (inside view), `game/src/extras.js` (stars, orbs,
gate, fireworks, minimap, crowd, sea life) and `game/src/main.js`
(simulation, missions and combat). `main.ts` hands the entry in.

## Run it

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
