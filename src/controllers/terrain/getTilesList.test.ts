import { describe, expect, it } from 'vitest';
import { tileFile } from './getTilesList';

describe('tileFile', () => {
  it("reads a tile from the world's folder, or from the folder its name gives", () => {
    expect(tileFile(1, 'TileGrass01')).toBe('World1/TileGrass01.OZJ');
    expect(tileFile(1, 'World5/TileGrass01')).toBe('World5/TileGrass01.OZJ');
  });
});
