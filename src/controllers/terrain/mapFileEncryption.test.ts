import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decryptMapFile, encryptMapFile } from './mapFileEncryption';

// A map file we write (the MU Bardo MOBA's, tools/moba) must read back through the original's MapFileDecrypt.
describe('encryptMapFile', () => {
  it('is undone by decryptMapFile', () => {
    const plain = Uint8Array.from({ length: 1000 }, (_, i) => (i * 37 + 11) & 0xff);
    const sealed = new Uint8Array(plain.length);
    encryptMapFile(sealed, plain, plain.length);
    const back = new Uint8Array(plain.length);
    decryptMapFile(back, sealed, sealed.length);
    expect(back).toEqual(plain);
  });

  it.skipIf(!existsSync('Data/World1/EncTerrain1.map'))('writes back a shipped file byte for byte', () => {
    const shipped = new Uint8Array(readFileSync('Data/World1/EncTerrain1.map'));
    const plain = new Uint8Array(shipped.length);
    decryptMapFile(plain, shipped, shipped.length);
    const again = new Uint8Array(shipped.length);
    encryptMapFile(again, plain, plain.length);
    expect(again).toEqual(shipped);
  });
});
