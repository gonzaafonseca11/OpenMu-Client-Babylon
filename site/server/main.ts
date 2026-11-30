import postgres from 'postgres';
import bcrypt from 'bcryptjs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { BurstLimit, bucketFor, clientIp } from '../../src/core/rateLimit';
import { accountCharacters, accountEmail, accountHash, characterNames, findAccount, guildRanking, heroRanking, MONTH_RANKING_SIZE, pkRanking, resetRanking, resetsNow } from './queries';
import { monthKey, monthStart, openMonthly } from './monthly';
import { clearedCookie, cookieValue, fingerprint, issue, read, sessionCookie } from './session';
import { openCommunity } from './community';
import { chatBanned, chatMessage, chatTooFast, clean, isBanned, isModerator, newsPost, REPORT_STATUSES, REPORTS_PER_HOUR, reportPost } from './rules';
import { normalEmail, openMuHash, openRecovery, passwordProblem, recoveryMail, recoveryTargets, sendMail } from './recovery';
import { isEmail } from '../../src/modules/servers/registerRules';
import { vipAddPaidMonth, vipCount, vipEndingSoon, vipGrant, vipLookup, vipLookupAnswer, vipMarkReminded, vipOf, vipRecord, vipReminderMail, vipSetSubscription } from './vip';
import { cancelSubscription, createPreference, createSubscription, getAuthorizedPayment, getPayment, getSubscription, paymentApproved, paymentPending, shopOrderOf, shopPaymentFor, signatureValid, type MpConfig } from './mp';
import { isTown, moveCharacter } from './move';
import { fetchTransfers, formatUsdt, isTronAddress, matchOrders, pickAmount } from './usdt';
import { openUsdtOrders } from './usdtOrders';
import { checkOrder, isProduct, MASTER_PACK, PRODUCTS, type ProductId } from './shop';
import { applyOrder, goldFenrirCount, nameTaken, shopCharacter, shopRoom } from './shopApply';
import { openShopOrders } from './shopOrders';
import { npcLog } from './npcLog';
import { socialLinks } from './social';
import { browseItems, giveItem, giveSet, itemOptions, learnAllSkills, maxMasterTree, onlinePlayers, parseBrowse, readStats, setExcellents, writeStats } from './gm';
import { accountOfBanned, bannedCharacters, unbanBlocker, unbanCharacter } from './bans';

/**
 * The world's own website (site/readme.md): rankings anyone can read, and a player's characters
 * behind a login with their game account. Read only: it connects to OpenMU's database as a role
 * that may only SELECT (install/cli/siteRole.ts). Caddy publishes it on the world's bare domain.
 */

const PORT = Number(process.env.PORT || 3400);
const HOSTNAME = process.env.HOSTNAME || '127.0.0.1';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://mu_site:mu_site@127.0.0.1:5432/openmu';
const SECRET = process.env.SITE_SESSION_SECRET || '';
const SECURE_COOKIE = (process.env.SITE_SECURE_COOKIE || 'on') !== 'off';
const NAME = process.env.SITE_NAME || 'MU';
const PLAY_URL = process.env.SITE_PLAY_URL || '/';
const REGISTER_URL = process.env.SITE_REGISTER_URL || '';
const SOCIAL_LINKS = process.env.SITE_SOCIAL_LINKS || '';
/** The site's own SQLite file: the community chat and the news. */
/** OpenMU's web API, asked who is online before the GM panel writes. Empty: the panel writes nothing. */
const OPENMU_API_URL = process.env.OPENMU_API_URL || '';
/** Account recovery mail (recovery.ts): Resend API key and sender; empty = recovery is off. */
const MAIL_API_KEY = process.env.MAIL_API_KEY || '';
const MAIL_FROM = process.env.MAIL_FROM || '';
/** The site's public address, for the links in recovery mail. */
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
/** The VIP subscription (site/server/mp.ts); payments are off while the token is empty. */
const MP: MpConfig = {
  token: process.env.MP_ACCESS_TOKEN || '',
  webhookSecret: process.env.MP_WEBHOOK_SECRET || '',
  price: Number(process.env.VIP_PRICE || 5000),
  siteUrl: SITE_URL,
};
/** VIP paid in USDT on TRON (usdt.ts); off while the address is empty. Price in USDT a month. */
const USDT = { address: process.env.USDT_ADDRESS || '', price: Number(process.env.USDT_PRICE || 5) };
if (USDT.address && !isTronAddress(USDT.address)) throw new Error(`USDT_ADDRESS is not a TRON address: ${USDT.address}`);
/** The shop (shop.ts); off unless SITE_SHOP=on. A bought reset brings the points a reset gives. */
const SHOP = { on: process.env.SITE_SHOP === 'on', pointsPerReset: Number(process.env.SHOP_POINTS_PER_RESET || 500) };
/** An order is shown to pay for an hour; a late payment still counts for a day. */
const USDT_ORDER_SHOW_MS = 60 * 60_000;
const USDT_ORDER_KEEP_MS = 24 * 60 * 60_000;
const SITE_DB_PATH =process.env.SITE_DB_PATH || join(import.meta.dir, '..', '.data', 'site.sqlite');

/** Login attempts per network in ten minutes: enough for typos, too few to guess passwords. */
const LOGIN_LIMIT = Number(process.env.LOGIN_LIMIT || 10);
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
/** The rankings are read at most this often, however many visitors ask. */
const RANKING_TTL_MS = 60 * 1000;

