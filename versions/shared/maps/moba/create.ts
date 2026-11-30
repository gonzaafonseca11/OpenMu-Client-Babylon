import type { World } from '@/ecs/world';
import { ModelObject } from '@/controllers/render/modelObject';
import { MOBA_OBJECT } from './spec';

/** A Lorencia model drawn on the MOBA, which has no object folder of its own (ours). */
function lorencia(model: string) {
  return class extends ModelObject {
    override get objectDir() {
      return 'Object1/';
    }

    async init() {
      await this.loadSpecificModel(model);
    }
  };
}

/** Binds the MOBA's object types: Lorencia's Tree01-06 and Stone01-05 (`spec.ts` `MOBA_OBJECT`). */
export async function createMoba(world: World) {
  const tiles = world.terrain?.MapTileObjects;
  if (!tiles) return;
  for (let i = 0; i < 6; i++) tiles[MOBA_OBJECT.tree + i] = lorencia(`Tree0${i + 1}.glb`);
  for (let i = 0; i < 5; i++) tiles[MOBA_OBJECT.stone + i] = lorencia(`Stone0${i + 1}.glb`);
}
