# Testing

## What is covered

| Area | Where |
|---|---|
| Movement, jumping, double jump, dash, dodge | `tests/unit/player.test.js`, `tests/e2e/game.spec.js` |
| Collision: walls, steps, slopes, ceilings, moving platforms, falls | `tests/unit/player.test.js` |
| Camera: follow, limits, walls, bosses, aiming | `tests/unit/camera.test.js`, `tests/e2e/game.spec.js` |
| Combat damage, warnings before attacks, deflection | `tests/unit/combat.test.js` |
| Boss phases and each boss's own mechanic | `tests/unit/combat.test.js` |
| Puzzles, level progression, checkpoints | `tests/unit/progress.test.js` |
| Upgrades: prices, effects, older saves | `tests/unit/progress.test.js`, `tests/e2e/game.spec.js` |
| Health drops, second wind, kinder retries | `tests/unit/combat.test.js` |
| Saving, restoring, migration, damaged saves, settings | `tests/unit/progress.test.js`, `tests/e2e/game.spec.js` |
| Full screen and installed-app detection | `tests/unit/display.test.js` |
| **All six levels played start to finish by a bot** using ordinary inputs | `tests/unit/playthrough.test.js` |
| Touch controls, several fingers at once | `tests/e2e/touch.spec.js` |
| Seven phone and tablet shapes, held either way, always landscape | `tests/e2e/devices.spec.js` |
| Every screen on 15 Samsung and Apple shapes, with browser bars and notches taken off: nothing cut off or overlapping | `tests/e2e/devices.spec.js` |
| Installing from the menu, updating itself, playing every level offline | `tests/e2e/pwa.spec.js` |
| Graphics memory after repeated level loads | `tests/e2e/memory.spec.js` |

The bots cannot die, but they get no other help: they walk, jump, solve and fight through the real rules, so a level that cannot be finished fails the suite. Browser tests also fail on any uncaught error, console error or missing file.

## Results, 22 December 2026

| Suite | Result |
|---|---|
| Unit tests | 105 of 105 passed |
| Chromium 1243, desktop | 24 of 24 passed |
| Chromium 1243, phone and tablet emulation | 16 of 16 passed |
| WebKit 2.52 (Safari's engine, on Linux) | Checked before the three newest levels were added. The original three loaded and played: walking, jumping and saving worked, with no graphics errors. The turned and wide phone layouts also fit. A scripted check, not the full suite |
| Firefox | **Not confirmed.** On GitHub's test machine the game did not reach the title screen in time. The cause is not known yet; that machine has no graphics card |
| Physical phones, tablets and gamepads | **Not run** |
| Frame rate on real graphics hardware | **Not measured.** Tests used software rendering |

The two builds side by side, same machine, same settings: the Garden, Machine and Throne draw exactly what they drew before the new levels were added, at the same frame rate, and the new levels need fewer draw calls than the Garden.

Boss fairness, measured with bots that can die (12 fights each, Standard damage): before the rebalance they lost every attempt against Orrum and Vael; now every boss is beaten first time. On Heavy, Orrum takes about two retries and Vael about five.

At the starting point of the original levels, on High detail at 1280×720, the game issues about 160 to 265 draw calls and 160,000 to 620,000 triangles per frame, shadows included. A second full tour of the levels holds exactly the same graphics memory as the first, so levels are being released.

## Running them

```bash
npm test
npx playwright install
npm run build
npx playwright test                       # everything
npx playwright test --project=chromium    # one browser: chromium, firefox, webkit, android, iphone
```

On a machine without a graphics card, expect the browser suite to take 20 minutes or so.

## Worth checking by hand

1. Install on an iPhone and an Android phone, turn on airplane mode, and play a level.
2. Turn the phone mid-fight.
3. Lock the phone, unlock it, and carry on.
4. Play a level with a controller.
5. Watch the frame rate on the slowest phone you want to support.
