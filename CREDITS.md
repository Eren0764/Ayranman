# Credits

**[AEGIS](https://github.com/Mnilax/aegis) by [Mnilax](https://x.com/mnilax)**

### Reuse

Copy these lines into your project or site Credits and any in-product credits or end titles. Link both addresses where supported. Include the [license](LICENSE) with the distributed files and describe your changes.

```text
AEGIS by Mnilax
https://github.com/Mnilax/aegis
https://x.com/mnilax
```

### Modifications in this fork

This repository, [Eren0764/Ayranman](https://github.com/Eren0764/Ayranman), is a modified version of AEGIS by Mnilax. Mnilax did not write, review or endorse these changes.

- **Private peer-to-peer rooms** (2026-12). Create a room with a 4-digit code or join one by code. Pilots see each other's position, heading, flight state and suit. Added [src/net37.js](src/net37.js) and [test/net37.mjs](test/net37.mjs). Changed the main menu, the game loop hook in [src/main.js](src/main.js), the build licenses and the docs. Later added callsigns, nametags with distance and edge arrows, a pilot list with Teleport buttons, Shift+T to reach the nearest pilot and a room chat in [src/room37-ui.js](src/room37-ui.js). Pulses and beams now appear for every pilot in the room, drawn from the shooter's Titan by [src/fx37.js](src/fx37.js), visual only. Building damage is replayed for every pilot, including late joiners, and the host can start a checkpoint race with a shared leaderboard. Settled concrete debris lingers as building-coloured rubble, and collapses shake the camera by distance. The game and Motion Lab are shown in Turkish under the name AyranMan, with a new wordmark; the in-game credits (Kaynakça, under System in the flight manual) and the Motion Lab header still credit AEGIS by Mnilax with both links. Rooms use [PeerJS](https://github.com/peers/peerjs) and its public signaling server.
- **Solo contracts and graphics** (2026-12). A contract board with saved credits, ranks and suit upgrades ([src/contracts.js](src/contracts.js), [src/progress.js](src/progress.js), [src/contracts-ui.js](src/contracts-ui.js)); Cargo Run deliveries ([src/cargo38.js](src/cargo38.js)), Signal Hunt radar searches ([src/signal38.js](src/signal38.js)) and Precision Demolition of marked lots ([src/demo38.js](src/demo38.js), which reads the building grid exposed by [src/buildings.js](src/buildings.js)) and Air Defense waves and bosses around the launch tower with building damage locked off ([src/defense38.js](src/defense38.js)); and a Patates (potato) graphics preset that renders at 40% scale without the lens pass and with a shorter view, in [src/settings32.js](src/settings32.js), [src/view.js](src/view.js) and [src/optic.js](src/optic.js).

### Components and assets

| Material | Origin and terms |
|---|---|
| Renderer and 3D utilities | [Three.js](https://github.com/mrdoob/three.js) · MIT |
| Private rooms (WebRTC) | [PeerJS](https://github.com/peers/peerjs) · MIT, with webrtc-adapter (BSD-3-Clause), sdp, eventemitter3, peerjs-js-binarypack (MIT) and @msgpack/msgpack (ISC) |
| Controls and tabs | [SL UI Library](https://github.com/SLtowl/sl-ui-library) by SLtowl · [MIT](src/sl/LICENSE) · [source revisions](src/sl/receipt.json) |
| Type | [Oxanium](https://fontsource.org/fonts/oxanium) and [Barlow Condensed](https://fontsource.org/fonts/barlow-condensed) · SIL Open Font License |
| Sky and street | Resized maps from Poly Haven, [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Asphalt 02](https://polyhaven.com/a/asphalt_02) · CC0 |
| Sound | [Recording authors, source pages and edits](src/audio24/CREDITS.md) · CC0 source recordings |

The build embeds library and font notices. The optional trailer player includes no movie files or music. Supply your own cleared media if you use it. Third-party rights remain with their holders.
