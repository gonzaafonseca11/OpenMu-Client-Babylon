import { describe, expect, it } from 'vitest';
import { QueueSub, decodeQueueFrame, encodeQueueAdmitted, encodeQueueWaiting, isQueueFrame } from './queueProtocol';

describe('the server queue frames (C1 FC)', () => {
  it('carry the place in line and the estimated wait', () => {
    const frame = encodeQueueWaiting({ ahead: 300, etaSeconds: 754 });
    expect([...frame]).toEqual([0xc1, 8, 0xfc, QueueSub.Waiting, 1, 44, 2, 242]);
    expect(decodeQueueFrame(frame)).toEqual({ sub: QueueSub.Waiting, ahead: 300, etaSeconds: 754 });
  });

  it('say an unknown wait as null and cap what does not fit', () => {
    expect(decodeQueueFrame(encodeQueueWaiting({ ahead: 2, etaSeconds: null }))).toEqual({ sub: QueueSub.Waiting, ahead: 2, etaSeconds: null });
    expect(decodeQueueFrame(encodeQueueWaiting({ ahead: 99999, etaSeconds: 999999 }))).toEqual({ sub: QueueSub.Waiting, ahead: 65535, etaSeconds: 65534 });
  });

  it('say when the player is let in, and refuse anything else', () => {
    expect(decodeQueueFrame(encodeQueueAdmitted())).toEqual({ sub: QueueSub.Admitted });
    expect(isQueueFrame(new Uint8Array([0xc1, 4, 0xfb, 0]))).toBe(false);
    expect(decodeQueueFrame(new Uint8Array([0xc1, 5, 0xfc, 0, 1]))).toBeNull();
  });
});
