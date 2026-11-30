/** Mu Bardo: how the server queue's estimated wait is said: unknown, under a minute, or whole minutes rounded up. */
export type QueueWait = { kind: 'unknown' } | { kind: 'underMinute' } | { kind: 'minutes'; minutes: number };

export function queueWait(etaSeconds: number | null): QueueWait {
  if (etaSeconds === null) return { kind: 'unknown' };
  if (etaSeconds < 60) return { kind: 'underMinute' };
  return { kind: 'minutes', minutes: Math.ceil(etaSeconds / 60) };
}
