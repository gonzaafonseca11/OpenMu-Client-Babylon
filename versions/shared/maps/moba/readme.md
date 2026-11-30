# moba

The MU Bardo MOBA (ours): map 90 (`WD_90MOBA`, `World91`), a map the original never had. Two bases in opposite
corners, three lanes, a river on the other diagonal with a boss pit at each end, and four jungles walled in by rock.

## Public API
- `mobaLayer` (`index.ts`): the map entry; `tiles` borrows Noria's grass and Lorencia's tiles by folder.
- `tileAt(u, v)`, `worldTile`, `ORIGIN`, `SIZE`, `SPAWNS`, `PITS` (`layout.ts`): the plan, plain data.
- `MOBA_MAP`, `MOBA_TILES`, `MOBA_SLOT`, `MOBA_OBJECT` (`spec.ts`).

## How it works
- `layout.ts` is the single plan. `tools/moba/buildWorld.ts` writes `public/game-assets/World91/` from it
  (attributes, tile mapping, objects, height, light) and the server's TerrainData, so client and server agree.
- The play square is 120 tiles from (68, 68); the world around it is wall. It is point-symmetric and mirrored
  across the river: both teams get the same map.
- `create.ts` binds the object types to Lorencia's models (`Object1/Tree01-06`, `Stone01-05`); the map has no
  object folder of its own.

## Change it
- the plan: `layout.ts` (and its test), then `bun run tools/moba/buildWorld.ts --server <file.hex>`; load the hex
  into OpenMU's map 90 TerrainData.

## Tests
- `layout.test.ts`: the wall around the square, a base in each corner, three walkable lanes, the river and both
  pits, the same map for both teams, every walkable tile reachable from a base, rock in every jungle.
