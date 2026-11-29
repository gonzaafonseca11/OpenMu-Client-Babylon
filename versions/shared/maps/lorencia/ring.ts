import { TWFlags, type MapEdit, type MapObjectRecord } from '@/controllers/terrain';
import { serverSetting } from '@/modules/servers/serverManifest';

/** The fountain's square, in tiles: its walls stand on these edges (`EncTerrain1.obj`). */
export const RING = { x: 139, y: 126, size: 4 } as const;

/** The fountain's spout (105), corner blocks (127) and side walls (83), and the grass (20-27) in its basin. */
const FOUNTAIN = new Set([105, 127, 83, 20, 21, 22, 23, 24, 25, 26, 27]);
/** The town railing (Fence01), two tiles long. */
const FENCE = 81;
const STREET_LIGHT = 90;

const record = (id: number, x: number, y: number, rot: number): MapObjectRecord => ({
  id,
  pos: { x: x * 100, y: y * 100, z: 165 },
  rot: { x: 0, y: 0, z: rot },
  scale: 1,
});

const inRing = (o: MapObjectRecord) => {
  const x = o.pos.x / 100;
  const y = o.pos.y / 100;
  return x >= RING.x - 0.5 && x <= RING.x + RING.size + 0.5 && y >= RING.y - 0.5 && y <= RING.y + RING.size + 0.5;
};

function ringObjects(): MapObjectRecord[] {
  const { x, y, size } = RING;
  const out: MapObjectRecord[] = [];
  for (let i = 1; i < size; i += 2) {
    out.push(record(FENCE, x + i, y, 0), record(FENCE, x + i, y + size, 0));
    out.push(record(FENCE, x, y + i, 90), record(FENCE, x + size, y + i, 90));
  }
  for (const [cx, cy] of [[x, y], [x + size, y], [x, y + size], [x + size, y + size]]) out.push(record(STREET_LIGHT, cx, cy, 0));
  return out;
}

/** Where the world's `server.json` asks for it (`lorenciaRing`, ours): the fountain out, a fenced ring with no safe zone in. */
export function lorenciaRing(): MapEdit | null {
  if (!serverSetting('lorenciaRing')) return null;
  return {
    drop: o => FOUNTAIN.has(o.id) && inRing(o),
    add: ringObjects(),
    clear: [{ x: RING.x, y: RING.y, w: RING.size, h: RING.size, flags: TWFlags.SafeZone | TWFlags.NoMove }],
  };
}