const sql = postgres(DATABASE_URL, { max: 4, idle_timeout: 60 });
const community = openCommunity(SITE_DB_PATH);
const usdtOrders = openUsdtOrders(community.database);
const shopOrders = openShopOrders(community.database);
const monthly = openMonthly(community.database, {
  resetsNow: () => resetsNow(sql),
  pk: (since, until) => pkRanking(sql, since, until),
  heroes: (since, until) => heroRanking(sql, since, until),
});
const monthTick = () => monthly.tick().catch(err => console.error('site monthly rankings failed:', err));
void monthTick();
setInterval(monthTick, 60_000).unref();
/** Once an hour: mails each VIP that ends within 3 days without renewing, once per end date. */
const vipReminderTick = async () => {
  try {
    for (const v of await vipEndingSoon(sql)) {
      if (isEmail(v.email)) await sendMail(MAIL_API_KEY, MAIL_FROM, v.email, vipReminderMail(SITE_URL, NAME, v.login, v.until));
      await vipMarkReminded(sql, v.accountId, v.until);
    }
  } catch (err) {
    console.error('site vip reminders failed:', err);
  }
};
setTimeout(vipReminderTick, 60_000).unref();
setInterval(vipReminderTick, 60 * 60_000).unref();
const logins = new BurstLimit(LOGIN_LIMIT, LOGIN_WINDOW_MS);
const recovery = openRecovery(community.database);
/** Recovery requests per network: a few for typos, too few to flood someone's inbox. */
const recoveries = new BurstLimit(5, 60 * 60 * 1000);
/** Compared against when the account does not exist, so a missing name answers as slowly as a wrong password. */
const DUMMY_HASH = bcrypt.hashSync('not-a-password', 10);

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

const PUBLIC = join(import.meta.dir, '..', 'public');
const INDEX = readFileSync(join(PUBLIC, 'index.html'), 'utf8')
  .replaceAll('{{NAME}}', escapeHtml(NAME))
  .replaceAll('{{SITE_URL}}', escapeHtml(SITE_URL))
  .replaceAll('{{PLAY_URL}}', escapeHtml(PLAY_URL))
  .replaceAll('{{REGISTER_URL}}', escapeHtml(REGISTER_URL || PLAY_URL))
  .replaceAll('{{SOCIAL_LINKS}}', socialLinks(SOCIAL_LINKS, escapeHtml))
  // A new start is a new deploy: the page asks for its script and style afresh.
  .replaceAll('{{VERSION}}', Date.now().toString(36));

const STATIC: Record<string, { file: string; type: string }> = {
  '/site.css': { file: join(PUBLIC, 'site.css'), type: 'text/css; charset=utf-8' },
  '/site.js': { file: join(PUBLIC, 'site.js'), type: 'text/javascript; charset=utf-8' },
  '/logo.webp': { file: join(PUBLIC, 'logo.webp'), type: 'image/webp' },
  '/favicon.png': { file: join(PUBLIC, 'favicon.png'), type: 'image/png' },
  '/favicon.ico': { file: join(PUBLIC, 'favicon.png'), type: 'image/png' },
  '/share.png': { file: join(PUBLIC, 'share.png'), type: 'image/png' },
};

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extra },
  });
}

const cache = new Map<string, { at: number; rows: readonly unknown[] }>();
async function cached<T>(key: string, load: () => Promise<T[]>): Promise<readonly T[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < RANKING_TTL_MS) return hit.rows as readonly T[];
  const rows = await load();
  cache.set(key, { at: Date.now(), rows });
  return rows;
}

/** How many are in the game, asked of OpenMU at most every 15 s; null when it cannot be asked. Names stay private. */
let onlineHit = { at: 0, count: null as number | null };
async function onlineCount(): Promise<number | null> {
  if (!OPENMU_API_URL) return null;
  if (Date.now() - onlineHit.at < 15_000) return onlineHit.count;
  onlineHit = { at: Date.now(), count: (await onlinePlayers(OPENMU_API_URL))?.length ?? null };
  return onlineHit.count;
}

type SessionAccount ={ id: string; login: string; moderator: boolean; chatBanned: boolean };

/** The logged-in account, when the session is valid, its password has not changed since and it is not banned. */
async function sessionAccount(req: Request): Promise<SessionAccount | null> {
  const session = read(SECRET, cookieValue(req.headers.get('cookie')));
  if (!session) return null;
  const account = await accountHash(sql, session.accountId);
  if (!account || isBanned(account.state) || fingerprint(account.hash) !== session.fingerprint) return null;
  return { id: session.accountId, login: account.login, moderator: isModerator(account.state), chatBanned: chatBanned(account.chatBanUntil) };
}

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const notLoggedIn = () => json({ error: 'Entrá con tu cuenta primero.' }, 401);
const notAllowed = () => json({ error: 'Solo el staff puede hacer esto.' }, 403);

/** The community's POSTs: chat lines, and for moderators news and hiding either. */
async function communityPost(path: string, req: Request): Promise<Response | null> {
  if (!['/api/chat', '/api/chat/delete', '/api/news', '/api/news/delete', '/api/reports', '/api/reports/answer'].includes(path)) return null;
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const body = await readJson(req);
  if (!body) return json({ error: 'Pedido inválido.' }, 400);

  if (path === '/api/reports') {
    if (account.chatBanned) return json({ error: 'Tenés los reportes bloqueados por un rato.' }, 403);
    const report = reportPost(body.kind, body.target, body.body, body.link);
    if ('error' in report) return json(report, 400);
    if (community.reportsLastHour(account.id) >= REPORTS_PER_HOUR) return json({ error: 'Llegaste al máximo de reportes por hora. Probá más tarde.' }, 429);
    return json({ id: community.postReport(account.id, account.login, report) });
  }

  if (path === '/api/chat') {
    if (account.chatBanned) return json({ error: 'Tenés el chat bloqueado por un rato.' }, 403);
    const message = chatMessage(body.body);
    if ('error' in message) return json(message, 400);
    const names = await characterNames(sql, account.id);
    const author = names.find(n => n.toLowerCase() === String(body.character ?? '').toLowerCase());
    if (!author) return json({ error: 'Elegí uno de tus personajes para hablar.' }, 400);
    if (chatTooFast(community.recentChat(account.id), Date.now())) return json({ error: 'Más despacio: esperá unos segundos.' }, 429);
    return json({ id: community.postChat(account.id, author, message.text) });
  }

  if (!account.moderator) return notAllowed();
  const id = Number(body.id);
  if (path === '/api/chat/delete' && Number.isInteger(id)) {
    community.hideChat(id);
    return json({ ok: true });
  }
  if (path === '/api/news/delete' && Number.isInteger(id)) {
    community.hideNews(id);
    return json({ ok: true });
  }
  if (path === '/api/reports/answer' && Number.isInteger(id)) {
    if (!REPORT_STATUSES.includes(body.status as never)) return json({ error: 'Estado inválido.' }, 400);
    community.answerReport(id, String(body.status), clean(body.reply, true).slice(0, 500));
    return json({ ok: true });
  }
  if (path === '/api/news') {
    const post = newsPost(body.title, body.body);
    if ('error' in post) return json(post, 400);
    return json({ id: community.postNews(account.id, post.title, post.body) });
  }
  return json({ error: 'Pedido inválido.' }, 400);
}

