import { describe, expect, it } from 'vitest';
import { queueWait } from './queueWait';

describe('the server queue wait', () => {
  it('is unknown until the proxy has an estimate', () => {
    expect(queueWait(null)).toEqual({ kind: 'unknown' });
  });

  it('says under a minute, then whole minutes rounded up', () => {
    expect(queueWait(0)).toEqual({ kind: 'underMinute' });
    expect(queueWait(59)).toEqual({ kind: 'underMinute' });
    expect(queueWait(60)).toEqual({ kind: 'minutes', minutes: 1 });
    expect(queueWait(61)).toEqual({ kind: 'minutes', minutes: 2 });
  });
});
