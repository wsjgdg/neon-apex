# Neon Apex

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/wsjgdg/neon-apex/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/wsjgdg/neon-apex/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An entry in [make.fun](https://make.fun)'s [“Make the best racing game” bounty](https://make.fun/bounty/best-racing-game-20261202-2000):
a pseudo-3D arcade racer for the browser. No engine, no images, no dependencies — the road, the
coast, the palms and the cars are drawn with the Canvas 2D API, and the whole game is eight small
ES modules that a browser loads straight from disk.

Three laps of a dusk coastal circuit against 120 cars. Passing close to traffic charges the nitro
tank and builds a chain; a hit drops the chain and costs you speed. The corner before the ridge is
the one that decides a lap.

## Play

```bash
node serve.ts          # http://localhost:8080
```

Or open `game/index.html` directly — nothing is fetched over the network.

- `↑` / `W` throttle, `↓` / `S` brake
- `←` `→` or `A` `D` steer
- `Shift` nitro (hold)

## Layout

```
game/index.html          the page: one canvas, one live status line
game/src/config.js       every tunable number and the palette
game/src/random.js       mulberry32, so a seed is a world
game/src/track.js        curvature, dunes and roadside props
game/src/game.js         physics, traffic, chains, laps
game/src/input.js        keyboard to axes
game/src/render.js       projection, sky, road, cars, HUD, screens
game/src/shots.js        the deterministic autopilot behind the screenshots
game/src/main.js         fixed-step loop and the screenshot mode
screenshots/             four 1280x720 stills; the first by name is the cover
shots.json               how each still was taken (`?shot=…&seed=…`)
main.ts                  copies game/ and screenshots/ out and writes dossier.json
```

## Notes on the road

Segments are 200 units long and projected with `cameraDepth / z`; the road's lateral offset is the
running sum of the curvature, which is what puts a bend on screen. Traffic is interpolated inside a
segment rather than snapped to its start, so a distant car sits on the tarmac instead of floating
above it. The camera follows the car, so the car itself is drawn centred: adding the car's lateral
offset again would push it off the shoulder in a corner.

Screenshots are staged, not posed by hand: `?shot=apex|play|title|finish` runs a fixed-step
autopilot until the scene matches what that shot is for, and the same seed always yields the same
frame.

MIT licensed.
