import { ModelObject } from '@/controllers/render/modelObject';

/** Devias' guard in armour (Devias type 87, `Object3/Object88`), on the corners of the Lorencia ring (ours, `ring.ts`). */
export class RingGuardObject extends ModelObject {
  override get objectDir() {
    return 'Object3/';
  }

  async init() {
    await this.loadSpecificModel('Object88.glb');
  }
}
