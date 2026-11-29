import { TWFlags, type MapEdit, type MapObjectRecord } from '@/controllers/terrain';
import { serverSetting } from '@/modules/servers/serverManifest';

/** The ring's middle, the fountain's (in tiles), and its radius: Elbeland's round floor at scale 1. */
export const RING = { x: 141, y: 128, radius: 4 } as const;
/** The type Elbeland's round floor quarter takes in Lorencia (`ringObjects.ts`; Elbeland type 115, `Object52/Object116`). */
export const RING_DISC = 250;

/** The fountain's spout (105), corner blocks (127) and side walls (83), and the grass (20-27) in its basin. */
const FOUNTAIN = new Set([105, 127, 83, 20, 21, 22, 23, 24, 25, 26, 27]);
/** The disc rises 11.4 from its rim to its top: its top just over the town square (165), where the feet stand. */
const FLOOR_Z = 155;

const inRing = (o: MapObjectRecord) => Math.hypot(o.pos.x / 100 - RING.x, o.pos.y / 100 - RING.y) <= RING.radius + 0.5;

/** The tiles whose middle is inside the circle, one row at a time. */
function rows() {
  const { x, y, radius } = RING;
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let ty = Math.floor(y - radius); ty < y + radius; ty++) {
    let first = -1;
    let last = -1;
    for (let tx = Math.floor(x - radius); tx < x + radius; tx++) {
      if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > radius) continue;
      if (first < 0) first = tx;
      last = tx;
    }
    if (first >= 0) out.push({ x: first, y: ty, w: last - first + 1, h: 1 });
  }
  return out;
}

/** Elbeland's four quarters, turned a right angle each, as Elbeland lays them (47.5, 218.4). */
const disc = (): MapObjectRecord[] =>
  [0, 90, 180, 270].map(rot => ({ id: RING_DISC, pos: { x: RING.x * 100, y: RING.y * 100, z: FLOOR_Z }, rot: { x: 0, y: 0, z: rot }, scale: 1 }));

/** Where the world's `server.json` asks for it (`lorenciaRing`, ours): the fountain out, Elbeland's round floor in, no safe zone on it. */
export function lorenciaRing(): MapEdit | null {
  if (!serverSetting('lorenciaRing')) return null;
  return {
    drop: o => FOUNTAIN.has(o.id) && inRing(o),
    add: disc(),
    flags: rows().map(r => ({ ...r, flags: TWFlags.SafeZone | TWFlags.NoMove, set: false })),
    floor: [],
  };
}
