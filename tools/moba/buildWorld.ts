/**
 * Writes the MU Bardo MOBA's map files (ours) from its plan (`versions/shared/maps/moba/layout.ts`):
 * `public/game-assets/World91/` (attributes, tile mapping, objects, height, light) and the server's TerrainData
 * as hex, to load into OpenMU's `config."GameMapDefinition"` for map 90.
 *
 * Usage: bun run tools/moba/buildWorld.ts [--server <file.hex>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import sharp from 'sharp';
import { convertBux, encryptMapFile } from '../../src/controllers/terrain/mapFileEncryption';
import { MOBA_MAP, MOBA_OBJECT, MOBA_SLOT } from '../../versions/shared/maps/moba/spec';
import { ORIGIN, SIZE, tileAt, type Tile } from '../../versions/shared/maps/moba/layout';

const N = 256;
const OUT = `public/game-assets/World${MOBA_MAP + 1}`;
const SAFE = 0x01;
const NO_MOVE = 0x04;

/** The plan's tile at a world tile; the world outside the play square is wall. */
const at = (x: number, y: number): Tile => tileAt(x - ORIGIN, y - ORIGIN);

const SLOT: Record<Tile, number> = {
  void: MOBA_SLOT.rock, wall: MOBA_SLOT.rock, jungle: MOBA_SLOT.grass, lane: MOBA_SLOT.dirt,
  river: MOBA_SLOT.water, pit: MOBA_SLOT.stone, blueBase: MOBA_SLOT.floor, redBase: MOBA_SLOT.floor,
};
/** Height bytes (x 1.5 cm): the river and the pits a little below the ground. */
const HEIGHT: Record<Tile, number> = { void: 100, wall: 100, jungle: 100, lane: 100, river: 94, pit: 97, blueBase: 101, redBase: 101 };
/** The baked light, 0-255: the open lanes and bases brightest, the rock darkest. */
const LIGHT: Record<Tile, number> = { void: 70, wall: 150, jungle: 205, lane: 225, river: 200, pit: 190, blueBase: 235, redBase: 235 };

const hash = (u: number, v: number) => (Math.imul(u + 17, 73856093) ^ Math.imul(v + 31, 19349663)) >>> 0;

function sealed(plain: Uint8Array): Uint8Array {
  const out = new Uint8Array(plain.length);
  encryptMapFile(out, plain, plain.length);
  return out;
}

function attributes(): Uint8Array {
  const a = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const t = at(x, y);
      a[y * N + x] = t === 'wall' || t === 'void' ? NO_MOVE : t === 'blueBase' || t === 'redBase' ? SAFE : 0;
    }
  }
  return a;
}

function attFile(attrs: Uint8Array): Uint8Array {
  const plain = new Uint8Array(4 + N * N);
  plain.set([0, MOBA_MAP, 255, 255]);
  plain.set(attrs, 4);
  convertBux(plain, plain.length);
  return sealed(plain);
}

function mapFile(): Uint8Array {
  const plain = new Uint8Array(2 + 3 * N * N);
  plain.set([0, MOBA_MAP]);
  for (let i = 0; i < N * N; i++) {
    plain[2 + i] = SLOT[at(i % N, Math.floor(i / N))];
    plain[2 + N * N + i] = 255;
  }
  return sealed(plain);
}

type Placed = { id: number; x: number; y: number; z: number; rot: number; scale: number };

/** Trees on the rock and along the wall, a stone now and then: deterministic, so a rebuild changes nothing. */
function objects(): Placed[] {
  const out: Placed[] = [];
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE; u++) {
      if (tileAt(u, v) !== 'wall') continue;
      const h = hash(u, v);
      const edge = u < 3 || v < 3 || u > SIZE - 4 || v > SIZE - 4;
      if (h % (edge ? 4 : 3) !== 0) continue;
      const stone = !edge && h % 7 === 0;
      out.push({
        id: stone ? MOBA_OBJECT.stone + (h % 5) : MOBA_OBJECT.tree + (h % 6),
        x: (ORIGIN + u + 0.5) * 100,
        y: (ORIGIN + v + 0.5) * 100,
        z: HEIGHT.wall * 1.5,
        rot: h % 360,
        scale: 0.85 + ((h >>> 8) % 40) / 100,
      });
    }
  }
  return out;
}

function objFile(list: Placed[]): Uint8Array {
  const plain = new Uint8Array(4 + list.length * 30);
  const dv = new DataView(plain.buffer);
  plain.set([0, MOBA_MAP]);
  dv.setInt16(2, list.length, true);
  list.forEach((o, i) => {
    const p = 4 + i * 30;
    dv.setInt16(p, o.id, true);
    [o.x, o.y, o.z, 0, 0, o.rot, o.scale].forEach((f, k) => dv.setFloat32(p + 2 + k * 4, f, true));
  });
  return sealed(plain);
}

function heightFile(): Uint8Array {
  // The 8-bit height bitmap: a shipped file's 1084-byte header (tag, BMP headers, grey palette), then a byte a tile.
  const header = new Uint8Array(readFileSync('public/game-assets/World1/TerrainHeight.OZB')).subarray(0, 1084);
  const out = new Uint8Array(1084 + N * N);
  out.set(header);
  for (let i = 0; i < N * N; i++) out[1084 + i] = HEIGHT[at(i % N, Math.floor(i / N))];
  return out;
}

async function lightFiles(): Promise<{ jpg: Uint8Array; ozj: Uint8Array }> {
  const px = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    const l = LIGHT[at(i % N, Math.floor(i / N))];
    px[i * 3] = l;
    px[i * 3 + 1] = l;
    px[i * 3 + 2] = l;
  }
  // A soft edge between kinds, as a baked light has; the original reads it bottom-up (row 0 is the last line).
  const jpg = new Uint8Array(await sharp(px, { raw: { width: N, height: N, channels: 3 } }).flip().blur(1.2).jpeg({ quality: 92 }).toBuffer());
  // An OZJ is the JPEG behind a copy of its own first 24 bytes.
  const ozj = new Uint8Array(24 + jpg.length);
  ozj.set(jpg.subarray(0, 24));
  ozj.set(jpg, 24);
  return { jpg, ozj };
}

/** OpenMU's TerrainData: 0x00 0xFF 0xFF, then a byte a tile. */
export function serverTerrain(attrs: Uint8Array): Uint8Array {
  const out = new Uint8Array(3 + N * N);
  out.set([0, 255, 255]);
  out.set(attrs, 3);
  return out;
}

if (import.meta.main) {
  mkdirSync(OUT, { recursive: true });
  const attrs = attributes();
  const list = objects();
  const { jpg, ozj } = await lightFiles();
  writeFileSync(`${OUT}/EncTerrain${MOBA_MAP + 1}.att`, attFile(attrs));
  writeFileSync(`${OUT}/EncTerrain${MOBA_MAP + 1}.map`, mapFile());
  writeFileSync(`${OUT}/EncTerrain${MOBA_MAP + 1}.obj`, objFile(list));
  writeFileSync(`${OUT}/TerrainHeight.OZB`, heightFile());
  writeFileSync(`${OUT}/TerrainLight.OZJ`, ozj);
  writeFileSync(`${OUT}/TerrainLight.jpg`, jpg);
  const server = process.argv.indexOf('--server');
  if (server > 0) writeFileSync(process.argv[server + 1], Buffer.from(serverTerrain(attrs)).toString('hex'));
  console.log(`World${MOBA_MAP + 1}: ${list.length} objects written to ${OUT}`);
}
