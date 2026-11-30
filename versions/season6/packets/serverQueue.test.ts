import { describe, expect, it } from 'vitest';
import { QueueSub, decodeQueueFrame, encodeQueueWaiting } from '@/controllers/net/protocols/queueProtocol';
import { ServerQueuePacket } from './serverQueue';

describe('ServerQueuePacket', () => {
  it('hands the whole frame to the queue protocol', () => {
    const frame = encodeQueueWaiting({ ahead: 3, etaSeconds: 90 });
    const packet = new ServerQueuePacket(new DataView(frame.buffer, frame.byteOffset, frame.byteLength));
    expect(decodeQueueFrame(packet.bytes)).toEqual({ sub: QueueSub.Waiting, ahead: 3, etaSeconds: 90 });
  });

  it('keeps the shape the dispatcher resolves by', () => {
    expect([ServerQueuePacket.Code, ServerQueuePacket.HeaderCode, ServerQueuePacket.Length, ServerQueuePacket.Name]).toEqual([0xfc, 0xc1, undefined, 'ServerQueue']);
  });
});
