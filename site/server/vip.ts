import type { Sql } from 'postgres';

/**
 * VIP accounts (mu_plugins.vip, made by install/cli/siteRole.ts and OpenMU's Vip plugin): who may play
 * on the VIP game server and until when. The GM panel gives or takes days by hand; the Mercado Pago
 * subscription will extend it on each payment.
 */

export type VipState = { until: string; autoRenew: boolean } | null;

export const VIP_MAX_DAYS = 3650;

/** The account's VIP while it runs, else null. */
export async function vipOf(sql: Sql, accountId: string): Promise<VipState> {
  const [row] = await sql`SELECT until, auto_renew FROM mu_plugins.vip WHERE account_id = ${accountId} AND until > now()`;
  return row ? { until: (row.until as Date).toISOString(), autoRenew: Boolean(row.auto_renew) } : null;
}

/** How many accounts have VIP right now. */
export async function vipCount(sql: Sql): Promise<number> {
  const [row] = await sql`SELECT COUNT(*)::int AS n FROM mu_plugins.vip WHERE until > now()`;
  return Number(row?.n ?? 0);
}

export type VipLookup = { login: string; character: string | null; until: Date | null; autoRenew: boolean };

/** An account by its login, or the account of a character by its name (case-insensitive), with its running VIP. */
export async function vipLookup(sql: Sql, name: string): Promise<VipLookup | null> {
  const [row] = await sql`
    SELECT a."LoginName" AS login, c."Name" AS character, v.until, v.auto_renew
    FROM data."Account" a
    LEFT JOIN data."Character" c ON c."AccountId" = a."Id" AND lower(c."Name") = lower(${name})
    LEFT JOIN mu_plugins.vip v ON v.account_id = a."Id" AND v.until > now()
    WHERE NOT a."IsBot" AND NOT a."IsTemplate" AND (lower(a."LoginName") = lower(${name}) OR c."Name" IS NOT NULL)
    ORDER BY (c."Name" IS NOT NULL) DESC LIMIT 1`;
  if (!row) return null;
  return { login: String(row.login), character: row.character ? String(row.character) : null, until: (row.until as Date | null) ?? null, autoRenew: Boolean(row.auto_renew) };
}

/** What the GM panel's VIP search answers for `name`. */
export function vipLookupAnswer(name: string, found: VipLookup | null): string {
  if (!found) return `No hay ninguna cuenta ni personaje llamado "${name}".`;
  const who = found.character ? `${found.character} (cuenta ${found.login})` : `La cuenta ${found.login}`;
  if (!found.until) return `${who} no tiene VIP.`;
  const date = found.until.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
  return `${who} tiene VIP hasta el ${date}${found.autoRenew ? ' y se renueva sola' : ''}.`;
}

/** Days on top of what is left (or from now); 0 ends it now. The account by its login, case-insensitive. */
export async function vipGrant(sql: Sql, login: string, days: number): Promise<{ login: string; until: string | null } | { error: string }> {
  if (!Number.isInteger(days) || days < 0 || days > VIP_MAX_DAYS) return { error: `Los días van de 0 a ${VIP_MAX_DAYS}.` };
  return sql.begin('read write', async tx => {
    const [acc] = await tx`SELECT "Id" AS id, "LoginName" AS login FROM data."Account" WHERE lower("LoginName") = lower(${login}) AND NOT "IsBot" AND NOT "IsTemplate"`;
    if (!acc) return { error: `La cuenta "${login}" no existe.` };
    if (days === 0) {
      await tx`UPDATE mu_plugins.vip SET until = now(), auto_renew = false, updated_at = now() WHERE account_id = ${acc.id}`;
      return { login: String(acc.login), until: null };
    }
    const [row] = await tx`
      INSERT INTO mu_plugins.vip (account_id, until) VALUES (${acc.id}, now() + make_interval(days => ${days}))
      ON CONFLICT (account_id) DO UPDATE SET until = greatest(mu_plugins.vip.until, now()) + make_interval(days => ${days}), updated_at = now()
      RETURNING until`;
    return { login: String(acc.login), until: (row.until as Date).toISOString() };
  });
}

