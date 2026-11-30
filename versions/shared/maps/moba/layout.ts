/**
 * The MU Bardo MOBA's plan (ours, docs: the "MOBA de MU Bardo" page): plain data, no scene. Both the client's
 * map files (`tools/moba/buildWorld.ts`) and the server's TerrainData come from it, so the two always agree.
 *
 * A 120-tile square in the middle of the 256-tile world: the blue base in the lower-left corner, the red one in
 * the upper-right, three lanes between them, a river on the other diagonal with a boss pit at each end, and four
 * jungles walled in by rock. The plan is point-symmetric and mirrored across the river, so both sides are equal.
 */

/** The play square: `SIZE` tiles from `ORIGIN` on both axes. */
export const ORIGIN = 68;
export const SIZE = 120;
const LAST = SIZE - 1;

export type Tile = 'void' | 'wall' | 'jungle' | 'lane' | 'river' | 'pit' | 'blueBase' | 'redBase';

/** Lane width, the river's half width and the bases' side, in tiles. */
const LANE = 8;
const RIVER = 3;
const BASE = 28;
/** The boss pits: the great boss at the river's upper end, the dragon at its lower end. */
export const PITS = { boss: { u: 34, v: 34 }, dragon: { u: 85, v: 85 }, radius: 7 } as const;

/** Rock in the left jungle (u < v, u + v < LAST), as [u0, v0, u1, v1]; the others are its mirrors. */
const ROCK_LEFT: readonly (readonly [number, number, number, number])[] = [
  [18, 26, 26, 34],
  [18, 44, 30, 49],
  [20, 58, 26, 72],
  [32, 54, 38, 62],
  [34, 70, 44, 76],
  [44, 58, 50, 64],
];

const inRock = (u: number, v: number) => ROCK_LEFT.some(([u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1);

/** Whether (u, v) is rock in any jungle: the left jungle's rock, mirrored across the river and turned half round. */
function rock(u: number, v: number): boolean {
  for (const [a, b] of [[u, v], [v, u], [LAST - u, LAST - v], [LAST - v, LAST - u]] as const) {
    if (a < b && a + b < LAST && inRock(a, b)) return true;
  }
  return false;
}

const between = (x: number, lo: number, hi: number) => x >= lo && x <= hi;

/** What a tile of the play square is, `u` across and `v` down from the upper-left corner. */
export function tileAt(u: number, v: number): Tile {
  if (u < 0 || v < 0 || u > LAST || v > LAST) return 'void';
  if (u < 3 || v < 3 || u > LAST - 3 || v > LAST - 3) return 'wall';
  if (u < BASE + 3 && v > LAST - BASE - 3) return 'blueBase';
  if (u > LAST - BASE - 3 && v < BASE + 3) return 'redBase';
  const top = (between(u, 7, 7 + LANE) && v <= LAST - 7) || (between(v, 7, 7 + LANE) && u >= 7);
  const bottom = (between(v, LAST - 7 - LANE, LAST - 7) && u <= LAST - 7) || (between(u, LAST - 7 - LANE, LAST - 7) && v >= 7);
  const mid = Math.abs(u + v - LAST) <= LANE / 2 + 1;
  if (top || bottom || mid) return 'lane';
  for (const p of [PITS.boss, PITS.dragon]) if (Math.hypot(u - p.u, v - p.v) <= PITS.radius) return 'pit';
  if (Math.abs(u - v) <= RIVER) return 'river';
  return rock(u, v) ? 'wall' : 'jungle';
}

/** The world tile (x, y) of a play-square tile. */
export const worldTile = (u: number, v: number) => ({ x: ORIGIN + u, y: ORIGIN + v });

/** Where each team arrives and revives: the middle of its base. */
export const SPAWNS = {
  blue: { u: 15, v: LAST - 15 },
  red: { u: LAST - 15, v: 15 },
} as const;