/** The GM panel (site/readme.md): Game Master accounts only. */
/** Banned characters (bans.ts): the list, and lifting one while its account is out of the game. */
async function gmBans(req: Request, path: string, gm: string): Promise<Response | null> {
  if (req.method === 'GET' && path === '/api/gm/bans') return json(await bannedCharacters(sql));
  if (req.method !== 'POST' || path !== '/api/gm/unban') return null;
  const body = await readJson(req);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 10) return json({ error: 'Pedido inválido.' }, 400);
  const characters = await accountOfBanned(sql, name);
  if (!characters) return json({ error: `${name} no está baneado.` }, 404);
  const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
  if (!online) return json({ error: 'No pude ver quién está conectado. Probá de nuevo en un rato.' }, 503);
  const blocked = unbanBlocker(characters, online);
  if (blocked) return json({ error: blocked }, 409);
  const result = await unbanCharacter(sql, name);
  if ('error' in result) return json(result, 400);
  process.stdout.write(`gm ${gm} unbanned ${result.name}\n`);
  return json(result);
}

async function gmRequest(path: string, req: Request, url: URL): Promise<Response | null> {
  if (!path.startsWith('/api/gm/')) return null;
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  if (!account.moderator) return notAllowed();
  const bans = await gmBans(req, path, account.login);
  if (bans) return bans;
  if (req.method === 'GET' && path === '/api/gm/winners') return json(monthly.winners());
  if (req.method === 'GET' && path === '/api/gm/vip') return json({ count: await vipCount(sql) });
  if (req.method === 'GET' && path === '/api/gm/vip/find') {
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 10);
    if (!name) return json({ error: 'Escribí un nombre.' }, 400);
    return json({ answer: vipLookupAnswer(name, await vipLookup(sql, name)) });
  }
  if (req.method === 'GET' && path === '/api/gm/npc-log') return json(await npcLog(sql));
  if (req.method === 'GET' && path === '/api/gm/shop-log') return json(await shopLog());
  if (req.method === 'POST' && path === '/api/gm/vip') {
    const body = await readJson(req);
    const login = typeof body?.login === 'string' ? body.login.trim() : '';
    if (!login || login.length > 10) return json({ error: 'Escribí la cuenta.' }, 400);
    const result = await vipGrant(sql, login, Number(body?.days));
    if ('error' in result) return json(result, 400);
    process.stdout.write(`gm ${account.login} vip ${result.login} +${Number(body?.days)} days\n`);
    return json(result);
  }
  if (req.method === 'POST' && path === '/api/gm/winners/deliver') {
    const body = await readJson(req);
    const place = Number(body?.place);
    if (!body || !/^\d{4}-\d{2}$/.test(String(body.month)) || !['pk', 'resets'].includes(String(body.kind)) || !Number.isInteger(place)) return json({ error: 'Pedido inválido.' }, 400);
    monthly.deliver(String(body.month), String(body.kind), place, body.delivered === true);
    return json({ ok: true });
  }
  if (req.method === 'GET' && path === '/api/gm/items') {
    const browse = parseBrowse(url.searchParams.get('group'));
    const family = Number(url.searchParams.get('family') ?? -1);
    if (browse === null || !Number.isInteger(family)) return json({ error: 'Pedido inválido.' }, 400);
    return json(await browseItems(sql, browse, family));
  }
  if (req.method === 'GET' && path === '/api/gm/options') {
    const id = url.searchParams.get('id') ?? '';
    if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'Pedido inválido.' }, 400);
    // A whole ancient set (its id is the set group): the excellents its pieces have, to pick from.
    return json(url.searchParams.get('set') === 'ancient' ? await setExcellents(sql, id) : await itemOptions(sql, id));
  }
  if (req.method === 'GET' && path === '/api/gm/stats') {
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 10);
    const stats = name ? await readStats(sql, name) : null;
    if (!stats) return json({ error: `El personaje "${name}" no existe. Revisá cómo está escrito.` }, 404);
    const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
    return json({ ...stats, online: online?.some(n => n.toLowerCase() === stats.name.toLowerCase()) ?? false });
  }
  if (req.method === 'POST' && (path === '/api/gm/stats' || path === '/api/gm/skills' || path === '/api/gm/master')) {
    const body = await readJson(req);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!body || !name || name.length > 10) return json({ error: 'Pedido inválido.' }, 400);
    const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
    if (!online) return json({ error: 'No pude ver quién está conectado. Probá de nuevo en un rato.' }, 503);
    if (online.some(n => n.toLowerCase() === name.toLowerCase())) return json({ error: `${name} está conectado. Salí del juego con ese personaje y probá de nuevo.` }, 409);
    if (path === '/api/gm/master') {
      const tree = await maxMasterTree(sql, name);
      if ('error' in tree) return json(tree, 400);
      process.stdout.write(`gm ${account.login} maxed the master tree of ${name} (${tree.count} skills)\n`);
      return json(tree);
    }
    if (path === '/api/gm/skills') {
      const learned = await learnAllSkills(sql, name);
      if ('error' in learned) return json(learned, 400);
      process.stdout.write(`gm ${account.login} taught ${name} ${learned.added} skills\n`);
      return json(learned);
    }
    const result = await writeStats(sql, name, body);
    if ('error' in result) return json(result, 400);
    process.stdout.write(`gm ${account.login} set stats of ${result.name}: ${JSON.stringify(result)}\n`);
    return json(result);
  }
  if (req.method === 'POST' && (path === '/api/gm/give' || path === '/api/gm/give-set')) {
    const body = await readJson(req);
    if (typeof body?.character === 'string') body.character = body.character.trim();
    if (!body || typeof body.character !== 'string' || !body.character || body.character.length > 10 || typeof body.definitionId !== 'string' || !Array.isArray(body.options)) return json({ error: 'Pedido inválido.' }, 400);
    const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
    if (!online) return json({ error: 'No pude ver quién está conectado. Probá de nuevo en un rato.' }, 503);
    if (online.some(n => n.toLowerCase() === String(body.character).toLowerCase())) return json({ error: `${body.character} está conectado. Salí del juego con ese personaje y probá de nuevo.` }, 409);
    const request = {
      character: body.character,
      definitionId: body.definitionId,
      level: Number(body.level),
      skill: body.skill === true,
      options: body.options.map(o => ({ id: String((o as Record<string, unknown>)?.id ?? ''), level: Number((o as Record<string, unknown>)?.level ?? 0) })),
      ancient: body.ancient && typeof body.ancient === 'object' ? { id: String((body.ancient as Record<string, unknown>).id ?? ''), level: Number((body.ancient as Record<string, unknown>).level ?? 0) } : null,
      extras: { excellent: Array.isArray(body.excellent) ? body.excellent.map(String).slice(0, 30) : [], luck: body.luck === true, option: body.extraOption === true },
      sockets: (Array.isArray(body.sockets) ? body.sockets : []).map(o => ({ id: String((o as Record<string, unknown>)?.id ?? ''), level: Number((o as Record<string, unknown>)?.level ?? 0) })),
    };
    if (path === '/api/gm/give-set') {
      const set = await giveSet(sql, request);
      if ('error' in set) return json(set, 400);
      process.stdout.write(`gm ${account.login} gave a set +${body.level} to ${body.character}: ${set.given.join(', ')}\n`);
      return json(set);
    }
    const result = await giveItem(sql, request);
    if ('error' in result) return json(result, 400);
    process.stdout.write(`gm ${account.login} gave ${result.name} +${body.level} to ${body.character} (slot ${result.slot})\n`);
    return json(result);
  }
  return json({ error: 'No encontrado.' }, 404);
}

