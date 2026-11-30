import { ENUM_WORLD } from '@/core/types';
import type { MapLayer } from '@/controllers/maps/layer';
import { FULL_TILES } from '../recipes';

/**
 * Acheron (`WD_91ACHERON`, `World92`/`Object92`; ours): a later season's map, brought in from MuOnline Land's
 * Classic client with their leave. Its files are in the Season 6 formats (BMD version 12), so the stock loaders
 * read them; every object type is the generic `Object<n>.glb` (`MapTileObject`), so there is no `create.ts`.
 */

const WORLDS: readonly ENUM_WORLD[] = [ENUM_WORLD.WD_91ACHERON];

// The middle of the town, the safe zone in the lower left.
const SPAWN = { x: 57, y: 191 } as const;

export const acheronLayer: MapLayer = {
  name: 'acheron',
  worlds: WORLDS,
  tiles: FULL_TILES,
  spawn: SPAWN,
  outdoor: true,
};