/** The account's Mercado Pago subscription id and VIP end, running or not. */
export async function vipRecord(sql: Sql, accountId: string): Promise<{ subscriptionId: string | null; until: Date | null; autoRenew: boolean }> {
  const [row] = await sql`SELECT subscription_id, until, auto_renew FROM mu_plugins.vip WHERE account_id = ${accountId}`;
  return row
    ? { subscriptionId: (row.subscription_id as string | null) ?? null, until: row.until as Date, autoRenew: Boolean(row.auto_renew) }
    : { subscriptionId: null, until: null, autoRenew: false };
}

/** Records the account's subscription and whether it renews; a new account row starts expired (now) until a charge comes in. */
export async function vipSetSubscription(sql: Sql, accountId: string, subscriptionId: string, autoRenew: boolean): Promise<void> {
  await sql.begin('read write', async tx => {
    await tx`
      INSERT INTO mu_plugins.vip (account_id, until, auto_renew, subscription_id) VALUES (${accountId}, now(), ${autoRenew}, ${subscriptionId})
      ON CONFLICT (account_id) DO UPDATE SET auto_renew = ${autoRenew}, subscription_id = ${subscriptionId}, updated_at = now()`;
  });
}

/** One paid month on top of what is left; a payment already counted adds nothing. Returns the new end, or null when it was a repeat. */
export async function vipAddPaidMonth(sql: Sql, accountId: string, paymentId: string): Promise<Date | null> {
  return sql.begin('read write', async tx => {
    const [fresh] = await tx`INSERT INTO mu_plugins.vip_payment (id, account_id) VALUES (${paymentId}, ${accountId}) ON CONFLICT (id) DO NOTHING RETURNING id`;
    if (!fresh) return null;
    const [row] = await tx`
      INSERT INTO mu_plugins.vip (account_id, until) VALUES (${accountId}, now() + interval '1 month')
      ON CONFLICT (account_id) DO UPDATE SET until = greatest(mu_plugins.vip.until, now()) + interval '1 month', updated_at = now()
      RETURNING until`;
    return row.until as Date;
  });
}

/** VIPs that will not renew and end within 3 days, not yet mailed for this end. */
export async function vipEndingSoon(sql: Sql): Promise<{ accountId: string; login: string; email: string; until: Date }[]> {
  const rows = await sql`
    SELECT v.account_id, a."LoginName" AS login, a."EMail" AS email, v.until FROM mu_plugins.vip v
    JOIN data."Account" a ON a."Id" = v.account_id
    WHERE NOT v.auto_renew AND v.until > now() AND v.until <= now() + interval '3 days'
      AND v.reminded_for IS DISTINCT FROM v.until`;
  return rows.map(r => ({ accountId: String(r.account_id), login: String(r.login), email: String(r.email ?? ''), until: r.until as Date }));
}

/** Notes that the reminder for this end went out (or cannot), so it is sent once. */
export async function vipMarkReminded(sql: Sql, accountId: string, until: Date): Promise<void> {
  await sql`UPDATE mu_plugins.vip SET reminded_for = ${until} WHERE account_id = ${accountId}`;
}

/** The "your VIP ends soon" mail. */
export function vipReminderMail(site: string, server: string, login: string, until: Date): { subject: string; text: string; html: string } {
  const esc = (s: string) => s.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
  const date = until.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
  const link = `${site}/#cuenta`;
  return {
    subject: `${server}: tu VIP termina el ${date}`,
    text: `Hola ${login}, tu VIP de ${server} termina el ${date} y no se va a renovar.

Si querés seguir siendo VIP, renovalo desde Mi cuenta: ${link}
`,
    html: `<p>Hola <b>${esc(login)}</b>, tu VIP de <b>${esc(server)}</b> termina el <b>${date}</b> y no se va a renovar.</p><p>Si querés seguir siendo VIP, renovalo desde <a href="${esc(link)}">Mi cuenta</a>.</p>`,
  };
}
