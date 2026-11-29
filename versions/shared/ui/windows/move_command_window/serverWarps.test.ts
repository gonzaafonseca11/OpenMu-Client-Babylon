import { describe, expect, it } from 'vitest';
import type { MoveReqEntry } from '@/controllers/assets/mu';
import { withServerWarps } from './serverWarps';

const row = (index: number, name: string): MoveReqEntry => ({ index, name, alias: name, reqLevel: 10, reqMaxLevel: 0, zen: 2000, gate: 1 });

describe('withServerWarps', () => {
  it('adds the rows the world publishes after the file', () => {
    const list = withServerWarps([row(2, 'Lorencia')], [{ index: 24, name: 'Crywolf', level: 200, zen: 15000 }]);
    expect(list.map(e => [e.index, e.name, e.reqLevel, e.zen])).toEqual([[2, 'Lorencia', 10, 2000], [24, 'Crywolf', 200, 15000]]);
  });

  it('puts a row under the one it names, and after the file when that row is missing', () => {
    const market = { index: 44, name: 'Loren Market', level: 10, zen: 18000, after: 2 };
    const list = withServerWarps([row(1, 'Arena'), row(2, 'Lorencia'), row(3, 'Noria')], [market]);
    expect(list.map(e => e.index)).toEqual([1, 2, 44, 3]);
    expect(withServerWarps([row(1, 'Arena')], [market]).map(e => e.index)).toEqual([1, 44]);
  });

  it('shows a game masters\' row only to a game master', () => {
    const silent = { index: 50, name: 'Silent Map', level: 1, zen: 0, gm: true };
    expect(withServerWarps([row(2, 'Lorencia')], [silent]).map(e => e.index)).toEqual([2]);
    expect(withServerWarps([row(2, 'Lorencia')], [silent], true).map(e => e.index)).toEqual([2, 50]);
  });

  it('never repeats a warp the file already has', () => {
    expect(withServerWarps([row(24, 'Crywolf')], [{ index: 24, name: 'Other', level: 1, zen: 1 }])).toHaveLength(1);
  });
});