const RECOVERY_SENT = 'Si la cuenta o el e-mail existen y tienen un e-mail cargado, te mandamos un mail con los pasos. Revisá también la carpeta de spam.';

/** "Forgot my password / account": mails every matching account a one-use link. Same answer either way. */
async function recover(req: Request, ip: string): Promise<Response> {
  if (!MAIL_API_KEY || !MAIL_FROM || !SITE_URL) return json({ error: 'La recuperación de cuentas todavía no está activada. Escribile a un GM.' }, 503);
  if (recoveries.hammering(bucketFor(ip))) return json({ error: 'Pediste demasiadas veces. Esperá un rato.' }, 429);
  const body = await readJson(req);
  const ask = typeof body?.ask === 'string' ? body.ask.trim().slice(0, 100) : '';
  if (!ask) return json({ error: 'Escribí tu cuenta o tu e-mail.' }, 400);
  const byEmail = new Map<string, { login: string; link: string }[]>();
  for (const t of await recoveryTargets(sql, ask)) {
    const link = `${SITE_URL}/#restablecer=${recovery.issue(t.id)}`;
    byEmail.set(t.email, [...(byEmail.get(t.email) ?? []), { login: t.login, link }]);
  }
  for (const [email, accounts] of byEmail) await sendMail(MAIL_API_KEY, MAIL_FROM, email, recoveryMail(SITE_URL, NAME, accounts));
  return json({ ok: true, message: RECOVERY_SENT });
}

/** Sets the new password behind a recovery link, and spends the link. */
async function resetPassword(req: Request): Promise<Response> {
  const body = await readJson(req);
  const token = typeof body?.token === 'string' ? body.token : '';
  const accountId = token ? recovery.peek(token) : null;
  if (!accountId) return json({ error: 'El link venció o ya se usó. Pedí uno nuevo.' }, 400);
  const problem = passwordProblem(body?.password);
  if (problem) return json({ error: problem }, 400);
  const hash = await openMuHash(String(body?.password));
  await sql.begin('read write', tx => tx`UPDATE data."Account" SET "PasswordHash" = ${hash} WHERE "Id" = ${accountId}`);
  recovery.spend(token);
  const account = await accountHash(sql, accountId);
  process.stdout.write(`password reset by mail for ${account?.login ?? accountId}\n`);
  return json({ ok: true, login: account?.login ?? '' });
}

/** A logged-in player sets the account's e-mail; the current password confirms it is them. */
/** "Suscribirme": a Mercado Pago subscription for the account; the player authorizes it there. */
async function vipSubscribe(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  if (!MP.token || !SITE_URL) return json({ error: 'El pago del VIP todavía no está activado. Escribile a un GM.' }, 503);
  // Mercado Pago charges the account behind this e-mail, which need not be the game account's.
  const body = await readJson(req);
  const email = normalEmail(body?.email);
  if (!isEmail(email)) return json({ error: 'Escribí el e-mail de tu cuenta de Mercado Pago.' }, 400);
  const record = await vipRecord(sql, account.id);
  if (record.subscriptionId && record.autoRenew) return json({ error: 'Ya tenés la suscripción activa.' }, 400);
  // VIP still running (a cancelled renewal turned back on): the first charge waits until it ends.
  const start = record.until && record.until.getTime() > Date.now() ? record.until : undefined;
  try {
    const sub = await createSubscription(MP, account.id, email, start);
    await vipSetSubscription(sql, account.id, sub.id, false);
    process.stdout.write(`vip subscribe ${account.login} ${sub.id}\n`);
    return json({ url: sub.init_point });
  } catch (err) {
    process.stderr.write(`vip subscribe ${account.login} failed: ${err}\n`);
    return json({ error: 'Mercado Pago no respondió. Probá de nuevo en un rato.' }, 502);
  }
}

