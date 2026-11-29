import type { ENUM_WORLD } from '@/core/types';
import { maps } from '../maps';
import type { MapObjectRecord } from './objectRecords';

/** A change a map makes to its shipped files where the world asks for it (ours): objects out and in, tile flags cleared. */
export type MapEdit = {
  /** The shipped `.obj` records left out. */
  readonly drop: (record: MapObjectRecord) => boolean;
  /** Records placed besides, in `.obj` units. */
  readonly add: readonly MapObjectRecord[];
  /** Tile rectangles whose flags are cleared (`TWFlags`). */
  readonly clear: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly flags: number }[];
};

type SetFlags = (x: number, y: number, w: number, h: number, flag: number, set: boolean) => void;

/** The edit a world asks of this map now (`MapTerrain.edit`), or null. */
export function mapEditFor(map: ENUM_WORLD): MapEdit | null {
  return maps.layerFor(map)?.terrain?.edit?.() ?? null;
}

/** Clears the edit's tiles and returns the objects with its drops out and its adds in. */
export function applyMapEdit(edit: MapEdit, objects: readonly MapObjectRecord[], setFlags: SetFlags): MapObjectRecord[] {
  for (const c of edit.clear) setFlags(c.x, c.y, c.w, c.h, c.flags, false);
  return [...objects.filter(o => !edit.drop(o)), ...edit.add];
}
