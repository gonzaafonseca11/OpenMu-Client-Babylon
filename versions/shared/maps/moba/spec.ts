/**
 * The MU Bardo MOBA (ours), the plain-data half: its map number, its tile slots and its object types.
 * Nothing here may import the scene. The plan itself is `layout.ts`; the files are written by tools/moba.
 */

/** OpenMU's map number; the client's files are `World91`. */
export const MOBA_MAP = 90;

/**
 * Tile slots, borrowed from Noria and Lorencia by folder (`getTilesList.tileFile`). Slot 5 is the animated water
 * (terrainMaterial.ts `WATER_LAYER`).
 */
export const MOBA_TILES: readonly string[] = [
  'World4/TileGrass01',
  'World1/TileGrass02',
  'World1/TileGround01',
  'World1/TileGround02',
  'World1/TileGround03',
  'World1/TileWater01',
  'World1/TileWood01',
  'World1/TileRock01',
  'World1/TileRock02',
];

export const MOBA_SLOT = { grass: 0, dirt: 2, stone: 4, water: 5, rock: 7, floor: 8 } as const;

/** Object types in `EncTerrain91.obj`: Lorencia's Tree01-06 and Stone01-05 (`create.ts`). */
export const MOBA_OBJECT = { tree: 0, stone: 10 } as const;
