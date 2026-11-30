/**
 * A cap on the players a game server takes, with a waiting list (Mu Bardo, `QUEUE_CAPS`). A group is
 * the ports of one server; a socket past its cap waits in order and is let in when one inside leaves.
 * The wait is estimated from how fast players have been leaving. Engine-free, so the tests drive it.
 */

export type QueueGroup = { ports: number[]; cap: number };

/** `55901+55902=120,55903=200`: each server's ports and its cap. Malformed entries are dropped. */
export function parseQueueCaps(spec: string): QueueGroup[] {
  return spec.split(',').flatMap(entry => {
    const [ports, cap] = entry.trim().split('=');
    const list = (ports ?? '').split('+').map(Number);
    const max = Number(cap);
    const valid = list.length > 0 && list.every(p => Number.isInteger(p) && p > 0 && p <= 65535);
    return valid && Number.isInteger(max) && max > 0 ? [{ ports: list, cap: max }] : [];
  });
}

/** Leavings kept for the estimate, and how old one may be before it no longer counts. */
const RATE_SAMPLES = 20;
const RATE_WINDOW_MS = 30 * 60_000;

type Group<T> = QueueGroup & { inside: Set<T>; waiting: T[]; leftAt: number[] };

export type QueueStatus = { ahead: number; etaSeconds: number | null };

export class ServerQueue<T> {
  readonly #groups: Group<T>[];
  readonly #byPeer = new Map<T, Group<T>>();
  readonly #now: () => number;

  constructor(groups: QueueGroup[], now: () => number = Date.now) {
    this.#groups = groups.map(g => ({ ...g, inside: new Set<T>(), waiting: [], leftAt: [] }));
    this.#now = now;
  }

  get enabled(): boolean {
    return this.#groups.length > 0;
  }

  /** A socket for `port`: in now, or at the end of the waiting list. */
  join(port: number, peer: T): 'admit' | 'queued' {
    const group = this.#groups.find(g => g.ports.includes(port));
    if (!group) return 'admit';
    this.#byPeer.set(peer, group);
    if (group.waiting.length === 0 && group.inside.size < group.cap) {
      group.inside.add(peer);
      return 'admit';
    }
    group.waiting.push(peer);
    return 'queued';
  }

  /** A socket closed: whoever it let in, and the waiting ones whose place changed. */
  leave(peer: T): { admitted: T[]; moved: T[] } {
    const group = this.#byPeer.get(peer);
    this.#byPeer.delete(peer);
    if (!group) return { admitted: [], moved: [] };

    const at = group.waiting.indexOf(peer);
    if (at >= 0) {
      group.waiting.splice(at, 1);
      return { admitted: [], moved: group.waiting.slice(at) };
    }

    group.inside.delete(peer);
    const now = this.#now();
    group.leftAt.push(now);
    group.leftAt = group.leftAt.filter(t => now - t <= RATE_WINDOW_MS).slice(-RATE_SAMPLES);

    const admitted: T[] = [];
    while (group.waiting.length > 0 && group.inside.size < group.cap) {
      const next = group.waiting.shift() as T;
      group.inside.add(next);
      admitted.push(next);
    }
    return { admitted, moved: admitted.length ? [...group.waiting] : [] };
  }

  /** A waiting socket's place and estimated wait; null when it is not waiting. */
  status(peer: T): QueueStatus | null {
    const group = this.#byPeer.get(peer);
    const ahead = group ? group.waiting.indexOf(peer) : -1;
    if (!group || ahead < 0) return null;
    const left = group.leftAt;
    const span = left.length >= 2 ? left[left.length - 1] - left[0] : 0;
    const msPerLeave = span > 0 ? span / (left.length - 1) : null;
    return { ahead, etaSeconds: msPerLeave === null ? null : Math.round(((ahead + 1) * msPerLeave) / 1000) };
  }

  /** Every waiting socket, for the periodic refresh of their estimate. */
  allWaiting(): T[] {
    return this.#groups.flatMap(g => g.waiting);
  }

  counts(): { ports: number[]; cap: number; inside: number; waiting: number }[] {
    return this.#groups.map(g => ({ ports: g.ports, cap: g.cap, inside: g.inside.size, waiting: g.waiting.length }));
  }
}
