# Design decisions you can reuse

Start with the behavior you want to keep. Each section pairs a change with a way to catch a regression. See [Inside AEGIS](ENGINE.md) for the module map, calculations and test setup.

## Ship a game that opens offline

The [build](../scripts/build.mjs) puts the game, worker code, textures, fonts and notices into one HTML file. This removes runtime fetches at the cost of a larger initial download. For a smaller game, follow Motion Lab's example in the build script. Give [`embed19`](../scripts/embed19.mjs) just the model keys your scene needs and await `prepare19()` before constructing meshes from compressed data.

Open the result from disk. The [release test](../test/release34.mjs) checks the bytes Chromium actually loaded, records HTTP requests and rejects leaked debug controls. A smaller game can reuse those assertions with its own start screen. Keep the [license](../LICENSE) and [visible credits](../CREDITS.md) in the new distribution.

Private rooms are the one exception, and they are opt-in. [The room module](../src/net37.js) creates a PeerJS peer only when the player presses Create room or Join room. It then contacts the public PeerJS signaling server and STUN servers, so rooms need an internet connection. The host claims `aegis-XXXX` and picks a new code if the server reports `unavailable-id`. Guests connect only to the host, which relays every pilot's position, heading, flight state and suit. Remote pilots are full Titan rigs from `createHero`, eased toward the last packet with `exp(−k × dt)` and hidden outside play. Names and chat travel over the same channel as small objects. The host overwrites every sender id with its channel's peer id, caps names at 16 and chat lines at 140 characters, strips control characters and drops more than five lines per guest in five seconds. [The room HUD](../src/room37-ui.js) renders that text with `textContent` only. It draws nametags with distances and clamps an arrow to the screen edge for pilots behind the camera. Plain T already grabs cars and Enter already boards rides, so teleport is Shift+T and Enter opens chat only when no ride is on offer. Weapons are shared as visuals only. Each pulse sends one `{t:'fx'}` event with its origin, unit direction and range. A held beam repeats with the state tick, and releasing it sends one `off`. A remote beam also fades if no update arrives within 0.35 s, so a lost `off` cannot leave it on. [Remote effects](../src/fx37.js) start each shot at the remote Titan's palm and end it at the shooter's aim point, in the shooter's suit colour. They cause no damage and no debris. The host drops more than 40 weapon events per second from any one pilot. City damage is shared as events, not geometry. Every player hit passes through `breakAt()`, so the room sends its arguments (point, radius, direction, continuous) and peers replay them through the same function. The city is generated from a fixed seed and destruction uses no `Math.random`, so the same hits in the same order break the same blocks. A replayed hit breaks only the shared city, never the carrier, invasion or deck fight, which each player runs locally. Peers apply at most eight remote hits per frame. The host keeps the last 4,000 hits and sends them in chunks of 200 to anyone who joins late. Hits that arrive in a different order on two machines, and a city restored by a guest, can still drift apart. Room races reuse the [gate course](../src/course.js). The host picks six consecutive gates from its clear-air route and everyone starts 70 m before the first ring. Finish times go to the host, which sends back one board per finisher. Small concrete chunks that settle now stay on the ground for about 24 seconds instead of 3 to 7, and take on the paint of the building they came from. Once a chunk pool is 80% full, new chunks keep the short life, so old rubble shrinks away rather than being overwritten mid-pile. Glass keeps its short life. Collapses and storeys hitting the street shake the camera, scaled by span and fading out at 120 m plus four times the span. All of this runs locally from the same damage events, so rooms send nothing new. Four digits are guessable and WebRTC shares each player's IP address with the others, so treat rooms as casual play with friends. The [room tests](../test/net37.mjs) use a fake peer and make no network requests. The release test still asserts that a solo session sends none.

## Choose an export format by how you draw the model

| Use case | Implementation | What to preserve |
|---|---|---|
| Rigid parts with named joints or materials | [GLB reader](../src/assets19.js) | It flattens node transforms into triangles and caches shared geometry. Clone before editing vertices. Skinning and animation channels need a different loader. |
| Many copies of a moving object | [Fleet exporter](../models/generators/fleet33.py) and [runtime decoder](../src/fleet33-loader.js) | The decoder caches packed arrays by type and detail level. Keep the part IDs, quantization and index width in sync with the exporter. [Fleet tests](../test/fleet33.mjs) check dimensions, channels, normals and draw counts. |

For a new GLB, register its key in the reader and include it in the appropriate build. Check the decoded part names and bounds. A missing key can silently yield an empty array. Update the [manifest](../models/manifest.json) for changed GLB or Blender files after inspecting the export. [Verification](../scripts/verify.mjs) checks the digest but cannot tell if a pivot moved.

## Keep the rig stable across suits

[Titan](../src/titan19.js) batches parts by pivot, reads `joint__track__detail` from node names and uses numeric material names as palette slots. The runtime mirrors positive-X limb parts, including normals and winding. Export one side for those parts. For another colorway, start with [suit finishes](../src/suits.js).

For another action, [bake the motion curves](../models/generators/motion32.py) and sample them by normalized action phase in the [pose mixer](../src/motion32.js). This lets the same gesture follow different action durations. Check contacts and release frames in Motion Lab. The [motion tests](../test/motion32.mjs) measure palm travel and aim through transitions that can look fine in a still pose.

## Size collision steps to the fastest movement

Use meters, seconds and Y up. The pilot faces local −Z. The [game loop](../src/main.js) caps elapsed simulation time after a stall and subdivides pilot motion, with shorter steps near rides. Animation and rendering run outside that inner loop. Applying a full frame's input delta in every substep would multiply it on slow frames.

When adding an obstacle, connect it to `trace` and honor the nearest hit distance and query radius. Pilot movement sweeps several heights, projects out inward speed, then tests the remaining slide against corners. Passive contact can scuff a wall without cutting through it. Test fast approaches from both sides as in [airspace](../test/airspace36.mjs). For an opening, compare visible triangles and collision rays as in the [launch tunnel](../test/tower20.mjs).

## Separate a ride from a walk

The [harbor](../src/harbor.js) checks support afresh each frame, moves the contact point with the deck, and rejects jumps at route boundaries. Pass the resulting displacement to [foot locks](../src/motion.js) and [distance tracking](../src/stats.js). Otherwise an idle rider can slide or earn running distance. Check [launching and losing support](../test/harbor.mjs) and [riding without input](../test/altitude36.mjs).

## Open the hole before adding cracks

During a beam sweep, [buildings](../src/buildings.js) swap the original triangle mask and the cut shell together. [Fracture geometry](../src/fracture.js) keeps the surviving façade's `skinUVW` coordinates, including the texture layer. Bevels and cracks can wait. A second hit can arrive while that detail is still queued.

Probe a surviving window and the hole **on the impact frame**, during refinement and after the camera switches detail levels. [Façade tests](../test/facade32.mjs) check the visible surface and collision opening. [Queue tests](../test/destruction-queue.mjs) replay hits at different intervals, compare settled geometry and verify reset clears pending work.

## Measure the cost of a change

At 60 Hz a frame has about 16.7 ms for all work. The building scheduler reduces its work allowance after expensive hits. Refinement checks elapsed time between batches of work, so one expensive operation can still overrun a frame.

Compare runs on the same hardware, browser, resolution, quality and adaptive scaling settings. The [browser suite](../scripts/test.mjs) writes Invasion frame samples to `artifacts/release/report.json` by default. Compare canvas dimensions, p95 and worst frame time alongside FPS. To measure a collapse, also replay the same impacts in the local diagnostics build and inspect `window.pilot.blocks.backlog` until it drains. The launch sample alone cannot measure that workload.
