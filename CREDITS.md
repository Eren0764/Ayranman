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
- **Contracts in rooms** (2026-12). A host-authoritative `contract:*` message bridge ([src/contract-net.js](src/contract-net.js), [test/contract-net38.mjs](test/contract-net38.mjs)) carried by small hooks in [src/net37.js](src/net37.js): run ids and sequence checks, late joiners as spectators, a board that only the room host can launch from, a leave-room button, and destruction always unlocked when a room run ends or a pilot leaves. Cargo Run plays as a co-op relay in a room ([src/cargo-net.js](src/cargo-net.js), [test/cargo-net38.mjs](test/cargo-net38.mjs)): the host referees pickups and drop-offs, one pilot carries at a time and wears the pod on its Titan, a carrier who leaves drops the cargo where it was, and harbour boats follow a shared mission clock ([src/harbor.js](src/harbor.js)). Signal Hunt plays as a co-op hunt ([src/signal-net.js](src/signal-net.js), [test/signal-net38.mjs](test/signal-net38.mjs)): pilots scan different boxes at once, the host keeps the scanned set and who scanned each, and every radar, ping and scan meter stays local. Both share small helpers in [src/room-share.js](src/room-share.js). Precision Demolition plays as a crew job ([src/demo-net.js](src/demo-net.js), [test/demo-net38.mjs](test/demo-net38.mjs)): every screen restores the site on launch and retry, hits travel on the existing city-damage channel, and the host measures its own grid and alone clears, fails or ranks the run; spectators cannot hit the site. Air Defense plays as a co-op defence ([src/defense-net.js](src/defense-net.js), [test/defense-net38.mjs](test/defense-net38.mjs)): the host runs every wave, enemy, orb and boss as in solo and streams compact number-tuple snapshots ten times a second, guests draw them and send hit claims the host dedupes, clamps and applies, enemy and boss HP grow 35% per extra crew member, and city destruction stays locked on every peer until the run ends. All 13 contracts now play in rooms.
- **Local co-op** (2026-12). Two or three pilots on one screen in free roam ([src/local-coop.js](src/local-coop.js), [src/local-split-screen.js](src/local-split-screen.js), [test/local-coop38.mjs](test/local-coop38.mjs)): two keyboards by physical key code plus the existing gamepad reader routed unchanged to one pilot, a gentle keyboard aim assist, a shared view that splits into straight panes when pilots part, a lower render scale while two or three panes draw, and the same breakable city for everyone. Online rooms and local co-op never run together.
- **Contracts in local co-op** (2026-12). All 13 contracts play with 2–3 local pilots ([src/local-coop-contracts.js](src/local-coop-contracts.js), [test/local-coop-contracts38.mjs](test/local-coop-contracts38.mjs)): a Cargo relay where any pilot can carry or drop the cargo, a Signal Hunt where each pilot has its own radar and the speaker plays one sonar for the hottest signal, Demolition aim assist that only pulls toward red targets, and Air Defense with party HP and kills per pilot. One payout per run; the contract strip sits on top and each pilot's cues stay in its own pane.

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
