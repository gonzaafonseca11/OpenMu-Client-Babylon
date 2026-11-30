import { describe, expect, it } from 'vitest';
import { monthKey, monthlyResets, monthStart } from './monthly';

describe('monthly rankings', () => {
  it('uses Argentina months: 1 Dec 01:00 UTC is still November there', () => {
    expect(monthKey(Date.parse('2026-12-01T01:00:00Z'))).toBe('2026-11');
    expect(monthKey(Date.parse('2026-12-01T03:00:00Z'))).toBe('2026-12');
    expect(monthStart('2026-12').toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });

  it('counts resets gained since the snapshot; new characters start with the 10 gifted resets', () => {
    const now = [
      { id: 'a', name: 'Ana', class: 'DW', level: 10, resets: 60 },
      { id: 'b', name: 'Beto', class: 'DK', level: 10, resets: 40 },
      { id: 'c', name: 'Caro', class: 'Elf', level: 10, resets: 15 },
    ];
    const snap = new Map([['a', 58], ['b', 40]]);
    expect(monthlyResets(now, snap).map(c => [c.name, c.resets])).toEqual([['Caro', 5], ['Ana', 2]]);
  });
});

describe('ranking sizes', () => {
  it('lists the 15 best of all time and the 7 best of the month, players and guilds alike', async () => {
    const { RANKING_SIZE, MONTH_RANKING_SIZE } = await import('./queries');
    const now = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, name: `P${i}`, class: 'DW', level: 1, resets: 100 + i }));
    expect(monthlyResets(now, new Map()).length).toBe(7);
    expect([RANKING_SIZE, MONTH_RANKING_SIZE]).toEqual([15, 7]);
  });
});

describe('hero kills', () => {
  it('counts a kill as a hero\'s when the victim had an orange or red name (HeroState PlayerKillWarning and up)', async () => {
    const { isHeroKill } = await import('./queries');
    // HeroState: New 0, Hero 1, LightHero 2, Normal 3, PlayerKillWarning 4 (orange), PlayerKiller1stStage 5, PlayerKiller2ndStage 6 (red).
    expect([0, 1, 2, 3, 4, 5, 6].map(isHeroKill)).toEqual([false, false, false, false, true, true, true]);
  });
});
