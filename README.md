<p align="center">
  <a href="https://aegis.mnimiy.com"><img src="docs/media/banner.svg" width="100%" alt="AEGIS. Fly, fight and destroy."></a>
</p>

<h3 align="center">A destructible 3D city, 27 suits and a pair of rocket boots.</h3>

<p align="center">
  <a href="src/main.js"><img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-182439?style=flat-square&amp;logo=javascript&amp;logoColor=F7DF1E"></a>
  <a href="src/view.js"><img alt="Three.js r186" src="https://img.shields.io/badge/Three.js-r186-314764?style=flat-square&amp;logo=threedotjs&amp;labelColor=182439"></a>
  <a href="src/index.html"><img alt="HTML" src="https://img.shields.io/badge/HTML-182439?style=flat-square&amp;logo=html5&amp;logoColor=FF865F"></a>
  <a href="src/style.css"><img alt="CSS" src="https://img.shields.io/badge/CSS-182439?style=flat-square&amp;logo=css&amp;logoColor=AC9AFF"></a>
  <a href="models/generators/"><img alt="Python" src="https://img.shields.io/badge/Python-182439?style=flat-square&amp;logo=python&amp;logoColor=8DCAFF"></a>
  <a href="models/"><img alt="Blender 4.5" src="https://img.shields.io/badge/Blender-4.5-314764?style=flat-square&amp;logo=blender&amp;logoColor=FFAE54&amp;labelColor=182439"></a>
</p>

<p align="center">
  <strong>JavaScript</strong> runs the game in your browser. <strong>Three.js</strong> renders the city through WebGL 2.<br>
  <strong>Python</strong> scripts build models and animations in <strong>Blender</strong>. The menus and HUD use <strong>HTML and CSS</strong>.
</p>

<p align="center">
  <a href="https://aegis.mnimiy.com"><strong>Play AEGIS ↗</strong></a> &nbsp; · &nbsp;
  <a href="#run-it-locally">Quick start</a> &nbsp; · &nbsp;
  <a href="src/">Source code</a> &nbsp; · &nbsp;
  <a href="models/">3D models</a> &nbsp; · &nbsp;
  <a href="docs/ENGINE.md">Architecture</a> &nbsp; · &nbsp;
  <a href="#credits">Credits</a>
</p>

[![Titan in the suit hangar](docs/media/hangar.jpg)](https://aegis.mnimiy.com)

Pick a suit. Hold **W + Shift** to launch from the tower. Thread the bridge cables, skim the harbor and touch down on a moving boat. Head above the clouds to find Meridian. Take out one of its four rotors and watch the deck tilt under your feet.

| Free flight · Harbor | Meridian · Above the skyline |
|:---:|:---:|
| ![A moving boat at sunset](docs/media/harbor.jpg) | ![Meridian above the cloud deck](docs/media/meridian.jpg) |
| **Invasion · Street level** | **Invasion · Portal** |
| ![A capital ship passing between buildings](docs/media/fleet.jpg) | ![Approaching the rift](docs/media/rift.jpg) |

**Invasion** starts with six relays powering a shield. Break through and bring the central tower down to half health. Three more relays land in new positions. The fleet keeps coming until the rift closes.

For a shorter flight, try **Gate Run**, join a fight in **City Patrol**, or head to **Northstar Pier** and ride the coaster. Press **H** for the flight manual, tricks and combat controls.

## Run it locally

Use Node.js 24 and a browser with WebGL 2. Run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Open [the game](http://127.0.0.1:4173/) or [Motion Lab](http://127.0.0.1:4173/lab). To play offline, open `dist/AEGIS.html` directly. It embeds the game code, audio, fonts, textures and meshes. The second file, `dist/Motion Lab.html`, lets you step through suit animations frame by frame.

| Input | Action |
|---|---|
| **W A S D** + mouse | Move and steer |
| **Space** / **C** | Lift off and climb / descend and land |
| **Shift** / **F** | Boost / toggle flight |
| **LMB** / **RMB** | Pulse / beam |
| **7** / **G** / **Home** | Meridian / Northstar Pier / tower |
| **H** | Open the manual, including Credits under System |

Touch controls appear on supported phones. Use the left thumb to move and swipe on the right to steer.

## Build on AEGIS

[![Build and verify](https://github.com/Mnilax/aegis/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/Mnilax/aegis/actions/workflows/check.yml) [![License](https://img.shields.io/badge/License-AEGIS_Attribution_1.0-86DEEA?style=flat-square)](LICENSE)

| Folder | Contents |
|---|---|
| [`src/`](src/) | Game loop, flight, combat, rendering, UI, audio and textures |
| [`models/`](models/) | 32 editable Blender scenes, GLB exports, generators and animation data |
| [`scripts/`](scripts/) | Node.js build, local server and verification |
| [`test/`](test/) | Simulation checks and Playwright browser tests |
| [`docs/`](docs/) | Architecture guide and gameplay captures |
| [`cloudflare/`](cloudflare/) | Optional hosting adapter and trailer player |

- [Game architecture and tests](docs/ENGINE.md) covers the simulation, rendering, local checks and optional hosting files.
- [Blender library](models/README.md) maps editable scenes to runtime files. The browser build uses the exported models, so Blender is optional.
- [Contributing](.github/CONTRIBUTING.md) explains how to submit changes. [Security](.github/SECURITY.md) covers private reporting.

## Credits

**[AEGIS](https://github.com/Mnilax/aegis) by [Mnilax](https://x.com/mnilax)**

You can use, modify and sell the original code and models under the [AEGIS Attribution License 1.0](LICENSE). Keep the license with distributed files and credit the project and author with both links in your Credits and any end titles. See [the ready-to-copy credit and third-party notices](CREDITS.md).
