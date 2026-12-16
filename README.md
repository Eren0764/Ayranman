<p align="center">
  <a href="https://aegis.mnimiy.com"><img src="docs/media/banner.svg" width="100%" alt="AEGIS. Fly, fight and destroy."></a>
</p>

<p align="center">
  <a href="https://aegis.mnimiy.com"><img alt="Play now" src="https://img.shields.io/badge/PLAY_NOW-FFBF58?style=for-the-badge&amp;labelColor=111D31"></a>
  <a href="blender/README.md"><img alt="32 Blender scenes" src="https://img.shields.io/badge/Blender-32_scenes-233850?style=for-the-badge&amp;logo=blender&amp;logoColor=ffb357"></a>
  <img alt="Three.js r186" src="https://img.shields.io/badge/Three.js-r186-233850?style=for-the-badge&amp;logo=threedotjs">
  <a href="LICENSE"><img alt="AEGIS Attribution License 1.0" src="https://img.shields.io/badge/License-Attribution_1.0-86DEEA?style=for-the-badge"></a>
</p>

<h3 align="center">A destructible 3D city, 27 suits and a pair of rocket boots.</h3>

<p align="center">
  <a href="#run-it-locally">Quick start</a> &nbsp; · &nbsp;
  <a href="blender/README.md">Model library</a> &nbsp; · &nbsp;
  <a href="docs/ENGINE.md">Inside the game</a> &nbsp; · &nbsp;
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

- [Game architecture and tests](docs/ENGINE.md) covers the simulation, rendering, local checks and optional hosting files.
- [Blender library](blender/README.md) maps editable scenes to runtime files. The browser build uses the exported models, so Blender is optional.
- [Contributing](CONTRIBUTING.md) explains how to submit changes. [Security](SECURITY.md) covers private reporting.

## Credits

**[AEGIS](https://github.com/Mnilax/aegis) by [Mnilax](https://x.com/mnilax)**

You can use, modify and sell the original code and models under the [AEGIS Attribution License 1.0](LICENSE). Keep the license with distributed files and credit the project and author with both links in your Credits and any end titles. See [the ready-to-copy credit and third-party notices](CREDITS.md).
