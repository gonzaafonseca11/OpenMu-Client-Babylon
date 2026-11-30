# acheron

Acheron (ours): map 91 (`WD_91ACHERON`, `World92` / `Object92`), a later season's map. Its files came from
MuOnline Land's Classic client with their leave (2026-11-30); they are the original's formats (BMD version 12, the
Season 6 map files), so the stock loaders read them.

## Public API
- `acheronLayer` (`index.ts`): the map entry, `FULL_TILES`, the hero landing in the town (57, 191).

## How it works
- `Data/World92` and `Data/Object92` hold the files as shipped; `public/game-assets/World92` the terrain under the
  names the loader asks for, `public/game-assets/Object92` the 107 models through `tools/bmdToGlb.ts Object92`.
- Every object type is the generic `Object<n>.glb` (`MapTileObject`), so there is no `create.ts`, no sound and no
  look of its own yet; it uses the defaults.
- OpenMU's map 91 takes its TerrainData from the client's own server file (`Terrain91.att`, the same attributes).

## Change it
- a model: put the BMD in `Data/Object92` and run `bun run tools/bmdToGlb.ts Object92`.
