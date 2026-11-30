import { ENUM_WORLD } from '@/core/types';
import type { MapLayer } from '@/controllers/maps/layer';
import { MOBA_TILES } from './spec';
import { SPAWNS, worldTile } from './layout';

/**
 * The MU Bardo MOBA (ours, `WD_90MOBA`, `World91`): a map the original never had, built by tools/moba from
 * `layout.ts`. Its ground borrows Noria's grass and Lorencia's tiles; its objects are Lorencia's trees and
 * stones (`create.ts`). The object classes and the setup function are in `create.ts`, loaded on demand.
 */

const WORLDS: readonly ENUM_WORLD[] = [ENUM_WORLD.WD_90MOBA];

// The offline hero lands in the blue base.
const SPAWN = worldTile(SPAWNS.blue.u, SPAWNS.blue.v);

export const mobaLayer: MapLayer = {
  name: 'moba',
  worlds: WORLDS,
  tiles: MOBA_TILES,
  spawn: SPAWN,
  outdoor: true,
  create: world => import('./create').then(m => m.createMoba(world)),
};
