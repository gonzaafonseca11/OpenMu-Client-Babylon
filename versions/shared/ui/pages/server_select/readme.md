# server_select

The server list page (`index.tsx`): world groups, their channels and load, and the notices over it.

## Server queue (Mu Bardo)
`QueueNotice.tsx` shows over the list while the chosen game server is full: the players ahead, the
estimated wait (`queueWait.ts`) and a button that leaves the line (`Session.leaveServerQueue`). It reads
`Session.serverQueue`, set from the proxy's `C1 FC` frames (`proxy/queue/readme.md`).
