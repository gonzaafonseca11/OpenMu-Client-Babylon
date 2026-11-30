import type { Database } from 'bun:sqlite';

export type ShopOrder = {
  id: number; accountId: string; characterId: string; character: string; product: string; param: string;
  method: string; price: number; createdAt: number; paidAt: number | null; appliedAt: number | null; note: string;
};

/** Shop orders in the site's SQLite file (migrations/006_shop.sql). */
export function openShopOrders(db: Database) {
  const cols = 'id, account_id, character_id, character, product, param, method, price, created_at, paid_at, applied_at, note';
  const row = (r: any): ShopOrder => ({
    id: r.id, accountId: r.account_id, characterId: r.character_id, character: r.character, product: r.product, param: r.param,
    method: r.method, price: r.price, createdAt: r.created_at, paidAt: r.paid_at, appliedAt: r.applied_at, note: r.note,
  });
  const insert = db.query<{ id: number }, [string, string, string, string, string, string, number, number]>(
    'INSERT INTO shop_orders (account_id, character_id, character, product, param, method, price, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id'
  );
  const byId = db.query(`SELECT ${cols} FROM shop_orders WHERE id = ?`);
  const mine = db.query(`SELECT ${cols} FROM shop_orders WHERE account_id = ? AND paid_at IS NOT NULL ORDER BY id DESC LIMIT 20`);
  const waiting = db.query(`SELECT ${cols} FROM shop_orders WHERE paid_at IS NOT NULL AND applied_at IS NULL ORDER BY id`);
  const pay = db.query<unknown, [string, number, number]>('UPDATE shop_orders SET paid_ref = ?, paid_at = ? WHERE id = ? AND paid_at IS NULL');
  const done = db.query<unknown, [number, string, number]>('UPDATE shop_orders SET applied_at = ?, note = ? WHERE id = ?');
  const noted = db.query<unknown, [string, number]>('UPDATE shop_orders SET note = ? WHERE id = ?');
  const masterBought = db.query<{ n: number }, [string, string]>(
    "SELECT count(*) AS n FROM shop_orders WHERE character_id = ? AND product = ? AND paid_at IS NOT NULL"
  );

  return {
    create: (o: Omit<ShopOrder, 'id' | 'createdAt' | 'paidAt' | 'appliedAt' | 'note'>, now: number) =>
      insert.get(o.accountId, o.characterId, o.character, o.product, o.param, o.method, o.price, now)!.id,
    get: (id: number) => { const r = byId.get(id); return r ? row(r) : null; },
    /** The account's paid orders, newest first: what the shop lists as "Tus compras". */
    mine: (accountId: string) => mine.all(accountId).map(row),
    /** Paid and not yet on the character. */
    waiting: () => waiting.all().map(row),
    /** Marks it paid once; false when it already was (a repeated notice). */
    markPaid: (id: number, ref: string, now: number) => pay.run(ref, now, id).changes > 0,
    markApplied: (id: number, now: number, note = '') => void done.run(now, note, id),
    note: (id: number, note: string) => void noted.run(note, id),
    /** How many packs of `product` the character has paid for. */
    paidCount: (characterId: string, product: string) => masterBought.get(characterId, product)?.n ?? 0,
  };
}
