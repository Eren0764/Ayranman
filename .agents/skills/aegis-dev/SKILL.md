---
name: aegis-dev
description: Set up and extend Mnilax's AEGIS browser game, reuse its Blender models and Three.js pilot, or create and test a standalone Sky Relay game from AEGIS. Use for projects based on this codebase.
---

# AEGIS development

Resolve paths from the target project, even when the skill was installed elsewhere. Inspect its AGENTS.md and package scripts. Identify the user's path before choosing commands.

- **AEGIS checkout** has `scripts/kit.mjs` and `src/main.js`.
- **Generated game** has `game.js`, `course.js` and `src/hero.js`. Work directly there.
- **Neither present** and the user wants AEGIS or its starter? Obtain the source with `git clone --depth 1 https://github.com/Mnilax/aegis.git aegis` in a location with a free child path. Enter that checkout. For an existing unrelated app, integrate only what the user requested. Installing this skill does not copy the engine.

## Run or modify AEGIS

Use Node.js 24 and npm. In a fresh checkout run `npm run setup` (clean lockfile install, build and verification). On a configured checkout use `npm run build` then `npm run check`. Start `npm start` for the local game on port 4173 and Motion Lab at `/lab`, or open `dist/AEGIS.html` offline.

Read the relevant part of `docs/DECISIONS.md` before changing a subsystem. Find the entry point and related tests in `docs/ENGINE.md` and the README. Edit source, rebuild, and exercise the behavior. Run `npm test` and, for visible changes, `npm run test:browser` with local Chrome or Chromium. Set STEEL_BROWSER to its absolute executable path when needed. A failing launch is distinct from a failed assertion.

## Build a separate game

For a compact pilot game run `npm run create-game -- ../my-game` from the checkout, using a fresh path. No dependency install in the parent is needed. Change to the generated directory, run `npm run setup`, then `npm start` on port 4174. For full city destruction, traffic or Invasion, use a separate full checkout instead.

- Set suit, speed, radius and ordered gates in `course.js`. Gate coordinates are right, up and positive distance along local −Z in meters.
- Change rules, input and rendering in `game.js`. Edit the title, HUD and credits in `index.html` and `style.css`. Keep the inline build markers.
- Run `npm run build` then `npm test`. Use `npm run test:browser` for offline Chromium playback and screenshots, or open `dist/index.html` offline. Launch, steer, check a hit and a miss, finish and restart. Inspect the console and unexpected network requests. State what was actually tested.

## Reuse the pilot

For editable source see the full checkout's `models/README.md`. Start from the generated scene to get the assembled rig and animation data. A raw Titan GLB contains rigid parts. Preserve named pivots, numeric material slots and one-sided limbs mirrored by `src/titan19.js`. Await `prepare19()` before `createHero(scene)`. Clone cached geometry before editing it. After replacing a model, inspect the result before updating its manifest hash.

Keep LICENSE, embedded notices and visible **[AEGIS](https://github.com/Mnilax/aegis) by [Mnilax](https://x.com/mnilax)** credits. Describe modifications. Keep tests and local builds separate from publication.
