import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.location ??= { href: 'http://localhost/', search: '', hostname: 'localhost', protocol: 'http:' };
});

const merchant = (await import('./index')).default;
const deathKnight = (await import('../death_knight/index')).default;
const { isNpcOrTrapType } = await import('@/ecs/systems/attackSystem');

// Ours: Mu Bardo's merchant in Lost Tower (OpenMU NPC 601), drawn as the Death Knight.
describe('the Dark Knight Merchant', () => {
  it('is NPC 601, talked to rather than attacked', () => {
    expect(merchant.Numb).toBe(601);
    expect(isNpcOrTrapType(601)).toBe(true);
  });

  it('wears the Death Knight model', () => {
    expect(merchant.model).toEqual(deathKnight.model);
  });
});
