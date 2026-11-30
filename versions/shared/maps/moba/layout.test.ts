import { describe, expect, it } from 'vitest';
import { PITS, SIZE, SPAWNS, tileAt, type Tile } from './layout';

const LAST = SIZE - 1;
const walkable = (t: Tile) => t !== 'void' && t !== 'wall';

/** Tiles reachable on foot from (u, v), four ways. */
function reach(u: number, v: number): Set<number> {
  const seen = new Set<number>([v * SIZE + u]);
  const todo = [[u, v]];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * SIZE + nx;
      if (seen.has(key) || !walkable(tileAt(nx, ny))) continue;
      seen.add(key);
      todo.push([nx, ny]);
    }
  }
  return seen;
}

describe('the MOBA plan', () => {
  it('closes the square with a wall and leaves the world outside it empty', () => {
    expect([tileAt(-1, 50), tileAt(SIZE, 50), tileAt(0, 0), tileAt(1, 60), tileAt(LAST, 60)]).toEqual(['void', 'void', 'wall', 'wall', 'wall']);
  });

  it('puts each team in its own corner, the blue base lower-left and the red upper-right', () => {
    expect(tileAt(SPAWNS.blue.u, SPAWNS.blue.v)).toBe('blueBase');
    expect(tileAt(SPAWNS.red.u, SPAWNS.red.v)).toBe('redBase');
  });

  it('joins the bases by three lanes, each walkable on its own', () => {
    // Top: up the left side and along the top; bottom: along the bottom and up the right; middle: the diagonal.
    for (const [u, v] of [[11, 60], [60, 11], [60, LAST - 11], [LAST - 11, 60], [60, LAST - 60]]) expect(tileAt(u, v)).toBe('lane');
  });

  it('runs the river on the other diagonal, with a boss pit at each end', () => {
    expect(tileAt(50, 50)).toBe('river');
    expect(tileAt(PITS.boss.u, PITS.boss.v)).toBe('pit');
    expect(tileAt(PITS.dragon.u, PITS.dragon.v)).toBe('pit');
  });

  it('is the same for both teams: turned half round, every tile is the same kind', () => {
    const swap = (t: Tile): Tile => (t === 'blueBase' ? 'redBase' : t === 'redBase' ? 'blueBase' : t);
    for (let v = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++) expect(swap(tileAt(LAST - u, LAST - v))).toBe(tileAt(u, v));
  });

  it('lets a player walk from one base to the other, and to both pits and every jungle', () => {
    const from = reach(SPAWNS.blue.u, SPAWNS.blue.v);
    expect(from.has(SPAWNS.red.v * SIZE + SPAWNS.red.u)).toBe(true);
    expect(from.has(PITS.boss.v * SIZE + PITS.boss.u)).toBe(true);
    expect(from.has(PITS.dragon.v * SIZE + PITS.dragon.u)).toBe(true);
    // Every walkable tile is reachable: no jungle pocket is sealed off by rock.
    let walk = 0;
    for (let v = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++) if (walkable(tileAt(u, v))) walk++;
    expect(from.size).toBe(walk);
  });

  it('has rock in every jungle', () => {
    const rocks = [0, 0, 0, 0];
    for (let v = 4; v < LAST - 4; v++) {
      for (let u = 4; u < LAST - 4; u++) {
        if (tileAt(u, v) !== 'wall') continue;
        rocks[(u < v ? 0 : 1) + (u + v < LAST ? 0 : 2)]++;
      }
    }
    expect(rocks.every(n => n > 50)).toBe(true);
  });
});
