# queue

Mu Bardo: a cap on the players each game server takes, with a waiting list past it.

```
serverQueue.ts   ServerQueue (join / leave / status) and parseQueueCaps (QUEUE_CAPS)
```

## How it works
- `QUEUE_CAPS` (the installer's `MU_SERVER_QUEUE`) names each server's ports and its cap:
  `55901+55902=120,55903+55904=200`. Unset, everyone goes straight in, as before.
- `main.ts` asks `join` when a game socket opens. Under the cap (and with nobody waiting) it dials
  OpenMU as always; otherwise the socket waits, never reaching OpenMU, and gets a `C1 FC 00` frame
  with the players ahead and the estimated wait (`src/controllers/net/protocols/queueProtocol.ts`),
  again every 15 s and whenever its place changes.
- When a socket inside closes, `leave` lets the head of the line in: it gets `C1 FC 01` and is
  dialled. A waiting socket that closes gives up its place.
- The wait is the players ahead plus one, times the average time between the last 20 leavings
  (within 30 minutes). Before two have left there is no estimate and the client says so.
- A socket counts from the moment it reaches the game server, character select included, which is
  how OpenMU counts a player. Game masters wait like everyone else: the proxy only learns the account
  after the login, which needs the game server.

## Depends on / used by
- uses: `src/controllers/net/protocols/queueProtocol.ts`
- used by: `proxy/main.ts`; the client reads the frames in `src/modules/session/net.ts` and shows
  `versions/shared/ui/pages/server_select/QueueNotice.tsx`.
