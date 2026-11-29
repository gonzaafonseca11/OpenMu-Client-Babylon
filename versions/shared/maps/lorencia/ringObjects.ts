import { ModelObject } from '@/controllers/render/modelObject';

/** A model another map ships, drawn in Lorencia's ring (ours, `ring.ts`): its folder and file. */
function borrowed(dir: string, model: string) {
  return class extends ModelObject {
    override get objectDir() {
      return dir;
    }

    async init() {
      await this.loadSpecificModel(model);
    }
  };
}

/** Devias' guard in armour (Devias type 87). */
export const RingGuardObject = borrowed('Object3/', 'Object88.glb');
/** Lost Tower's fallen body (type 12), skulls (16, 17) and brazier (23), as in Lost Tower 7 (11, 86). */
export const RingBodyObject = borrowed('Object5/', 'Object13.glb');
export const RingSkullsObject = borrowed('Object5/', 'Object17.glb');
export const RingSkullPileObject = borrowed('Object5/', 'Object18.glb');
export const RingBrazierObject = borrowed('Object5/', 'Object24.glb');
