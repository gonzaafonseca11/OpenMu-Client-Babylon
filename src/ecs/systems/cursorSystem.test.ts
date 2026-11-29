import { describe, expect, it, vi } from 'vitest';
import type { Entity, World } from '../world';

vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.location ??= { href: 'http://localhost/', search: '', hostname: 'localhost', protocol: 'http:' };
});

const { targetHover } = await import('./cursorSystem');

const world = {
  playerEntity: { attributeSystem: { isAboveZero: () => false } },
  getTerrainFlag: () => 0,
} as unknown as World;

const player = { netId: 7, playerAnimation: {}, transform: { pos: { x: 10, z: 10 } } } as unknown as Entity;
const monster = { netId: 8, npcType: 0, transform: { pos: { x: 10, z: 10 } } } as unknown as Entity;

// The attack cursor over a player follows CheckAttack, as the click does: Ctrl held (or a duel, an outlaw) makes
// him fair game, and the original shows CURSOR_ATTACK over him then (ZzzInterface.cpp, SelectedCharacter).
describe('targetHover', () => {
  it('shows the attack cursor over a player only while Ctrl makes him a target', () => {
    expect(targetHover(world, player, false)).toBeNull();
    expect(targetHover(world, player, true)).toBe('attack');
  });

  it('keeps the attack cursor over a monster, Ctrl or not', () => {
    expect(targetHover(world, monster, false)).toBe('attack');
    expect(targetHover(world, monster, true)).toBe('attack');
  });

  it('shows no attack cursor over a player in the safe zone, even with Ctrl', () => {
    const safe = { ...world, getTerrainFlag: () => 1 } as unknown as World;
    expect(targetHover(safe, player, true)).toBeNull();
  });
});
