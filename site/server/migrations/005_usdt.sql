-- VIP paid in USDT (site/server/usdt.ts): each order's own amount, and the transaction that paid it.

CREATE TABLE IF NOT EXISTS usdt_orders (
  id         INTEGER PRIMARY KEY,
  account_id TEXT    NOT NULL,
  micro      INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  txid       TEXT    UNIQUE,
  paid_at    INTEGER
);

CREATE INDEX IF NOT EXISTS usdt_orders_open ON usdt_orders (created_at) WHERE txid IS NULL;
