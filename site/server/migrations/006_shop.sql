-- The shop (site/server/shop.ts): each order, how it was paid and when it reached the character.
-- A USDT order points at its shop order; without one it is a VIP month.

CREATE TABLE IF NOT EXISTS shop_orders (
  id           INTEGER PRIMARY KEY,
  account_id   TEXT    NOT NULL,
  character_id TEXT    NOT NULL,
  character    TEXT    NOT NULL,
  product      TEXT    NOT NULL,
  param        TEXT    NOT NULL DEFAULT '',
  method       TEXT    NOT NULL,
  price        REAL    NOT NULL,
  created_at   INTEGER NOT NULL,
  paid_ref     TEXT    UNIQUE,
  paid_at      INTEGER,
  applied_at   INTEGER,
  note         TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS shop_orders_waiting ON shop_orders (paid_at) WHERE paid_at IS NOT NULL AND applied_at IS NULL;

ALTER TABLE usdt_orders ADD COLUMN shop_order INTEGER;
