# Assets and attribution

## Original, made for this game

| Asset | Where it comes from |
|---|---|
| Kael, skitter, sentry, bulwark, revenant, lobber, Orrum, Neris, Karrion, Iskarn, Tharn, Vael (`public/models/*.glb`) | Authored in code: `tools/build-models.mjs`, `tools/rig.mjs` |
| Kael's animations | Keyed in code: `tools/kael-anim.mjs` |
| Enemy and boss movement | `src/render/Actors.js` |
| Trees, plants, ruins, machinery, islands | `src/render/Geo.js` |
| Stone, ground, metal, bark and marble textures | `src/render/Textures.js` |
| Skies, clouds, planets, water, energy effects | `src/world/Environment.js`, `src/render/Materials.js`, `src/render/Effects.js` |
| Environment lighting | Rendered from the game's own sky at load, in half-float HDR |
| Music, ambience and sound effects | Composed and synthesised in `src/audio` |
| App icons | `tools/build-icons.mjs` |
| Story, dialogue, names | `src/world/levels` |

No sampled audio, scanned textures, stock models or AI-generated images are used.

## Third party

| Work | Author | Licence | Shipped with the game |
|---|---|---|---|
| [three.js](https://threejs.org) | three.js authors | MIT | Yes: `public/licenses/three-MIT.txt` |
| [Forum](https://fonts.google.com/specimen/Forum) | Denis Masharov | SIL OFL 1.1 | Yes: `public/licenses/Forum-OFL.txt` |
| [Jura](https://fonts.google.com/specimen/Jura) | Daniel Johnson | SIL OFL 1.1 | Yes: `public/licenses/Jura-OFL.txt` |
| Vite, Vitest, Playwright, fake-indexeddb | Their authors | MIT / Apache 2.0 | No, development only |