/** "Cancelar renovación": Mercado Pago stops charging; the VIP already paid runs to its end. */
async function vipCancel(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const record = await vipRecord(sql, account.id);
  if (!record.subscriptionId || !record.autoRenew) return json({ error: 'No tenés una renovación activa.' }, 400);
  try {
    await cancelSubscription(MP, record.subscriptionId);
    await vipSetSubscription(sql, account.id, record.subscriptionId, false);
    process.stdout.write(`vip cancel ${account.login} ${record.subscriptionId}\n`);
    return json({ ok: true });
  } catch (err) {
    process.stderr.write(`vip cancel ${account.login} failed: ${err}\n`);
    return json({ error: 'Mercado Pago no respondió. Probá de nuevo en un rato.' }, 502);
  }
}

/** Pays every open USDT order that TronGrid shows a transfer for (usdt.ts); asks TronGrid at most every 15 s. */
let usdtAskedAt = 0;
async function usdtSettle(): Promise<void> {
  const now = Date.now();
  if (!USDT.address || now - usdtAskedAt < 15_000) return;
  const open = usdtOrders.open(now - USDT_ORDER_KEEP_MS);
  if (!open.length) return;
  usdtAskedAt = now;
  const transfers = await fetchTransfers(USDT.address, Math.min(...open.map(o => o.createdAt)));
  let shopPaid = false;
  for (const { orderId, txid } of matchOrders(open, transfers, USDT.address, usdtOrders.usedTxids())) {
    const order = open.find(o => o.id === orderId)!;
    if (order.shopOrder !== null) {
      shopPaid = shopOrders.markPaid(order.shopOrder, `usdt-${txid}`, now) || shopPaid;
      usdtOrders.markPaid(orderId, txid, now);
      process.stdout.write(`shop usdt paid order ${order.shopOrder} ${formatUsdt(order.micro)} ${txid}\n`);
      continue;
    }
    const until = await vipAddPaidMonth(sql, order.accountId, `usdt-${txid}`);
    usdtOrders.markPaid(orderId, txid, now);
    process.stdout.write(`vip usdt paid ${order.accountId} ${formatUsdt(order.micro)} ${txid} until ${until?.toISOString() ?? 'repeat'}\n`);
  }
  if (shopPaid) await shopDeliver();
}

/** Puts every paid shop order on its character; one still in the game waits (OpenMU would overwrite it). */
let shopDelivering = false;
async function shopDeliver(): Promise<void> {
  const waiting = shopOrders.waiting();
  if (!waiting.length || shopDelivering || !OPENMU_API_URL) return;
  shopDelivering = true;
  try {
    const online = await onlinePlayers(OPENMU_API_URL);
    if (!online) return;
    const inGame = new Set(online.map(n => n.toLowerCase()));
    for (const o of waiting) {
      const [ch] = await sql`SELECT "Name" AS name FROM data."Character" WHERE "Id" = ${o.characterId}`;
      if (ch && inGame.has(String(ch.name).toLowerCase())) { shopOrders.note(o.id, 'Desconectá el personaje para recibirlo.'); continue; }
      const done = await applyOrder(sql, o.characterId, o.product as ProductId, o.param, SHOP.pointsPerReset);
      if ('error' in done) { shopOrders.note(o.id, done.error); continue; }
      shopOrders.markApplied(o.id, Date.now());
      process.stdout.write(`shop applied order ${o.id} ${o.product} ${o.param} to ${o.character}\n`);
    }
  } finally {
    shopDelivering = false;
  }
}
setInterval(() => shopDeliver().catch(err => console.error('site shop delivery failed:', err)), 60_000).unref();
setInterval(() => shopOrders.prune(Date.now()), 60 * 60_000).unref();

/** The GM panel's shop log: the month's paid orders with the account, what was bought and whether it arrived. */
async function shopLog() {
  const orders = shopOrders.recent(Date.now());
  const ids = [...new Set(orders.map(o => o.accountId))];
  const accounts = ids.length ? await sql`SELECT "Id" AS id, "LoginName" AS login FROM data."Account" WHERE "Id" = ANY(${ids}::uuid[])` : [];
  const login = new Map(accounts.map(a => [String(a.id), String(a.login)]));
  return orders.map(o => ({
    at: new Date(o.paidAt ?? o.createdAt).toISOString(),
    character: o.character,
    account: login.get(o.accountId) ?? '?',
    product: isProduct(o.product) ? PRODUCTS[o.product].title : o.product,
    param: o.param,
    method: o.method,
    price: o.price,
    delivered: o.appliedAt !== null,
    note: o.note,
  }));
}

/** The shop page: what is for sale, the account's characters and its purchases. */
async function shopView(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const characters = await accountCharacters(sql, account.id);
  const inGame = new Set(((OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null) ?? []).map(n => n.toLowerCase()));
  const extra = await Promise.all(characters.map(async c => {
    const found = await shopCharacter(sql, account.id, c.name);
    return { name: c.name, class: c.class, level: c.level, online: inGame.has(c.name.toLowerCase()), isMaster: found?.state.isMaster ?? false, family: found?.state.family ?? 0,
      masterBought: found ? shopOrders.paidCount(found.id, 'masterPoints') * MASTER_PACK : 0 };
  }));
  const orders = shopOrders.mine(account.id).map(o => ({ id: o.id, product: o.product, param: o.param, character: o.character, paidAt: o.paidAt, appliedAt: o.appliedAt, note: o.note }));
  return json({ on: SHOP.on, mp: Boolean(MP.token && SITE_URL), usdt: Boolean(USDT.address), products: PRODUCTS, characters: extra, orders, goldFenrirs: await goldFenrirCount(sql) });
}

