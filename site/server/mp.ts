import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Mercado Pago subscriptions (preapproval) for the VIP: the site makes one per account, Mercado Pago
 * charges it every month and notifies /api/mp/webhook; each approved charge adds a month of VIP
 * (site/server/vip.ts). Docs: mercadopago.com.ar/developers, "Suscripciones sin plan asociado".
 */

const API = 'https://api.mercadopago.com';

export type MpConfig = { token: string; webhookSecret: string; price: number; siteUrl: string };
export type Preapproval = { id: string; status: string; external_reference?: string; next_payment_date?: string };
export type AuthorizedPayment = { id: number | string; preapproval_id: string; status: string; payment?: { status?: string } };

/** Waits before asking again for a GET that is not there yet: a notice can come before its charge is readable. */
const NOT_YET_WAITS_MS = [2_000, 5_000, 10_000];

async function mp<T>(cfg: MpConfig, method: string, path: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    if (res.ok) return JSON.parse(text) as T;
    if (method === 'GET' && res.status === 404 && attempt < NOT_YET_WAITS_MS.length) {
      await new Promise(r => setTimeout(r, NOT_YET_WAITS_MS[attempt]));
      continue;
    }
    throw new Error(`Mercado Pago ${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
  }
}

/** A new monthly subscription; the player authorizes it at `init_point`. `start` delays the first charge (re-subscribing while VIP runs). */
export function createSubscription(cfg: MpConfig, accountId: string, email: string, start?: Date) {
  return mp<Preapproval & { init_point: string }>(cfg, 'POST', '/preapproval', {
    reason: 'VIP Mu Bardo (mensual)',
    external_reference: accountId,
    payer_email: email,
    back_url: `${cfg.siteUrl}/#cuenta`,
    status: 'pending',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: cfg.price,
      currency_id: 'ARS',
      ...(start && start.getTime() > Date.now() + 60_000 ? { start_date: start.toISOString() } : {}),
    },
  });
}

export const getSubscription = (cfg: MpConfig, id: string) => mp<Preapproval>(cfg, 'GET', `/preapproval/${encodeURIComponent(id)}`);
export const cancelSubscription = (cfg: MpConfig, id: string) => mp<Preapproval>(cfg, 'PUT', `/preapproval/${encodeURIComponent(id)}`, { status: 'cancelled' });
export const getAuthorizedPayment = (cfg: MpConfig, id: string) => mp<AuthorizedPayment>(cfg, 'GET', `/authorized_payments/${encodeURIComponent(id)}`);

/** Whether an authorized payment was really charged. */
export const paymentApproved = (p: AuthorizedPayment) => p.status === 'processed' && (p.payment?.status ?? 'approved') === 'approved';

/** A charge still going through: the notice is answered with an error, so Mercado Pago sends it again later. */
export const paymentPending = (p: AuthorizedPayment) =>
  p.status === 'scheduled' || (p.status === 'processed' && ['pending', 'in_process', 'authorized'].includes(p.payment?.status ?? ''));

export type Payment = { id: number | string; status: string; external_reference?: string; transaction_amount?: number };

/** A one-time payment (Checkout Pro) for a shop order; the player pays at `init_point` and comes back to the shop. */
export function createPreference(cfg: MpConfig, orderId: number, title: string, price: number) {
  return mp<{ id: string; init_point: string }>(cfg, 'POST', '/checkout/preferences', {
    items: [{ title, quantity: 1, unit_price: price, currency_id: 'ARS' }],
    external_reference: `shop-${orderId}`,
    notification_url: `${cfg.siteUrl}/api/mp/webhook`,
    back_urls: { success: `${cfg.siteUrl}/#tienda`, pending: `${cfg.siteUrl}/#tienda`, failure: `${cfg.siteUrl}/#tienda` },
    auto_return: 'approved',
  });
}

export const getPayment = (cfg: MpConfig, id: string) => mp<Payment>(cfg, 'GET', `/v1/payments/${encodeURIComponent(id)}`);

/** The shop order a reference names (`shop-<id>`), else null. */
export const shopOrderOf = (ref: string | undefined) => (/^shop-(\d+)$/.exec(ref ?? '') ? Number(ref!.slice(5)) : null);

/** The shop order an approved payment of at least `price` pays, else null. */
export const shopPaymentFor = (p: Payment, price: number) =>
  p.status === 'approved' && Number(p.transaction_amount) >= price ? shopOrderOf(p.external_reference) : null;

/**
 * Mercado Pago's webhook signature: `x-signature: ts=...,v1=...` is the HMAC-SHA256, with the webhook
 * secret, of `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` (a part with no value is left out).
 */
export function signatureValid(secret: string, header: string | null, requestId: string | null, dataId: string): boolean {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.trim().split('=', 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `${dataId ? `id:${dataId.toLowerCase()};` : ''}${requestId ? `request-id:${requestId};` : ''}ts:${parts.ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest('hex');
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
