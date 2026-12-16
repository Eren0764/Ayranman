# Contributing to AEGIS

Start with the [local build](../README.md#run-it-locally). Keep each pull request focused on one change. Describe how to reproduce the original behavior and how you tested the fix. For visual or performance changes, include a comparable view, resolution, quality setting, browser and hardware.

Run `npm test`, `npm run build` and `npm run check`. For rendering or controls, also run `npm run test:browser` with a local Chromium browser. Keep captures out of Git unless deliberately adding a reviewed documentation image.

Changes to meshes should include their editable source and runtime export. Update the [model manifest](../models/manifest.json) with hashes and geometry counts. Keep object names and attachment points stable. Document the source and license for any third-party contribution.

Submit only material you can share under the [project terms](../LICENSE) or clearly identified compatible third-party terms. Keep credentials and personal information out of patches.
