# tools/moba

Builds the MU Bardo MOBA's map files (ours) from `versions/shared/maps/moba/layout.ts`.

- `buildWorld.ts`: `bun run tools/moba/buildWorld.ts [--server <file.hex>]` writes `public/game-assets/World91/`
  (`EncTerrain91.att` / `.map` / `.obj`, `TerrainHeight.OZB`, `TerrainLight.OZJ` and `.jpg`) and, with
  `--server`, OpenMU's TerrainData for map 90 as hex (`0x00 0xFF 0xFF` then a byte a tile).
- The map files are sealed with `encryptMapFile` (`src/controllers/terrain/mapFileEncryption.ts`), the inverse of
  the original's MapFileDecrypt; its test writes a shipped file back byte for byte.
- Deterministic: the same plan gives the same files, so a rebuild with no plan change changes nothing.
