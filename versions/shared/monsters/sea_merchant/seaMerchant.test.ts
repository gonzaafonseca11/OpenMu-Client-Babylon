import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.location ??= { href: 'http://localhost/', search: '', hostname: 'localhost', protocol: 'http:' };
});

const seaMerchant = (await import('./index')).default;
const vepar = (await import('../vepar/index')).default;
const { isNpcOrTrapType } = await import('@/ecs/systems/attackSystem');

// Ours: Mu Bardo's merchant in Atlans (OpenMU NPC 600), drawn as the Atlans fish-man.
describe('the Sea Merchant', () => {
  it('is NPC 600, talked to rather than attacked', () => {
    expect(seaMerchant.Numb).toBe(600);
    expect(isNpcOrTrapType(600)).toBe(true);
  });

  it('wears the Vepar model', () => {
    expect(seaMerchant.model).toEqual(vepar.model);
  });
});
