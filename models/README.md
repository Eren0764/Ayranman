# AEGIS model library

| [Titan](blender/v21/titan/export/Titan.blend) | [Meridian](blender/v33-refit/carrier/MeridianAssembly.blend) | [Invasion fleet](blender/v33-refit/fleet/Fleet33.blend) |
|:---:|:---:|:---:|
| [![Titan in the hangar](../docs/media/hangar.jpg)](blender/v21/titan/export/Titan.blend) | [![Meridian over the city](../docs/media/meridian.jpg)](blender/v33-refit/carrier/MeridianAssembly.blend) | [![Fleet over the streets](../docs/media/fleet.jpg)](blender/v33-refit/fleet/Fleet33.blend) |

| Folder | When to use it |
|---|---|
| [`blender/`](blender/) | Edit 32 source scenes in Blender 4.5. This folder also holds two intermediate GLBs used for wardrobe assembly. |
| [`glb/`](glb/) | Import one of the 11 game exports into a viewer or 3D editor. Try [Titan](glb/titan.glb) or the [tower](glb/tower.glb). |
| [`generators/`](generators/) | Inspect the Python scripts behind the fleet, carrier, portal and later city kits. |
| [`generated/`](generated/) | Inspect the exported mesh and animation data that JavaScript reads at runtime. |

The [manifest](manifest.json) records SHA-256 digests, byte sizes and scene counts. Each Blender scene includes an **AEGIS Credits** text block. See [the license](../LICENSE) and [credit template](../CREDITS.md) before reusing a model.

## Characters and animation

| Scene | Runtime |
|---|---|
| [Titan](blender/v21/titan/export/Titan.blend) | [titan.glb](glb/titan.glb) mounted by [titan19.js](../src/titan19.js) |
| [Forge](blender/v20/forge/Forge.blend) · [Lineup](blender/v21/hangar/Lineup.blend) | Suit parts and hangar staging |
| [Wardrobe](blender/v22/forge/Aegis-22.blend) · [individual suits](blender/v22/forge/suits/) | [wardrobe.glb](glb/wardrobe.glb) |
| [Articulated armor](blender/v23/forge/Aegis-23.blend) · [individual suits](blender/v23/forge/suits/) | [rig23.glb](glb/rig23.glb) |
| [People](blender/v21/people/People.blend) · [Vehicles](blender/v21/vehicles/Vehicles.blend) | City actors, traffic and aircraft |
| [Motion](blender/v32/motion/AEGIS-Motion.blend) · [Vector](blender/v32/propulsion/Vector.blend) · [Barrage](blender/v32/gear/Barrage-FX.blend) | Sampled actions, thrusters and suit effects |

The 27 playable suits share meshes and motion data. The suit count is independent of the number of Blender files. Start with [suits.js](../src/suits.js) for runtime variants. For Titan, [build.py](blender/v21/titan/build.py) assembles parts from the scripts alongside it. Use a separate output directory to avoid overwriting the checked-in scene.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python models/blender/v21/titan/build.py -- preview
```

The script writes to `models/blender/v21/titan/preview/`. Review the model before replacing any shipped asset. Generated scenes need the same attribution as edited ones.

## City and invasion

| Scene | System |
|---|---|
| [Street furniture](blender/v19/Astoria%20Street.blend) · [Astoria](blender/v19/astoria/astoria.blend) | Street kit and façades |
| [District](blender/v20/district/Meridian.blend) · [Tower](blender/v20/tower/tower.blend) · [Westbank](blender/v21/architecture/Westbank.blend) | Architecture and launch deck |
| [Streets](blender/v29/AEGIS-Streets.blend) · [Street kit](blender/v30/AEGIS-30.blend) · [District detail](blender/v32/district/district32.blend) | Indexed street and district geometry |
| [Meridian](blender/v33-refit/carrier/Meridian.blend) · [Assembly](blender/v33-refit/carrier/MeridianAssembly.blend) | Carrier deck and four lift drives |
| [Fleet](blender/v33-refit/fleet/Fleet33.blend) · [Breach](blender/v34/energy/Breach.blend) | Invasion craft, portal and towers |

Later kits use indexed geometry and animation data in JavaScript. Their Blender generators live in [generators/](generators/), including [fleet33.py](generators/fleet33.py), [carrier33.py](generators/carrier33.py) and [portal33.py](generators/portal33.py). Check each script's output paths and run generators in a disposable copy. The normal browser build consumes the checked-in exports and never launches Blender.