/** "Comprar": checks the order for the character, then hands back where to pay it. */
async function shopOrder(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  if (!SHOP.on) return json({ error: 'La tienda no está abierta.' }, 503);
  const body = await readJson(req);
  const product = body?.product;
  const method = body?.method === 'usdt' ? 'usdt' : 'mp';
  if (!isProduct(product)) return json({ error: 'Elegí qué comprar.' }, 400);
  if (method === 'mp' && !(MP.token && SITE_URL)) return json({ error: 'El pago con Mercado Pago no está activado.' }, 503);
  if (method === 'usdt' && !USDT.address) return json({ error: 'El pago con USDT no está activado.' }, 503);
  const ch = await shopCharacter(sql, account.id, String(body?.character ?? ''));
  if (!ch) return json({ error: 'Elegí uno de tus personajes.' }, 400);
  // In the game OpenMU would overwrite the change, so the player logs out before paying.
  const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
  if (online?.some(n => n.toLowerCase() === ch.name.toLowerCase())) return json({ error: `${ch.name} está conectado. Desconectalo del juego y después comprá.` }, 409);
  ch.state.masterBought = shopOrders.paidCount(ch.id, 'masterPoints') * MASTER_PACK;
  const checked = checkOrder(product, { level: body?.level, name: body?.name, family: body?.family }, ch.state);
  if ('error' in checked) return json(checked, 400);
  if (product === 'rename' && await nameTaken(sql, checked.param)) return json({ error: `El nombre "${checked.param}" ya lo usa otro personaje.` }, 400);
  const noRoom = await shopRoom(sql, ch.id, product);
  if (noRoom) return json({ error: noRoom }, 409);
  const p = PRODUCTS[product];
  const now = Date.now();
  const id = shopOrders.create({ accountId: account.id, characterId: ch.id, character: ch.name, product, param: checked.param, method, price: method === 'mp' ? p.ars : p.usdt }, now);
  if (method === 'usdt') {
    const micro = pickAmount(p.usdt, new Set(usdtOrders.open(now - USDT_ORDER_KEEP_MS).map(o => o.micro)));
    if (micro === null) return json({ error: 'Hay muchos pagos en curso. Probá de nuevo en un rato.' }, 503);
    usdtOrders.create(account.id, micro, now, id);
    process.stdout.write(`shop order ${id} ${account.login} ${product} ${checked.param} usdt ${formatUsdt(micro)}\n`);
    return json({ id, address: USDT.address, amount: formatUsdt(micro), until: now + USDT_ORDER_SHOW_MS });
  }
  try {
    const pref = await createPreference(MP, id, `${p.title} - ${ch.name}`, p.ars);
    process.stdout.write(`shop order ${id} ${account.login} ${product} ${checked.param} mp\n`);
    return json({ id, url: pref.init_point });
  } catch (err) {
    process.stderr.write(`shop order ${id} mp failed: ${err}\n`);
    return json({ error: 'Mercado Pago no respondió. Probá de nuevo en un rato.' }, 502);
  }
}

/** "Ya pagué": looks for the payment now and says where the order is. */
async function shopCheck(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const body = await readJson(req);
  const order = shopOrders.get(Number(body?.id));
  if (!order || order.accountId !== account.id) return json({ error: 'No encontramos ese pedido.' }, 404);
  try {
    if (!order.paidAt && order.method === 'usdt') await usdtSettle();
    if (!order.paidAt && order.method === 'mp' && body?.paymentId) await shopMpPayment(String(body.paymentId));
    await shopDeliver();
  } catch (err) {
    process.stderr.write(`shop check ${order.id} failed: ${err}\n`);
  }
  const now = shopOrders.get(order.id)!;
  return json({ paid: Boolean(now.paidAt), applied: Boolean(now.appliedAt), note: now.note });
}

/** A Mercado Pago one-time payment: when approved for a shop order at its price, the order is paid. */
async function shopMpPayment(paymentId: string): Promise<void> {
  const pay = await getPayment(MP, paymentId);
  const id = shopOrderOf(pay.external_reference);
  const order = id === null ? null : shopOrders.get(id);
  if (!order || order.method !== 'mp' || shopPaymentFor(pay, order.price) !== order.id) return;
  if (shopOrders.markPaid(order.id, `mp-${pay.id}`, Date.now())) process.stdout.write(`shop mp paid order ${order.id} payment ${pay.id}\n`);
}
setInterval(() => usdtSettle().catch(err => console.error('site usdt check failed:', err)), 2 * 60_000).unref();

/** "Pagar con USDT": the account's order (its own amount) and where to send it. */
async function usdtOrder(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  if (!USDT.address) return json({ error: 'El pago con USDT no está activado.' }, 503);
  const now = Date.now();
  let order = usdtOrders.current(account.id, now - USDT_ORDER_SHOW_MS);
  if (!order) {
    const micro = pickAmount(USDT.price, new Set(usdtOrders.open(now - USDT_ORDER_KEEP_MS).map(o => o.micro)));
    if (micro === null) return json({ error: 'Hay muchos pagos en curso. Probá de nuevo en un rato.' }, 503);
    order = usdtOrders.create(account.id, micro, now);
  }
  return json({ address: USDT.address, amount: formatUsdt(order.micro), until: order.createdAt + USDT_ORDER_SHOW_MS });
}

/** "Ya pagué": looks on TronGrid now and says whether the account's order is paid. */
async function usdtCheck(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  try {
    await usdtSettle();
  } catch (err) {
    process.stderr.write(`vip usdt check ${account.login} failed: ${err}\n`);
    return json({ error: 'No se pudo revisar la red TRON. Probá de nuevo en un rato.' }, 502);
  }
  const open = usdtOrders.current(account.id, Date.now() - USDT_ORDER_KEEP_MS);
  return json({ paid: !open, vip: await vipOf(sql, account.id) });
}

