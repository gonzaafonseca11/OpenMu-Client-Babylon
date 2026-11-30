/**
 * The server queue's wire format (Mu Bardo, `proxy/queue`): `C1 len FC sub ...`, proxy -> client only,
 * plain like the band and ping relays. Waiting carries the players ahead and the estimated wait in
 * seconds (u16 big-endian each, 0xFFFF = unknown); Admitted says the game server is being dialled.
 * Engine-free: the proxy, the client and the tests all import this.
 */

const QUEUE_CODE = 0xfc;
const UNKNOWN = 0xffff;

export const QueueSub = {
  Waiting: 0x00,
  Admitted: 0x01,
} as const;

export type QueueMessage =
  | { sub: typeof QueueSub.Waiting; ahead: number; etaSeconds: number | null }
  | { sub: typeof QueueSub.Admitted };

const u16 = (value: number): [number, number] => [(value >>> 8) & 0xff, value & 0xff];

export function encodeQueueWaiting(status: { ahead: number; etaSeconds: number | null }): Uint8Array {
  const ahead = Math.min(UNKNOWN, Math.max(0, Math.round(status.ahead)));
  const eta = status.etaSeconds === null ? UNKNOWN : Math.min(UNKNOWN - 1, Math.max(0, Math.round(status.etaSeconds)));
  return new Uint8Array([0xc1, 8, QUEUE_CODE, QueueSub.Waiting, ...u16(ahead), ...u16(eta)]);
}

export function encodeQueueAdmitted(): Uint8Array {
  return new Uint8Array([0xc1, 4, QUEUE_CODE, QueueSub.Admitted]);
}

export function isQueueFrame(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xc1 && bytes[2] === QUEUE_CODE;
}

/** The client's read of a queue frame. Null is malformed. */
export function decodeQueueFrame(bytes: Uint8Array): QueueMessage | null {
  if (!isQueueFrame(bytes) || bytes[1] !== bytes.length) return null;
  if (bytes[3] === QueueSub.Admitted && bytes.length === 4) return { sub: QueueSub.Admitted };
  if (bytes[3] === QueueSub.Waiting && bytes.length === 8) {
    const eta = (bytes[6] << 8) | bytes[7];
    return { sub: QueueSub.Waiting, ahead: (bytes[4] << 8) | bytes[5], etaSeconds: eta === UNKNOWN ? null : eta };
  }
  return null;
}
