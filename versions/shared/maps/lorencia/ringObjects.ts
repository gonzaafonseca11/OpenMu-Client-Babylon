import { ModelObject } from '@/controllers/render/modelObject';

/** Elbeland's round floor, one quarter (Elbeland type 115, `Object52/Object116`), for the Lorencia ring (ours, `ring.ts`). */
export class RingDiscObject extends ModelObject {
  override get objectDir() {
    return 'Object52/';
  }

  async init() {
    await this.loadSpecificModel('Object116.glb');
  }
}