/** Mercado Pago's notifications: a subscription changed, or a monthly charge happened. Signed (mp.ts). */
async function mpWebhook(req: Request, url: URL): Promise<Response> {
  const body = await readJson(req);
  const data = body?.data as { id?: unknown } | undefined;
  const dataId = url.searchParams.get('data.id') ?? (data?.id === undefined ? '' : String(data.id));
  const type = String(body?.type ?? url.searchParams.get('type') ?? '');
  // A shop payment: Mercado Pago itself is asked whether it is real, so the notice needs no signature.
  const topic = type || url.searchParams.get('topic') || '';
  if (topic === 'payment') {
    const paymentId = dataId || url.searchParams.get('id') || '';
    try {
      if (paymentId) await shopMpPayment(paymentId);
      await shopDeliver();
    } catch (err) {
      process.stderr.write(`mp webhook payment ${paymentId} failed: ${err}\n`);
      return json({ error: 'reintentar' }, 500);
    }
    return json({ ok: true });
  }
  const signed = signatureValid(MP.webhookSecret, req.headers.get('x-signature'), req.headers.get('x-request-id'), dataId);
  process.stdout.write(`mp webhook in: type=${type} id=${dataId} signed=${signed} query=${url.search}\n`);
  if (!signed) return json({ error: 'firma inválida' }, 401);
  try {
    if (type === 'subscription_preapproval') {
      const sub = await getSubscription(MP, dataId);
      if (sub.external_reference) await vipSetSubscription(sql, sub.external_reference, sub.id, sub.status === 'authorized');
    } else if (type === 'subscription_authorized_payment') {
      const pay = await getAuthorizedPayment(MP, dataId);
      if (paymentApproved(pay)) {
        const sub = await getSubscription(MP, pay.preapproval_id);
        if (sub.external_reference) {
          const until = await vipAddPaidMonth(sql, sub.external_reference, `ap-${pay.id}`);
          if (until) process.stdout.write(`vip paid ${sub.external_reference} until ${until.toISOString()}\n`);
        }
      } else if (paymentPending(pay)) {
        process.stdout.write(`mp payment ${pay.id} still ${pay.status}/${pay.payment?.status ?? '-'}; asking for the notice again\n`);
        return json({ error: 'reintentar' }, 500);
      }
    }
  } catch (err) {
    process.stderr.write(`mp webhook ${type} ${dataId} failed: ${err}\n`);
    return json({ error: 'reintentar' }, 500);
  }
  return json({ ok: true });
}

/** A logged-in player changes the password; the current one confirms it is them. The session moves to the new one. */
async function setPassword(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const body = await readJson(req);
  const row = await accountHash(sql, account.id);
  if (!row || typeof body?.password !== 'string' || !(await bcrypt.compare(body.password, row.hash))) return json({ error: 'La contraseña actual no es correcta.' }, 401);
  const problem = passwordProblem(body?.newPassword);
  if (problem) return json({ error: problem }, 400);
  const hash = await openMuHash(String(body?.newPassword));
  await sql.begin('read write', tx => tx`UPDATE data."Account" SET "PasswordHash" = ${hash} WHERE "Id" = ${account.id}`);
  process.stdout.write(`password changed from the site by ${account.login}
`);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(issue(SECRET, account.id, hash), SECURE_COOKIE) });
}

/** "Mover personaje": one of the player's characters to a town, only while the account is out of the game. */
async function moveOwnCharacter(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const body = await readJson(req);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 10 || !isTown(body?.town)) return json({ error: 'Elegí un personaje y una ciudad.' }, 400);
  const online = OPENMU_API_URL ? await onlinePlayers(OPENMU_API_URL) : null;
  if (!online) return json({ error: 'No pude ver quién está conectado. Probá de nuevo en un rato.' }, 503);
  const mine = (await characterNames(sql, account.id)).map(n => n.toLowerCase());
  if (online.some(n => mine.includes(n.toLowerCase()))) return json({ error: 'Salí del juego primero (con todos tus personajes) y probá de nuevo.' }, 409);
  const moved = await moveCharacter(sql, account.id, name, body.town);
  if ('error' in moved) return json(moved, 400);
  process.stdout.write(`${account.login} moved ${moved.name} to ${moved.town}
`);
  return json(moved);
}

async function setEmail(req: Request): Promise<Response> {
  const account = await sessionAccount(req);
  if (!account) return notLoggedIn();
  const body = await readJson(req);
  const email = normalEmail(body?.email);
  if (!isEmail(email)) return json({ error: 'Escribí un e-mail válido.' }, 400);
  const row = await accountHash(sql, account.id);
  if (!row || typeof body?.password !== 'string' || !(await bcrypt.compare(body.password, row.hash))) return json({ error: 'La contraseña no es correcta.' }, 401);
  await sql.begin('read write', tx => tx`UPDATE data."Account" SET "EMail" = ${email} WHERE "Id" = ${account.id}`);
  return json({ ok: true, email });
}

async function login(req: Request, ip: string): Promise<Response> {
  if (!SECRET) return json({ error: 'El inicio de sesión no está disponible.' }, 503);
  if (logins.hammering(bucketFor(ip))) return json({ error: 'Demasiados intentos. Esperá unos minutos.' }, 429);
  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Pedido inválido.' }, 400);
  }
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || username.length > 10 || password.length > 20) return json({ error: 'Usuario o contraseña incorrectos.' }, 401);

  const account = await findAccount(sql, username);
  const ok = await bcrypt.compare(password, account?.hash ?? DUMMY_HASH);
  if (!account || !ok) return json({ error: 'Usuario o contraseña incorrectos.' }, 401);
  if (account.state >= 4) return json({ error: 'Esta cuenta está bloqueada.' }, 403);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(issue(SECRET, account.id, account.hash), SECURE_COOKIE) });
}

