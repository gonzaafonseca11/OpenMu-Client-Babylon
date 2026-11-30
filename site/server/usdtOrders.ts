import type { Database } from 'bun:sqlite';
import type { Order } from './usdt';

/** USDT orders in the site's SQLite file (migrations/005_usdt.sql). */
export function openUsdtOrders(db: Database) {
  const latest = db.query<{ id: number; micro: number; created_at: number }, [string, number]>(
    'SELECT id, micro, created_at FROM usdt_orders WHERE account_id = ? AND shop_order IS NULL AND txid IS NULL AND created_at > ? ORDER BY id DESC LIMIT 1'
  );
  const latestFor = db.query<{ id: number; micro: number; created_at: number }, [number, number]>(
    'SELECT id, micro, created_at FROM usdt_orders WHERE shop_order = ? AND txid IS NULL AND created_at > ? ORDER BY id DESC LIMIT 1'
  );
  const open = db.query<{ id: number; account_id: string; micro: number; created_at: number; shop_order: number | null }, [number]>(
    'SELECT id, account_id, micro, created_at, shop_order FROM usdt_orders WHERE txid IS NULL AND created_at > ? ORDER BY id'
  );
  const insert = db.query<{ id: number }, [string, number, number, number | null]>('INSERT INTO usdt_orders (account_id, micro, created_at, shop_order) VALUES (?, ?, ?, ?) RETURNING id');
  const used = db.query<{ txid: string }, []>('SELECT txid FROM usdt_orders WHERE txid IS NOT NULL');
  const pay = db.query<unknown, [string, number, number]>('UPDATE usdt_orders SET txid = ?, paid_at = ? WHERE id = ? AND txid IS NULL');

  return {
    /** The account's newest unpaid VIP order made after `since`. */
    current: (accountId: string, since: number): Order | null => {
      const r = latest.get(accountId, since);
      return r ? { id: r.id, micro: r.micro, createdAt: r.created_at } : null;
    },
    /** The newest unpaid USDT order for a shop order, made after `since`. */
    forShop: (shopOrder: number, since: number): Order | null => {
      const r = latestFor.get(shopOrder, since);
      return r ? { id: r.id, micro: r.micro, createdAt: r.created_at } : null;
    },
    /** Every unpaid order made after `since`, with its account and shop order (null: a VIP month). */
    open: (since: number) => open.all(since).map(r => ({ id: r.id, accountId: r.account_id, micro: r.micro, createdAt: r.created_at, shopOrder: r.shop_order })),
    create: (accountId: string, micro: number, now: number, shopOrder: number | null = null): Order =>
      ({ id: insert.get(accountId, micro, now, shopOrder)!.id, micro, createdAt: now }),
    usedTxids: () => new Set(used.all().map(r => r.txid)),
    markPaid: (id: number, txid: string, now: number) => void pay.run(txid, now, id),
  };
}
