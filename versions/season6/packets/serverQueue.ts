/**
 * C1 FC - the ws proxy's server queue (Mu Bardo, `proxy/queue`): the chosen game server is full and
 * this socket waits in line (players ahead, estimated wait), or it was just let in. OpenMU has no such
 * packet; `controllers/net/protocols/queueProtocol.ts` reads the body.
 */
export class ServerQueuePacket {
  buffer!: DataView;
  static readonly Name = 'ServerQueue';
  static readonly HeaderType = 'C1Header';
  static readonly HeaderCode = 0xc1;
  static readonly Direction = 'ServerToClient';
  static readonly SentWhen = 'The game server the player chose is full, every 15 s while waiting, and when the player is let in.';
  static readonly CausedReaction = 'The server list shows the place in line and the wait, or the login opens.';
  static readonly Length = undefined;
  static readonly LengthSize = 1;
  static readonly DataOffset = 2;
  static readonly Code = 0xfc;

  constructor(buffer?: DataView) {
    if (buffer) this.buffer = buffer;
  }

  /** The whole frame, header included, for `decodeQueueFrame`. */
  get bytes(): Uint8Array {
    return new Uint8Array(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength);
  }
}
