import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { tickedLayer, type TailStrip } from './ticked';

vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>;
  g.location ??= { href: 'http://localhost/', search: '', hostname: 'localhost', protocol: 'http:' };
});

let engine: NullEngine;
let scene: Scene;
beforeAll(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterAll(() => {
  tickedLayer.reset?.();
  scene.dispose();
  engine.dispose();
});

// Gigantic Storm's rings and energy are BITMAP_MAGIC effects in the original, so `Effects[MAX_EFFECTS]` bounds them
// (ZzzEffect.cpp:336). Uncapped, a fast caster's overlapping storms grew the decal pool into the thousands (ZeRo, a MG).
describe('ticked decals', () => {
  it('draws no new decal past the effect cap, and draws again once one is let go', async () => {
    const { Ecs } = await import('../../ecs/current');
    const { TerrainDecal } = await import('./moveTargetEffect');
    const { MAX_EFFECTS } = await import('./model');
    Ecs.world = { scene, mapParent: null, getTerrainHeight: () => 0 } as never;
    const draw = vi.spyOn(TerrainDecal.prototype, 'draw').mockImplementation(() => {});
    const storm = (n: number) => tickedLayer.spawn(scene, new Vector3(), { tick: fx => (fx.decal('Effect/Magic_Ground2.OZJ', [1, 1, 1], 0, 0, 1, 0), n-- > 0) });
    const first = storm(1);
    for (let i = 1; i < MAX_EFFECTS; i++) storm(100);
    expect(draw).toHaveBeenCalledTimes(MAX_EFFECTS);
    storm(0);
    expect(draw).toHaveBeenCalledTimes(MAX_EFFECTS);
    // The first ends on its next tick and lets its decal go; a new storm takes it.
    tickedLayer.update?.(0, 0.05);
    draw.mockClear();
    storm(100);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(first.alive).toBe(false);
    draw.mockRestore();
    tickedLayer.reset?.();
    Ecs.world = null;
  });
});

// A ticked sprite is one of the original's particles and sprites; the cards' MAX_CARDS bounds them as it bounds
// spawnCard. Uncapped, every overlapping skill's sparks kept a card each (1100+ seen with 20 targets).
describe('ticked sprites', () => {
  it('shows no new sprite past the card cap', async () => {
    const { MAX_CARDS } = await import('./cards');
    const shown = () => scene.meshes.filter(m => m.name.startsWith('fxCard') && m.isEnabled()).length;
    const before = shown();
    for (let i = 0; i < MAX_CARDS / 100 + 2; i++) {
      tickedLayer.spawn(scene, new Vector3(), { tick: fx => { for (let k = 0; k < 100; k++) fx.sprite('Effect/flare01.OZJ', [1, 1, 1], k, 0, 0, 1, 1, 0); return true; } });
    }
    expect(shown() - before).toBe(MAX_CARDS);
    tickedLayer.reset?.();
  });
});

describe('ticked strips', () => {
  it('maxSegment: a segment whose tail centres lie further apart is not drawn (RenderJoints, ZzzEffectJoint.cpp:7071-7075)', () => {
    let strip: TailStrip | null = null;
    tickedLayer.spawn(scene, Vector3.Zero(), {
      tick(fx) {
        strip ??= fx.strip({ texture: 'Effect/ground_wind.OZJ', maxTails: 4, faces: 'flat', maxSegment: 0.6 });
        // Newest first: 1.3 -> 1.0 is 0.3 apart, 1.0 -> 0 is 1.0.
        for (const x of [0, 1, 1.3]) strip.push(x, 0, 0, 0.1, 0, 0);
        return false;
      },
    });
    const positions = (strip as unknown as { batch: { mesh: Mesh } }).batch.mesh.getVerticesData('position') ?? [];
    const y = (vertex: number): number => positions[vertex * 3 + 1];
    // Four corners a segment: the first drawn on the ground, the second parked out of sight (-1000).
    expect([0, 1, 2, 3].map(y)).toEqual([0, 0, 0, 0]);
    expect([4, 5, 6, 7].map(y)).toEqual([-1000, -1000, -1000, -1000]);
  });
});
