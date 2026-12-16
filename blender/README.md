# Blender library

The library contains 32 editable scenes. Open a copy with Blender 4.5. Each scene includes an **AEGIS Credits** text block. The [manifest](manifest.json) records SHA-256 digests, byte sizes and scene counts. It covers the 32 scenes, 11 [runtime GLBs](../assets19/) and two intermediate GLBs used for wardrobe assembly.

## Characters and animation

| Scene | Runtime |
|---|---|
| [Titan](v21/titan/export/Titan.blend) | [titan.glb](../assets19/titan.glb) mounted by [titan19.js](../titan19.js) |
| [Forge](v20/forge/Forge.blend) · [Lineup](v21/hangar/Lineup.blend) | Suit parts and hangar staging |
| [Wardrobe](v22/forge/Aegis-22.blend) · [individual suits](v22/forge/suits/) | [wardrobe.glb](../assets19/wardrobe.glb) |
| [Articulated armor](v23/forge/Aegis-23.blend) · [individual suits](v23/forge/suits/) | [rig23.glb](../assets19/rig23.glb) |
| [People](v21/people/People.blend) · [Vehicles](v21/vehicles/Vehicles.blend) | City actors, traffic and aircraft |
| [Motion](v32/motion/AEGIS-Motion.blend) · [Vector](v32/propulsion/Vector.blend) · [Barrage](v32/gear/Barrage-FX.blend) | Sampled actions, thrusters and suit effects |

The 27 playable suits share meshes and motion data. The suit count is independent of the number of Blender files. Start with [suits.js](../suits.js) for runtime variants. For Titan, [build.py](v21/titan/build.py) assembles parts from the scripts alongside it. Use a separate output directory to avoid overwriting the checked-in scene.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python blender/v21/titan/build.py -- preview
```

The script writes to `blender/v21/titan/preview/`. Review the model before replacing any shipped asset. Generated scenes need the same attribution as edited ones.

## City and invasion

| Scene | System |
|---|---|
| [Street furniture](v19/Astoria%20Street.blend) · [Astoria](v19/astoria/astoria.blend) | Street kit and façades |
| [District](v20/district/Meridian.blend) · [Tower](v20/tower/tower.blend) · [Westbank](v21/architecture/Westbank.blend) | Architecture and launch deck |
| [Streets](v29/AEGIS-Streets.blend) · [Street kit](v30/AEGIS-30.blend) · [District detail](v32/district/district32.blend) | Indexed street and district geometry |
| [Meridian](v33-refit/carrier/Meridian.blend) · [Assembly](v33-refit/carrier/MeridianAssembly.blend) | Carrier deck and four lift drives |
| [Fleet](v33-refit/fleet/Fleet33.blend) · [Breach](v34/energy/Breach.blend) | Invasion craft, portal and towers |

Later kits use indexed geometry and animation data in JavaScript. Their Blender generators live in the project root, including [fleet33.py](../fleet33.py), [carrier33.py](../carrier33.py) and [portal33.py](../portal33.py). Check each script's output paths and run generators in a disposable copy. The normal browser build consumes the checked-in exports and never launches Blender.
