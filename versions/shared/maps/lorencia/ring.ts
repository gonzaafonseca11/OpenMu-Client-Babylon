import { TWFlags, type MapEdit, type MapObjectRecord } from '@/controllers/terrain';
import { serverSetting } from '@/modules/servers/serverManifest';

/** The ring's square, in tiles, centred on the fountain (141, 128). */
export const RING = { x: 138, y: 125, size: 6 } as const;
/** The type the corner guards take in Lorencia: Devias' guard in armour (`ringObjects.ts`). */
export const RING_GUARD = 250;
/** Lost Tower props the ring borrows, by the type they take in Lorencia (`ringObjects.ts`), from Lost Tower 7 (11, 86). */
export const RING_PROPS = { body: 240, skulls: 241, skullPile: 242, brazier: 243 } as const;
/** Lost Tower's stone and wood, slots 9 and 10 after Lorencia's own while the ring is on. */
export const RING_TILES = ['World5/TileGrass01', 'World5/TileWood01'] as const;

/** The fountain's spout (105), corner blocks (127) and side walls (83), and the grass (20-27) in its basin. */
const FOUNTAIN = new Set([105, 127, 83, 20, 21, 22, 23, 24, 25, 26, 27]);
/** The town railing (Fence01), two tiles long. */
const FENCE = 81;
/** Lost Tower's dark stone (`RING_TILES[0]`). */
const STONE = 9;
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

/** Lorencia's tiles, with Lost Tower's two after them while the ring is on. */
export function lorenciaTiles(own: readonly string[]): readonly string[] {
  return serverSetting('lorenciaRing') ? [...own, ...RING_TILES] : own;
}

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

/** A brazier on each corner tile; a body and its skulls in one corner as in Lost Tower 7, skulls in two more. */
function props(): MapObjectRecord[] {
  const { x, y, size } = RING;
  const far = size - 1;
  const { body, skulls, skullPile, brazier } = RING_PROPS;
  return [
    ...[[x, y], [x + far, y], [x + far, y + far], [x, y + far]].map(([cx, cy]) => record(brazier, cx + 0.5, cy + 0.5, 90)),
    record(body, x + 1.3, y + far - 0.4, 90),
    record(skulls, x + 1.7, y + far - 0.3, 0),
    record(skulls, x + 0.9, y + far - 1.2, 0),
    record(skulls, x + 2.4, y + far - 0.5, 90),
    record(skullPile, x + far - 0.6, y + 1.4, 0),
    record(skulls, x + far - 0.5, y + far - 0.6, 0),
  ];
}

function ringObjects(): MapObjectRecord[] {
  const fences = runs().map(r => (r.h === 1 ? record(FENCE, r.x + r.w / 2, r.y + 0.5, 0) : record(FENCE, r.x + 0.5, r.y + r.h / 2, 90)));
  return [...fences, ...props(), ...guards().map(g => record(RING_GUARD, g.x + 0.5, g.y + 0.5, g.rot))];
}

/** Where the world's `server.json` asks for it (`lorenciaRing`, ours): the fountain out, a railed Lost Tower ring with no safe zone in. */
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
    floor: [{ x, y, w: size, h: size, tile: STONE }],
  };
}