Bun.serve({
  port: PORT,
  hostname: HOSTNAME,
  async fetch(req, server) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
        return new Response(INDEX, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS } });
      }
      if (req.method === 'GET' && path === '/robots.txt') {
        return new Response(`User-agent: *
Allow: /
Sitemap: ${SITE_URL}/sitemap.xml
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      if (req.method === 'GET' && path === '/sitemap.xml') {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url></urlset>
`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
      }
      const asset = STATIC[path];
      if (req.method === 'GET' && asset) {
        // Small files: always revalidated, so a deploy shows at once; only the logo is kept a while.
        const caching = path.endsWith('.png') || path === '/logo.webp' || path === '/favicon.ico' ? 'public, max-age=3600' : 'no-cache';
        return new Response(Bun.file(asset.file), { headers: { 'Content-Type': asset.type, 'Cache-Control': caching, ...SECURITY_HEADERS } });
      }
      if (req.method === 'GET' && path === '/api/ranking/pk') return json(await cached('pk', () => pkRanking(sql)));
      if (req.method === 'GET' && path === '/api/ranking/resets') return json(await cached('resets', () => resetRanking(sql)));
      if (req.method === 'GET' && path === '/api/ranking/pk-month') return json(await cached('pk-month', () => monthly.pk()));
      if (req.method === 'GET' && path === '/api/ranking/heroes') return json(await cached('heroes', () => heroRanking(sql)));
      if (req.method === 'GET' && path === '/api/ranking/heroes-month') return json(await cached('heroes-month', () => monthly.heroes()));
      if (req.method === 'GET' && path === '/api/ranking/resets-month') return json(await cached('resets-month', () => monthly.resets()));
      if (req.method === 'GET' && path === '/api/ranking/guilds') return json(await cached('guilds', () => guildRanking(sql)));
      if (req.method === 'GET' && path === '/api/ranking/guilds-month') return json(await cached('guilds-month', () => guildRanking(sql, monthStart(monthKey(Date.now())), MONTH_RANKING_SIZE)));
      if (req.method === 'GET' && path === '/api/me') {
        const account = await sessionAccount(req);
        if (!account) return json({ error: 'No iniciaste sesión.' }, 401);
        return json({ login: account.login, email: await accountEmail(sql, account.id), vip: await vipOf(sql, account.id), vipRenews: (await vipRecord(sql, account.id)).autoRenew, vipPrice: MP.price, vipPay: Boolean(MP.token), vipUsdt: USDT.address ? USDT.price : 0, shop: SHOP.on, moderator: account.moderator, chatBanned: account.chatBanned, characters: await accountCharacters(sql, account.id) });
      }
      if (req.method === 'GET' && path === '/api/reset') {
        const id = recovery.peek(url.searchParams.get('token') ?? '');
        const account = id ? await accountHash(sql, id) : null;
        return account ? json({ login: account.login }) : json({ error: 'El link venció o ya se usó. Pedí uno nuevo.' }, 400);
      }
      if (req.method === 'GET' && path === '/api/shop') return await shopView(req);
      if (req.method === 'GET' && path === '/api/online')return json({ online: await onlineCount() });
      if (req.method === 'GET' && path === '/api/news')return json(community.news());
      if (req.method === 'GET' || req.headers.get('content-type')?.startsWith('application/json')) {
        const gm = await gmRequest(path, req, url);
        if (gm) return gm;
      }
      if (req.method === 'GET' && (path === '/api/reports' || path === '/api/reports/all')) {
        const account = await sessionAccount(req);
        if (!account) return notLoggedIn();
        if (path === '/api/reports') return json(community.myReports(account.id));
        return account.moderator ? json(community.allReports()) : notAllowed();
      }
      if (req.method === 'GET' && path === '/api/chat') {
        if (!(await sessionAccount(req))) return notLoggedIn();
        return json(community.chat(Math.max(0, Number(url.searchParams.get('after')) || 0)));
      }
      // JSON only: a cross-site form cannot send it, and the cookie is SameSite=Strict besides.
      if (req.method === 'POST' && req.headers.get('content-type')?.startsWith('application/json')) {
        if (path === '/api/login') return await login(req, clientIp(req, server));
        if (path === '/api/logout') return json({ ok: true }, 200, { 'Set-Cookie': clearedCookie(SECURE_COOKIE) });
        if (path === '/api/recover') return await recover(req, clientIp(req, server));
        if (path === '/api/reset') return await resetPassword(req);
        if (path === '/api/mp/webhook') return await mpWebhook(req, url);
        if (path === '/api/vip/subscribe') return await vipSubscribe(req);
        if (path === '/api/vip/cancel') return await vipCancel(req);
        if (path === '/api/vip/usdt/order') return await usdtOrder(req);
        if (path === '/api/vip/usdt/check') return await usdtCheck(req);
        if (path === '/api/shop/order') return await shopOrder(req);
        if (path === '/api/shop/check') return await shopCheck(req);
        if (path === '/api/account/email' || path === '/api/account/password') {
          if (logins.hammering(bucketFor(clientIp(req, server)))) return json({ error: 'Demasiados intentos. Esperá unos minutos.' }, 429);
          return await (path === '/api/account/email' ? setEmail(req) : setPassword(req));
        }
        if (path === '/api/account/move') return await moveOwnCharacter(req);
        const answer = await communityPost(path, req);
        if (answer) return answer;
      }
      return json({ error: 'No encontrado.' }, 404);
    } catch (err) {
      // Never the database error itself: it would show the schema to anyone.
      console.error(`site ${req.method} ${path} failed:`, err);
      return json({ error: 'Algo falló. Probá de nuevo en un rato.' }, 500);
    }
  },
});

process.stdout.write(`site listening on ${HOSTNAME}:${PORT} (${NAME})${SECRET ? '' : ', SITE_SESSION_SECRET empty: logins refused'}\n`);
