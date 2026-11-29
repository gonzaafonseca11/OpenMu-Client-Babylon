import type { MoveReqEntry } from '@/controllers/assets/mu';
import type { ExtraWarp } from '@/modules/servers/serverManifest';

/**
 * The file's rows with the world's `server.json` `warps` the file does not have (by index): under `after`, else last.
 * A `gm` row shows to a game master only; the server refuses it to anyone else (OpenMU `WarpInfo.IsWarpable`).
 */
export function withServerWarps(list: readonly MoveReqEntry[], warps: readonly ExtraWarp[], isGameMaster = false): MoveReqEntry[] {
  const rows = [...list];
  for (const w of warps) {
    if (list.some(e => e.index === w.index) || (w.gm && !isGameMaster)) continue;
    const row = { index: w.index, name: w.name, alias: w.name, reqLevel: w.level, reqMaxLevel: 0, zen: w.zen, gate: 0 };
    const at = rows.findIndex(e => e.index === w.after);
    rows.splice(at < 0 ? rows.length : at + 1, 0, row);
  }
  return rows;
}
