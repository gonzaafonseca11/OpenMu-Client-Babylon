import { describe, expect, it } from 'vitest';
import { ServerQueue, parseQueueCaps } from './serverQueue';

describe('parseQueueCaps', () => {
  it('reads ports=cap groups and drops malformed ones', () => {
    expect(parseQueueCaps('55901+55902=120, 55903=200,bad,55905+x=3,55907=0')).toEqual([
      { ports: [55901, 55902], cap: 120 },
      { ports: [55903], cap: 200 },
    ]);
    expect(parseQueueCaps('')).toEqual([]);
  });
});

describe('the server queue', () => {
  const make = (cap = 2) => {
    let now = 0;
    const queue = new ServerQueue<string>(parseQueueCaps(`55901+55902=${cap}`), () => now);
    return { queue, at: (ms: number) => (now = ms) };
  };

  it('admits anyone on a port with no cap', () => {
    const { queue } = make();
    expect(queue.join(44405, 'a')).toBe('admit');
    expect(queue.join(55903, 'b')).toBe('admit');
  });

  it('admits up to the cap across the group\'s ports, then queues in order', () => {
    const { queue } = make();
    expect(queue.join(55901, 'a')).toBe('admit');
    expect(queue.join(55902, 'b')).toBe('admit');
    expect(queue.join(55901, 'c')).toBe('queued');
    expect(queue.join(55901, 'd')).toBe('queued');
    expect(queue.status('c')?.ahead).toBe(0);
    expect(queue.status('d')?.ahead).toBe(1);
    expect(queue.status('a')).toBeNull();
  });

  it('lets the head in when a player leaves, and moves the rest up', () => {
    const { queue } = make();
    for (const p of ['a', 'b', 'c', 'd']) queue.join(55901, p);
    expect(queue.leave('a')).toEqual({ admitted: ['c'], moved: ['d'] });
    expect(queue.status('d')?.ahead).toBe(0);
    expect(queue.join(55901, 'e')).toBe('queued');
  });

  it('drops a waiting player who gives up, and the ones behind move up', () => {
    const { queue } = make();
    for (const p of ['a', 'b', 'c', 'd']) queue.join(55901, p);
    expect(queue.leave('c')).toEqual({ admitted: [], moved: ['d'] });
    expect(queue.status('d')?.ahead).toBe(0);
    expect(queue.leave('zzz')).toEqual({ admitted: [], moved: [] });
  });

  it('estimates the wait from how fast players have been leaving, unknown before two leave', () => {
    const { queue, at } = make(3);
    for (const p of ['a', 'b', 'c', 'w1', 'w2', 'w3', 'w4']) queue.join(55901, p);
    expect(queue.status('w2')?.etaSeconds).toBeNull();
    at(0);
    queue.leave('a'); // w1 in
    at(60_000);
    queue.leave('b'); // w2 in: one leaves a minute
    expect(queue.status('w3')?.ahead).toBe(0);
    expect(queue.status('w3')?.etaSeconds).toBe(60);
    expect(queue.status('w4')?.etaSeconds).toBe(120);
  });

  it('counts a group\'s players and waiting list for the log', () => {
    const { queue } = make();
    for (const p of ['a', 'b', 'c']) queue.join(55901, p);
    expect(queue.counts()).toEqual([{ ports: [55901, 55902], cap: 2, inside: 2, waiting: 1 }]);
  });
});
