import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { migrate } from '../../tools/sqliteMigrate';
import { openShopOrders } from './shopOrders';

const DAY = 86_400_000;
const open = () => {
  const db = new Database(':memory:');
  migrate(db, join(import.meta.dir, 'migrations'));
  return openShopOrders(db);
};
const order = (product: string) => ({ accountId: 'a1', characterId: 'c1', character: 'fonseca', product, param: '', method: 'mp', price: 5000 });

describe('the shop log', () => {
  test('lists the paid orders of the last month, newest first', () => {
    const o = open();
    const old = o.create(order('resets'), 0);
    o.markPaid(old, 'p0', 0);
    const recent = o.create(order('kundun'), 40 * DAY);
    o.markPaid(recent, 'p1', 40 * DAY);
    const newer = o.create(order('rename'), 41 * DAY);
    o.markPaid(newer, 'p2', 41 * DAY);
    o.create(order('level'), 41 * DAY); // never paid
    expect(o.recent(45 * DAY).map(r => r.id)).toEqual([newer, recent]);
  });

  test('drops orders a month old, but keeps master points (bought once) and paid ones not yet delivered', () => {
    const o = open();
    const delivered = o.create(order('resets'), 0);
    o.markPaid(delivered, 'p0', 0);
    o.markApplied(delivered, 0);
    const unpaid = o.create(order('kundun'), 0);
    const master = o.create(order('masterPoints'), 0);
    o.markPaid(master, 'p1', 0);
    o.markApplied(master, 0);
    const waiting = o.create(order('rename'), 0);
    o.markPaid(waiting, 'p2', 0);
    const young = o.create(order('level'), 20 * DAY);

    o.prune(31 * DAY);
    expect([delivered, unpaid, master, waiting, young].map(id => o.get(id) !== null)).toEqual([false, false, true, true, true]);
    expect(o.paidCount('c1', 'masterPoints')).toBe(1);
  });
});
