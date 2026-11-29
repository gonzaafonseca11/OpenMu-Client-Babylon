import { TWFlags, type MapEdit, type MapObjectRecord } from '@/controllers/terrain';
import { serverSetting } from '@/modules/servers/serverManifest';

/** The ring's square, in tiles, centred on the fountain (141, 128). */
export const RING = { x: 138, y: 125, size: 6 } as const;
/** The type the corner guards take in Lorencia: Devias' guard in armour (`ringGuardObject.ts`). */
export const RING_GUARD = 250;

/** The fountain's spout (105), corner blocks (127) and side walls (83), and the grass (20-27) in its basin. */
const FOUNTAIN = new Set([105, 127, 83, 20, 21, 22, 23, 24, 25, 26, 27]);
/** The town railing (Fence01), two tiles long. */
const FENCE = 81;
/** The wooden floor (`TileWood01`). */
const WOOD = 6;
const OPENING = 2;

const record = (id: number, x: number, y: number, rot: number): MapObjectRecord => ({
  id,
  pos: { x: x * 100, y: y * 100, z: 165 },
  rot: { x: 0, y: 0, z: rot },
  scale: 1,
});

const inRing = (o: MapObjectRecord) => {
  const x = o.pos.x / 100;
  const y = o.pos.y / 100;
  return x >= RING.x && x <= RING.x + RING.size && y >= RING.y && y <= RING.y + RING.size;
};

/** The railing's runs on the border tiles, both sides of each opening. */
function runs() {
  const { x, y, size } = RING;
  const len = (size - OPENING) / 2;
  const far = size - len;
  return [
    { x, y, w: len, h: 1 }, { x: x + far, y, w: len, h: 1 },
    { x, y: y + size - 1, w: len, h: 1 }, { x: x + far, y: y + size - 1, w: len, h: 1 },
    { x, y, w: 1, h: len }, { x, y: y + far, w: 1, h: len },
    { x: x + size - 1, y, w: 1, h: len }, { x: x + size - 1, y: y + far, w: 1, h: len },
  ];
}

/** The tiles the guards stand on, just outside each corner, each facing the middle (Devias faces +x at 90). */
function guards() {
  const { x, y, size } = RING;
  return [
    { x: x - 1, y: y - 1, rot: 135 },
    { x: x + size, y: y - 1, rot: 225 },
    { x: x + size, y: y + size, rot: 315 },
    { x: x - 1, y: y + size, rot: 45 },
  ];
}

function ringObjects(): MapObjectRecord[] {
  const fences = runs().map(r => (r.h === 1 ? record(FENCE, r.x + r.w / 2, r.y + 0.5, 0) : record(FENCE, r.x + 0.5, r.y + r.h / 2, 90)));
  return [...fences, ...guards().map(g => record(RING_GUARD, g.x + 0.5, g.y + 0.5, g.rot))];
}

/** Where the world's `server.json` asks for it (`lorenciaRing`, ours): the fountain out, a railed wooden ring with no safe zone in. */
export function lorenciaRing(): MapEdit | null {
  if (!serverSetting('lorenciaRing')) return null;
  const { x, y, size } = RING;
  const block = (r: { x: number; y: number; w: number; h: number }) => ({ ...r, flags: TWFlags.NoMove, set: true });
  return {
    drop: o => FOUNTAIN.has(o.id) && inRing(o),
    add: ringObjects(),
    flags: [
      { x, y, w: size, h: size, flags: TWFlags.SafeZone | TWFlags.NoMove, set: false },
      ...runs().map(block),
      ...guards().map(g => block({ x: g.x, y: g.y, w: 1, h: 1 })),
    ],
    floor: [{ x, y, w: size, h: size, tile: WOOD }],
  };
}
