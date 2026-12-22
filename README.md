# Aetherfall: Echoes of the Lost World

A third-person 3D action-adventure that runs in the browser. Cross a falling world as Kael, wake its six energy cores, and face the guardians left to watch them.

**Play it: https://aetherfall-echoes.onrender.com**

![Title screen](docs/media/title.jpg)

| The Forgotten Garden | The Hollow Machine | The Shattered Throne |
|---|---|---|
| ![](docs/media/garden.jpg) | ![](docs/media/machine.jpg) | ![](docs/media/throne.jpg) |

- **Six levels**, each with its own puzzles, hazards, hidden relic and story echoes, and three marks to earn
- **Six bosses**, each beaten by a different idea: turn Orrum's beam back on it, answer Neris's bells, bait Karrion across a coolant vent, break Iskarn's ice hearts, make Tharn miss, return Vael's echoes and break his guard. Ordinary blows always do some damage, and each defeat makes the next try a little kinder
- **Upgrades**: fragments buy permanent ranks in nine skills, from the title, the pause menu or the end of a level. Enemies drop health
- **Five enemy types**, a three-hit blade, bolts, dash, dodge and double jump
- Keyboard and mouse, gamepad and touch; always landscape on phones and tablets; installable and playable offline
- Every model, texture, note of music and sound effect is original and made by code in this repository

## Requirements

- To play: a current browser with WebGL 2 (Chrome, Edge, Firefox or Safari)
- To develop: Node.js 20.19 or newer

## Install and run

```bash
npm install
npm run dev        # http://localhost:5173
```

## Production build

```bash
npm run build      # writes dist/, including the offline worker
npm run preview    # serves dist/ at http://localhost:4173
```

## Controls

| Action | Keyboard and mouse | Gamepad (Xbox names) | Touch |
|---|---|---|---|
| Move | WASD | Left stick | Left side: drag anywhere |
| Look | Mouse, or arrow keys | Right stick | Right side: swipe |
| Jump, and again in the air | Space | A | Up arrow |
| Dash; hold to sprint | Shift | RB | Double chevron |
| Dodge | Q or C | B | Roll |
| Blade | Left click or J | X | Blade |
| Bolt | Right click or K; hold right click to aim, left click to fire | RT; hold LT to aim | Crosshair |
| Interact | E | Y | Hand, shown when something is in reach |
| Pause | Escape or P | Menu | Pause button |

On touch, dragging from the blade or bolt button also turns the view. Look speed, inverted look, volumes, screen shake, brightness, subtitles, picture detail and damage taken are in Settings.

## Saving

Progress is stored in IndexedDB on the player's device. Nothing is sent anywhere.

- Every checkpoint saves automatically, and **Save progress** in the pause menu saves on demand. Both keep the last checkpoint reached, plus everything solved and collected.
- **New game** asks first, then moves the old journey to a backup that Settings can bring back.
- Saves carry a schema version. Older versions are migrated. A save that cannot be read is set aside under its own key, and the backup is used if there is one.
- If the browser blocks storage, the game says so and keeps going from memory.

## Installing and offline play

Open the game and wait for "Ready to play offline". From then on it works with no connection. To install it, choose **Install game** in the main menu. Where the browser allows it, that installs straight away; otherwise it shows the steps:

- **Chrome or Edge on a computer**: the install icon in the address bar
- **Android**: browser menu, then Install app
- **iPhone or iPad**: Share, then Add to Home Screen

**Updates install themselves**, on the website and in the installed app. The game looks for a new version when it opens, when it comes back to the screen, and every half hour. It downloads in the background and reuses unchanged files. On the title screen it switches over at once; during a level it waits until the player returns to the title. Saves are kept.

**Always landscape.** The installed app and full screen ask the device for landscape. Where a device has no such request (iPhones, or a plain browser tab), the game turns its own picture a quarter when the screen is held upright. It never asks the player to rotate anything.

On phones and tablets the game goes full screen when you start playing, wherever the browser allows it. Installed, it opens full screen on its own. There is also a Full screen switch in Settings.

## Tests

```bash
npm test                                                  # rules, physics, saves, full level playthroughs
npx playwright install                                    # once, to fetch browsers
npm run build && npx playwright test                      # the built game, in real browsers
```

See [docs/TESTING.md](docs/TESTING.md) for what is covered and the latest results.

## How it is put together

The simulation knows nothing about the screen. It takes an input intent, advances 1/60 s, and emits events. Rendering, sound and interface only read its state and react to those events, which is why bots can play whole levels in a unit test.

```
src/
  game/      Game (wiring), GameLoop (fixed step + interpolation), GameState (screen flow)
  player/    Player (rules), PlayerController (all input → one intent), PlayerAnimation (blending, trail)
  physics/   Analytic shapes and character collision; meshes are built from the same shapes
  combat/    CombatSystem (projectiles, waves, warnings), Enemy, Boss, and the six bosses
  world/     World (one level in play), LevelBuilder, levels/, Environment, WorldManager (load/unload)
  camera/    ThirdPersonCamera, Cinematics
  render/    Renderer (post-processing, adaptive resolution), Materials, Textures, Geo, LevelView, Actors, Effects
  audio/     AudioManager (synthesised effects, ambience), Music (the score, as data)
  ui/        MainMenu, HUD, TouchControls, Settings
  save/      SaveManager
tools/       Builds the .glb characters and the app icons
```

**Changing content.** Levels are short declarative files in `src/world/levels`. Characters are built by `npm run models`, icons by `npm run icons`. Add `?debug` to the address to get the running game as `window.aetherfall` in the console.

**Performance.** Draw calls are kept down by merging static geometry in 64 m chunks and instancing foliage and props. Particles run in the vertex shader from one pooled buffer, projectiles are pooled, levels load on demand, and resolution adapts to the measured frame time. Occlusion is baked into vertex colours at load. The four detail levels are in `src/render/Renderer.js`.

## Deploying to Render

`render.yaml` describes the site, so there is nothing to fill in by hand:

1. In Render, choose **New**, then **Blueprint**, and pick this repository.
2. Press **Apply**. Render builds from `main` and gives you an HTTPS address.
3. Every later push to `main` deploys automatically.

To set it up by hand instead: **New**, **Static Site**, build command `npm ci && npm run build`, publish directory `dist`. No rewrite rules are needed: the game is a single page with relative paths, so it also works from a sub-folder.

## Assets and licences

[docs/ASSETS.md](docs/ASSETS.md) lists every asset and where it came from. In short: all game content is original, the lettering is Forum and Jura (SIL Open Font Licence), and rendering uses three.js (MIT). No licence has been chosen for this repository's own code and art yet, so by default all rights are reserved.

## Known limitations

- If the browser has graphics (hardware) acceleration turned off, everything is drawn on the processor and the game runs slowly. The title screen says so when that happens.
- **Frame rates have not been measured on a working graphics card.** The game was built and tested with software rendering. The 60, 45 and 30 fps targets are what adaptive resolution aims for, not results.
- **Not yet tried on physical phones, or in Firefox or Safari.** Touch and seven phone and tablet shapes were tested in Chromium's emulation. The other browsers are set up in the test suite.
- Gamepads need the browser's standard mapping. The code has not been tried with a physical controller.
- Textures are computed at load rather than downloaded, so there are no compressed texture files.
- Light is baked as per-vertex occlusion, not lightmaps, and light shafts are a screen-space effect.
- Dialogue is subtitles only; there is no voice acting.
- iPhone Safari does not allow web pages to capture the full screen; adding the game to the Home Screen does.
