# Inside AEGIS

The game uses native ES modules and Three.js. The version suffix in a file name usually records the release that introduced the system. Modules with different suffixes run together.

| Start here | Responsibility |
|---|---|
| [main.js](../main.js) · [pilot-actions.js](../pilot-actions.js) | Game loop, mode transitions and input |
| [suits.js](../suits.js) · [hero.js](../hero.js) · [motion.js](../motion.js) | Suit profiles, character assembly and animation |
| [city.js](../city.js) · [buildings.js](../buildings.js) · [fracture.js](../fracture.js) | City generation and building damage |
| [invasion33.js](../invasion33.js) · [defense35.js](../defense35.js) | Invasion progression, reinforcements and relay defenses |
| [carrier33.js](../carrier33.js) · [altitude36.js](../altitude36.js) | Meridian, altitude and collision rules |
| [touch33.js](../touch33.js) · [gamepad32.js](../gamepad32.js) | Touch and controller input |
| [build.mjs](../build.mjs) · [embed19.mjs](../embed19.mjs) | Bundle JavaScript, embed [models](../blender/README.md), fonts, textures and notices |

## Local verification

From the repository root, install with `npm ci --ignore-scripts`. No deploy account or API key is needed.

| Command | What it exercises |
|---|---|
| `npm run build` | Production game and Motion Lab |
| `npm run check` | Model hashes, bundled credits, dependency sources and basic tracked-file checks |
| `npm test` | 35 simulation and asset checks, including destruction, targeting, suit animation and altitude |
| `npm run test:browser` | Build both modes, load the release offline, test controls, verify relay locations, altitude and Credits |

Browser tests use Playwright Core. Set `STEEL_BROWSER` to an absolute Chrome or Chromium executable path if Chrome or Edge is outside the default Windows locations. The shared page helper disables pointer lock in tests. Use the regular release to test pointer capture manually.

The supported suite is listed in [scripts/test.mjs](../scripts/test.mjs). Other scripts in `test/` include historical, version-specific benchmarks and capture tools. Some expect earlier builds or extra local fixtures. Outputs go to `artifacts/` for the supported browser suite.

## Hosting

For a static host, copy just `dist/AEGIS.html` to `index.html`. The game runs without the optional trailer. Keep `test/diagnostics.html` local. It exposes testing controls.

The optional [Cloudflare adapter](../cloudflare/) can serve a trailer using byte ranges. To use it, place your own fast-start MP4 files named `aegis-ignition.mp4` and `aegis-ignition-av1.mp4` plus `poster-ignition.jpg` under `cloudflare/web-media/`. Update the player metadata and canonical URLs for your host. Run `node cloudflare/prepare.mjs` after building. It generates `cloudflare/public/` and `media.json`. Copy the example configuration locally to supply your own Worker settings. This repository does not deploy automatically.
