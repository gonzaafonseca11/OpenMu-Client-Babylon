import { describe, expect, it } from 'vitest';
import { npcName } from './npcLog';

describe('the NPC log', () => {
  it('names the logged merchants in Spanish, with where they stand', () => {
    expect(npcName(600)).toBe('Mercader del Mar (Atlans)');
    expect(npcName(601)).toBe('Caballero Oscuro (Lost Tower)');
    expect(npcName(465)).toBe('Santa Claus (Devias)');
    expect(npcName(470)).toBe('Santa Village');
    expect(npcName(467)).toBe('Santa Village');
    expect(npcName(12)).toBe('NPC 12');
  });
});
