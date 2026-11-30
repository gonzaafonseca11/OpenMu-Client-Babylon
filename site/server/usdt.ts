/**
 * VIP paid in USDT on TRON (site/readme.md, "VIP"): each order gets its own amount (the price plus
 * 1 to 99 cents), the player sends exactly that to the server's address, and a transfer of that
 * amount seen on TronGrid after the order was made pays it. No keys: the address is public.
 */

/** Tether's USDT contract on TRON. */
export const USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const TRONGRID = 'https://api.trongrid.io';
const MICRO = 1_000_000;
const CENT = 10_000;
/** A transfer may be stamped a little before the order on a clock that runs ahead. */
const CLOCK_SLACK_MS = 60_000;

export type Transfer = { txid: string; to: string; micro: number; at: number };
export type Order = { id: number; micro: number; createdAt: number };

export const isTronAddress = (s: string) => /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s);

/** The price plus a free number of cents (1-99), picked at random; null when all 99 are taken. */
export function pickAmount(price: number, taken: Set<number>, rand = Math.random): number | null {
  const base = Math.round(price * MICRO);
  const free = Array.from({ length: 99 }, (_, i) => base + (i + 1) * CENT).filter(m => !taken.has(m));
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

export const formatUsdt = (micro: number) => (micro / MICRO).toFixed(2);

/** TronGrid's TRC20 transfer list, USDT only. */
export function parseTransfers(json: unknown): Transfer[] {
  const data = (json as { data?: unknown[] } | null)?.data;
  if (!Array.isArray(data)) return [];
  const out: Transfer[] = [];
  for (const t of data as Record<string, any>[]) {
    if (t?.token_info?.address !== USDT_CONTRACT || t.token_info.decimals !== 6) continue;
    const micro = Number(t.value);
    if (!Number.isSafeInteger(micro) || typeof t.transaction_id !== 'string') continue;
    out.push({ txid: t.transaction_id, to: String(t.to), micro, at: Number(t.block_timestamp) });
  }
  return out;
}

/** Each order paid by a transfer of its exact amount to `address`, made after it; a transaction pays once. */
export function matchOrders(orders: Order[], transfers: Transfer[], address: string, used: Set<string>) {
  const spent = new Set(used);
  const paid: { orderId: number; txid: string }[] = [];
  for (const o of orders) {
    const t = transfers.find(t => t.to === address && t.micro === o.micro && t.at >= o.createdAt - CLOCK_SLACK_MS && !spent.has(t.txid));
    if (!t) continue;
    spent.add(t.txid);
    paid.push({ orderId: o.id, txid: t.txid });
  }
  return paid;
}

/** Confirmed USDT transfers into `address` since `sinceMs`, newest first. */
export async function fetchTransfers(address: string, sinceMs: number): Promise<Transfer[]> {
  const q = new URLSearchParams({ only_to: 'true', only_confirmed: 'true', limit: '200', contract_address: USDT_CONTRACT, min_timestamp: String(Math.max(0, sinceMs - CLOCK_SLACK_MS)) });
  const res = await fetch(`${TRONGRID}/v1/accounts/${address}/transactions/trc20?${q}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`TronGrid ${res.status}`);
  return parseTransfers(await res.json());
}
