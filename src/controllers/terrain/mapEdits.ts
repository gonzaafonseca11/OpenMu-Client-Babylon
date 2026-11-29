import type { ENUM_WORLD } from '@/core/types';
import { maps } from '../maps';
import { TERRAIN_SIZE } from './consts';
import type { MapObjectRecord } from './objectRecords';

/** A rectangle of tiles. */
export type TileRect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

/** A change a map makes to its shipped files where the world asks for it (ours). */
export type MapEdit = {
  /** The shipped `.obj` records left out. */
  readonly drop: (record: MapObjectRecord) => boolean;
  /** Records placed besides, in `.obj` units. */
  readonly add: readonly MapObjectRecord[];
  /** Tile flags (`TWFlags`) set or cleared, in order. */
  readonly flags: readonly (TileRect & { readonly flags: number; readonly set: boolean })[];
  /** Tiles drawn with one texture slot and no blend. */
  readonly floor: readonly (TileRect & { readonly tile: number })[];
};

type Ground = { attributes: Uint16Array; layer1: Uint8Array; layer2: Uint8Array; alpha: Uint8Array };

/** The edit a world asks of this map now (`MapTerrain.edit`), or null. */
export function mapEditFor(map: ENUM_WORLD): MapEdit | null {
  return maps.layerFor(map)?.terrain?.edit?.() ?? null;
}

function eachTile(r: TileRect, fn: (i: number) => void): void {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) fn(y * TERRAIN_SIZE + x);
}

/** Writes the edit's flags and floor into the parsed ground, before anything is built from it. */
export function editTerrain(edit: MapEdit, ground: Ground): void {
  for (const f of edit.flags) eachTile(f, i => (ground.attributes[i] = f.set ? ground.attributes[i] | f.flags : ground.attributes[i] & ~f.flags));
  for (const f of edit.floor) {
    eachTile(f, i => {
      ground.layer1[i] = f.tile;
      ground.layer2[i] = 255;
      ground.alpha[i] = 0;
    });
  }
}

/** The objects with the edit's drops out and its adds in. */
export function editObjects(edit: MapEdit, objects: readonly MapObjectRecord[]): MapObjectRecord[] {
  return [...objects.filter(o => !edit.drop(o)), ...edit.add];
}
