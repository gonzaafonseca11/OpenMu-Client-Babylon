import { ENUM_WORLD } from '../../core/types';
import { maps } from '../maps';

/**
 * Tile textures by slot for a world - `MapLayer.tiles`, declared on each
 * entry in `versions/shared/maps/<name>/index.ts`. Kept under its old name for the
 * terrain loaders; the facade's `maps.tiles(world)` is the same reader.
 */
export function getTilesList(map: ENUM_WORLD): string[] {
  return [...maps.tiles(map)];
}

/** A tile's file: in the world's folder, or in the one its name gives (`World5/TileGrass01`, ours). */
export function tileFile(worldNum: number, tile: string): string {
  return tile.includes('/') ? `${tile}.OZJ` : `World${worldNum}/${tile}.OZJ`;
}
