// The site's page script: tabs by hash, rankings, news, reports and the account panel.
// Data goes in as text, never as HTML.
/* global document, window, location, fetch, FormData, setInterval, clearInterval */
const $ = sel => document.querySelector(sel);
const fmt = n => Number(n).toLocaleString('es-AR');
const when = at => new Date(at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
}

async function api(path, init) {
  const res = await fetch(path, { credentials: 'same-origin', ...init });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

const post = (path, data) =>
  api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

/** Who is logged in, from /api/me; null when nobody. */
let me = null;

async function loadMe() {
  const { ok, body } = await api('/api/me');
  me = ok ? body : null;
  return me;
}

/* ------------------------------------------------------------- rankings */

const loaded = new Set();

async function loadRanking(table) {
  const key = table.dataset.ranking;
  if (loaded.has(key)) return;
  table.replaceChildren(el('caption', {}, 'Cargando...'));
  const { ok, body } = await api(`/api/ranking/${key}`);
  if (!ok) {
    table.replaceChildren(el('caption', {}, body.error || 'No se pudo cargar el ranking.'));
    return;
  }
  loaded.add(key);
  if (key.startsWith('guilds')) return showGuilds(table, body);
  // Four tables a row: the class goes under the name, and the score is the one number.
  const head = el('tr', {}, el('th', {}, '#'), el('th', {}, 'Personaje'), el('th', { class: 'num' }, table.dataset.scoreLabel));
  const rows = body.map((c, i) =>
    el('tr', { class: i < 3 ? `top${i + 1}` : '' },
      el('td', {}, String(i + 1)),
      el('td', { class: 'name' }, c.name, el('small', {}, c.class)),
      el('td', { class: 'num' }, fmt(c[table.dataset.score]))
    )
  );
  table.replaceChildren(el('thead', {}, head), el('tbody', {}, ...rows));
  if (!rows.length) table.append(el('caption', {}, 'Todavía no hay nadie en este ranking. ¡Sé el primero!'));
}

/** The guilds: guild wars won, then their players' resets (site/server/queries.ts `guildRanking`). */
function showGuilds(table, body) {
  const head = el('tr', {}, el('th', {}, '#'), el('th', {}, 'Guild'), el('th', { class: 'num' }, 'Miembros'), el('th', { class: 'num' }, 'Guerras'), el('th', { class: 'num' }, 'Resets'));
  const rows = body.map((g, i) =>
    el('tr', { class: i < 3 ? `top${i + 1}` : '' },
      el('td', {}, String(i + 1)),
      el('td', { class: 'name' }, g.name, el('small', {}, g.master)),
      el('td', { class: 'num' }, fmt(g.members)),
      el('td', { class: 'num' }, fmt(g.wins)),
      el('td', { class: 'num' }, fmt(g.resets))
    )
  );
  table.replaceChildren(el('thead', {}, head), el('tbody', {}, ...rows));
  if (!rows.length) table.append(el('caption', {}, 'Ninguna guild ganó una guerra este mes todavía.'));
}

/* --------------------------------------------------------------- online */

async function loadOnline() {
  const { ok, body } = await api('/api/online');
  const n = ok ? body.online : null;
  $('#online').hidden = typeof n !== 'number';
  if (typeof n !== 'number') return;
  $('#online-count').textContent = fmt(n);
  $('#online-label').textContent = n === 1 ? 'jugador online' : 'jugadores online';
}

/* ----------------------------------------------------------------- news */

function newsItem(n, moderator) {
  const item = el('article', { class: 'news' },
    el('h3', {}, n.title),
    el('time', {}, when(n.at)),
    el('p', {}, n.body)
  );
  if (moderator) {
    const del = el('button', { class: 'link-danger', type: 'button' }, 'Borrar');
    del.addEventListener('click', async () => {
      if (!window.confirm('¿Borrar esta noticia?')) return;
      await post('/api/news/delete', { id: n.id });
      loadNews();
    });
    item.append(del);
  }
  return item;
}

async function loadNews() {
  const { ok, body } = await api('/api/news');
  const news = ok ? body : [];
  const moderator = !!me?.moderator;
  for (const list of document.querySelectorAll('[data-news-list]')) {
    const items = list.dataset.newsList === 'home' ? news.slice(0, 3) : news;
    list.replaceChildren(...(items.length ? items.map(n => newsItem(n, moderator && list.dataset.newsList === 'all')) : [el('p', { class: 'hint' }, 'Todavía no hay noticias.')]));
  }
  $('#home-news').hidden = news.length === 0;
}

/* -------------------------------------------------------------- reports */

const REPORT_KIND = { bug: 'Bug', player: 'Jugador', migration: 'Migración', other: 'Otro' };
const REPORT_STATUS = { open: 'Pendiente', seen: 'Revisado', done: 'Resuelto' };

function reportItem(r, staff) {
  const head = `${REPORT_KIND[r.kind] || r.kind}${r.target ? `: ${r.target}` : ''}${staff ? ` (de ${r.login})` : ''}`;
  const item = el('article', { class: `news report-${r.status}` },
    el('h3', {}, head),
    el('time', {}, `${when(r.at)} · ${REPORT_STATUS[r.status] || r.status}`),
    el('p', {}, r.body)
  );
  // Only http(s) links reach here (the server checks), shown as a link that opens apart.
  if (r.link) item.append(el('p', {}, el('a', { href: r.link, target: '_blank', rel: 'noopener noreferrer nofollow' }, 'Ver prueba')));
  if (!staff) {
    if (r.reply) item.append(el('p', { class: 'ok' }, `Staff: ${r.reply}`));
    return item;
  }
  const status = el('select', {}, ...Object.entries(REPORT_STATUS).map(([v, t]) => el('option', { value: v }, t)));
  status.value = r.status;
  const reply = el('input', { maxlength: '500', placeholder: 'Respuesta para el jugador (opcional)' });
  reply.value = r.reply;
  const save = el('button', { class: 'btn btn-ghost', type: 'button' }, 'Guardar');
  save.addEventListener('click', async () => {
    await post('/api/reports/answer', { id: r.id, status: status.value, reply: reply.value });
    loadAllReports();
  });
  item.append(el('div', { class: 'report-answer' }, status, reply, save));
  return item;
}

async function loadMyReports() {
  const { ok, body } = await api('/api/reports');
  const list = ok ? body : [];
  $('#my-reports').replaceChildren(...(list.length ? list.map(r => reportItem(r, false)) : [el('p', { class: 'hint' }, 'Todavía no mandaste reportes.')]));
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthName = key => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

async function loadWinners() {
  const { ok, body } = await api('/api/gm/winners');
  const list = ok ? body : [];
  const rows = list.map(w => {
    const box = el('input', { type: 'checkbox' });
    box.checked = w.delivered;
    box.addEventListener('change', () => post('/api/gm/winners/deliver', { month: w.month, kind: w.kind, place: w.place, delivered: box.checked }));
    const what = w.kind === 'pk' ? `${fmt(w.score)} kills` : `${fmt(w.score)} resets`;
    return el('article', { class: `news ${w.delivered ? 'report-done' : 'report-open'}` },
      el('h3', {}, `${w.place}° ${w.kind === 'pk' ? 'PK' : 'Resets'}: ${w.name}`),
      el('time', {}, `${monthName(w.month)} · ${w.class} · ${what}`),
      el('label', { class: 'check' }, box, ' Premio entregado'));
  });
  $('#gm-winners').replaceChildren(...(rows.length ? rows : [el('p', { class: 'hint' }, 'Todavía no terminó ningún mes.')]));
}

const dateAr = iso => new Date(iso).toLocaleDateString('es-AR');

/** How many have VIP now, and the search that says whether one account or character has it and until when. */
async function loadVip() {
  const { ok, body } = await api('/api/gm/vip');
  const n = ok ? body.count : 0;
  $('#vip-count').textContent = n === 1 ? 'Hay 1 cuenta VIP.' : `Hay ${fmt(n)} cuentas VIP.`;
}

async function vipFind(e) {
  e.preventDefault();
  const name = new FormData(e.target).get('name').trim();
  const { ok, body } = await api(`/api/gm/vip/find?name=${encodeURIComponent(name)}`);
  $('#vip-find-answer').textContent = ok ? body.answer : body.error || 'No se pudo buscar.';
}

async function loadBans() {
  const { ok, body } = await api('/api/gm/bans');
  const rows = (ok ? body : []).map(b => {
    const button = el('button', { class: 'btn btn-ghost', type: 'button' }, 'Desbanear');
    button.addEventListener('click', async () => {
      button.disabled = true;
      $('#bans-error').textContent = '';
      const res = await post('/api/gm/unban', { name: b.name });
      if (!res.ok) { $('#bans-error').textContent = res.body.error || 'No se pudo.'; button.disabled = false; return; }
      loadBans();
    });
    const when = b.bannedAt ? ` · ${dateAr(b.bannedAt)}` : '';
    return el('article', { class: 'news report-open ban-row' },
      el('div', {}, el('h3', {}, `${b.name} (cuenta ${b.account})`), el('time', {}, `${b.reason}${when}`)),
      button);
  });
  $('#gm-bans').replaceChildren(...(rows.length ? rows : [el('p', { class: 'hint' }, 'No hay personajes baneados.')]));
}

/** The shop log (site/server/main.ts `shopLog`): what was paid in the shop this month and whether it arrived. */
async function loadShopLog() {
  const { ok, body } = await api('/api/gm/shop-log');
  const rows = (ok ? body : []).map(o => el('p', {},
    el('b', {}, o.character), ` (cuenta ${o.account}) compró `, el('b', {}, o.product), o.param ? ` (${o.param})` : '',
    ` · ${o.method === 'usdt' ? `${o.price} USDT` : `${fmt(o.price)} Mercado Pago`} · ${when(o.at)} · `,
    o.delivered ? 'entregado' : `sin entregar${o.note ? `: ${o.note}` : ''}`));
  $('#shop-log').replaceChildren(...(rows.length ? rows : [el('p', { class: 'hint' }, 'Nadie compró en la tienda este mes.')]));
}

/** The NPC log (site/server/npcLog.ts): who found the hidden merchants. */
async function loadNpcLog() {
  const { ok, body } = await api('/api/gm/npc-log');
  const log = ok ? body : { encounters: [] };
  const found = log.encounters.map(e => el('p', {}, el('b', {}, e.character), ` (cuenta ${e.account}) encontró al `, el('b', {}, e.npc), ` · ${when(e.at)}`));
  $('#npc-encounters').replaceChildren(...(found.length ? found : [el('p', { class: 'hint' }, 'Nadie los encontró todavía.')]));
}

async function vipSave(e) {
  e.preventDefault();
  const form = new FormData(e.target);
  $('#vip-error').textContent = '';
  $('#vip-ok').textContent = '';
  const { ok, body } = await post('/api/gm/vip', { login: String(form.get('login')).trim(), days: Number(form.get('days')) });
  if (!ok) { $('#vip-error').textContent = body.error || 'No se pudo.'; return; }
  $('#vip-ok').textContent = body.until ? `Listo: ${body.login} es VIP hasta el ${dateAr(body.until)}.` : `Listo: ${body.login} ya no es VIP.`;
  loadVip();
}

async function loadAllReports() {
  const { ok, body } = await api('/api/reports/all');
  const list = ok ? body : [];
  $('#all-reports').replaceChildren(...(list.length ? list.map(r => reportItem(r, true)) : [el('p', { class: 'hint' }, 'No hay reportes.')]));
}

async function showCommunity() {
  await loadMe();
  $('#report-login').hidden = !!me;
  $('#report-box').hidden = !me;
  if (me) loadMyReports();
}

/* -------------------------------------------------------------- account */

function characterCard(c) {
  const stats = [['Fuerza', c.strength], ['Agilidad', c.agility], ['Vitalidad', c.vitality], ['Energía', c.energy]];
  if (c.leadership) stats.push(['Comando', c.leadership]);
  return el('article', { class: 'card' },
    el('h2', {}, c.name),
    el('p', { class: 'class' }, c.class),
    el('dl', {},
      el('dt', {}, 'Nivel'), el('dd', {}, fmt(c.level)),
      el('dt', {}, 'Resets'), el('dd', {}, fmt(c.resets)),
      el('dt', {}, 'Kills PK'), el('dd', {}, fmt(c.kills)),
      el('dt', {}, 'Mapa'), el('dd', {}, c.map || '-'),
      ...stats.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, fmt(value))])
    )
  );
}

/** What the header and home show for who is logged in: the account tab's name and the GM tab. */
function applySession() {
  $('#account-tab').textContent = me ? 'Mi cuenta' : 'Iniciar sesión';
  $('#vip-btn').hidden = !me || (!me.vipPay && !me.vipUsdt && !me.vip);
  $('#gm-tab').hidden = !me?.moderator;
  $('#shop-tab').hidden = !me?.shop;
}

/** The VIP box on Mi cuenta: what the player has and the one button that changes it. */
function showVip() {
  const price = '$' + fmt(me.vipPrice);
  const until = me.vip ? new Date(me.vip.until).toLocaleDateString('es-AR') : '';
  let text;
  let subscribe = '';
  let cancel = false;
  if (me.vip && me.vipRenews) { text = `⭐ VIP activo. Se renueva solo el ${until} (${price}).`; cancel = true; }
  else if (me.vip) { text = `⭐ VIP activo hasta el ${until}. No se va a renovar.`; subscribe = 'Volver a activar la renovación'; }
  else if (me.vipRenews) { text = '⭐ Tu suscripción está activa: el VIP se enciende cuando Mercado Pago confirme el pago.'; cancel = true; }
  else {
    const prices = [me.vipPay && `${price} (Argentina)`, me.vipUsdt && `${me.vipUsdt} USDT (internacional)`].filter(Boolean).join(' o ');
    text = `⭐ VIP: ${prices} por mes. Experiencia x999, joyas al doble y reset en nivel 350 con 600 puntos por reset.`;
    subscribe = 'Suscribirme';
  }
  if (!me.vipPay) subscribe = '';
  $('#vip-box').hidden = !me.vip && !me.vipRenews && !me.vipPay && !me.vipUsdt;
  $('#vip-status').textContent = text;
  // Each button opens its own panel; USDT pays one month at a time, so it shows whenever nothing renews by itself.
  $('#vip-mp').hidden = !subscribe;
  $('#vip-usdt').hidden = !me.vipUsdt || me.vipRenews;
  $('#vip-mp-box').hidden = true;
  $('#vip-usdt-box').hidden = true;
  $('#vip-mp-price').textContent = price;
  $('#vip-subscribe').textContent = subscribe || 'Suscribirme';
  if (subscribe && !$('#vip-email').value) $('#vip-email').value = me.email || '';
  $('#vip-cancel').hidden = !cancel;
  $('#vip-pay-error').textContent = '';
}

/** "Mercado Pago (Argentina)": opens the subscription panel and closes the USDT one. */
function mpOpen() {
  $('#vip-pay-error').textContent = '';
  $('#vip-usdt-box').hidden = true;
  $('#vip-mp-box').hidden = false;
}

async function vipPay(path) {
  $('#vip-pay-error').textContent = '';
  if (path === '/api/vip/cancel' && !confirm('¿Cancelar la renovación? Seguís siendo VIP hasta la fecha que ya pagaste.')) return;
  const { ok, body } = await post(path, path === '/api/vip/subscribe' ? { email: $('#vip-email').value.trim() } : {});
  if (!ok) { $('#vip-pay-error').textContent = body.error || 'No se pudo.'; return; }
  if (body.url) { location.href = body.url; return; }
  showAccount();
}

/** "Pagar con USDT": shows this account's own amount and the address to send it to. */
async function usdtOrder() {
  $('#vip-pay-error').textContent = '';
  const { ok, body } = await post('/api/vip/usdt/order', {});
  if (!ok) { $('#vip-pay-error').textContent = body.error || 'No se pudo.'; return; }
  $('#vip-usdt-amount').textContent = body.amount;
  $('#vip-usdt-amount2').textContent = body.amount;
  usdtLock('vip');
  $('#vip-usdt-address').textContent = body.address;
  $('#vip-usdt-until').textContent = new Date(body.until).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  $('#vip-usdt-ok').textContent = '';
  $('#vip-mp-box').hidden = true;
  $('#vip-usdt-box').hidden = false;
}

async function usdtCheck() {
  $('#vip-pay-error').textContent = '';
  $('#vip-usdt-ok').textContent = 'Buscando tu pago en la red TRON...';
  const { ok, body } = await post('/api/vip/usdt/check', {});
  if (!ok) { $('#vip-usdt-ok').textContent = ''; $('#vip-pay-error').textContent = body.error || 'No se pudo.'; return; }
  if (body.paid) { showAccount(); return; }
  $('#vip-usdt-ok').textContent = 'Todavía no llegó. Puede tardar unos minutos; cuando llegue se activa solo, aunque cierres la página.';
}

/** The shop: the products as cards for the picked character, and the account's purchases. */
const CLASS_FAMILIES = ['Dark Wizard', 'Dark Knight', 'Elfa', 'Magic Gladiator', 'Dark Lord', 'Summoner', 'Rage Fighter'];
const SHOP_ORDER = ['vip', 'resets', 'resets30', 'resets60', 'resets120', 'level', 'masterPoints', 'masterReset', 'rename', 'classChange',
  'kundun', 'kundun5', 'kundun10', 'kundun20', 'jewels30', 'jewels60', 'jewels120', 'fenrirGold'];
/** Bag squares each item product needs (server/shop.ts ITEM_PACKS). */
const ITEM_SLOTS = { kundun: 1, kundun5: 5, kundun10: 10, kundun20: 20, jewels30: 5, jewels60: 10, jewels120: 20 };
const JEWEL_EACH = { jewels30: 30, jewels60: 60, jewels120: 120 };
let shop = null;
let shopPending = null;
let shopUrl = '';

async function showShop() {
  const { ok, body } = await api('/api/shop');
  if (!ok) { $('#shop-grid').replaceChildren(el('p', { class: 'hint' }, body.error || 'No se pudo cargar la tienda.')); return; }
  shop = body;
  const picked = $('#shop-char').value;
  $('#shop-char').replaceChildren(...shop.characters.map(c => el('option', { value: c.name }, `${c.name} (${c.class}, nivel ${c.level})`)));
  if (picked) $('#shop-char').value = picked;
  shopCards();
  $('#shop-orders').replaceChildren(...(shop.orders.length ? shop.orders.map(o => el('p', {},
    `${shop.products[o.product]?.title ?? o.product}${o.param ? ` (${o.product === 'classChange' ? CLASS_FAMILIES[o.param] : o.param})` : ''} para ${o.character}: `,
    el('b', {}, o.appliedAt ? 'entregado' : `pagado, falta entregar${o.note ? ` (${o.note})` : ''}`))) : [el('p', { class: 'hint' }, 'Todavía no compraste nada.')]));
  shopReturn();
}

function shopCards() {
  const ch = shop.characters.find(c => c.name === $('#shop-char').value);
  $('#shop-online').hidden = !ch?.online;
  $('#shop-online').textContent = ch?.online ? `${ch.name} está conectado: desconectalo del juego para poder comprarle algo.` : '';
  // A product the server does not sell (yet) is left out rather than breaking the page.
  $('#shop-grid').replaceChildren(...SHOP_ORDER.map(id => (id === 'vip' ? vipCard() : ch && shop.products[id] ? shopCard(id, ch) : null)).filter(Boolean));
  if (!ch) $('#shop-grid').append(el('p', { class: 'hint' }, 'Creá un personaje en el juego para comprarle resets, niveles y más.'));
}

/** The VIP is the account's, not a character's: the same subscription and USDT month as on Mi cuenta. */
function vipCard() {
  if (!me || (!me.vipPay && !me.vipUsdt)) return null;
  const card = el('div', { class: 'shop-card' }, el('h3', {}, 'VIP (1 mes)'),
    el('p', { class: 'price' }, [me.vipPay && `$${fmt(me.vipPrice)} por mes`, me.vipUsdt && `${me.vipUsdt} USDT`].filter(Boolean).join(' o ')),
    el('p', { class: 'hint' }, me.vip ? `Ya sos VIP hasta el ${new Date(me.vip.until).toLocaleDateString('es-AR')}${me.vipRenews ? ' y se renueva solo.' : '. Podés sumar otro mes.'}` : 'Experiencia x999, joyas al doble y reset en nivel 350 con 600 puntos por reset.'));
  const buttons = el('div', { class: 'actions' });
  const add = (label, run) => { const b = el('button', { class: 'btn btn-play', type: 'button' }, label); b.addEventListener('click', run); buttons.append(b); };
  if (me.vipPay && !me.vipRenews) add('Mercado Pago (Argentina)', () => shopVip('mp'));
  if (me.vipUsdt && !me.vipRenews) add('USDT (Internacional)', () => shopVip('usdt'));
  card.append(buttons);
  return card;
}

function shopCard(id, ch) {
  const p = shop.products[id];
  const card = el('div', { class: id === 'fenrirGold' ? 'shop-card shop-premium' : 'shop-card' }, el('h3', {}, p.title), el('p', { class: 'price' }, `$${fmt(p.ars)} o ${p.usdt} USDT`));
  let input = null;
  let blocked = '';
  if (id === 'fenrirGold') {
    card.append(el('p', {}, 'Colaboración premium al servidor. ¡Gracias por bancar el juego! 💛'),
      el('p', { class: 'shop-counter' }, `Fenrir Dorados en el server: ${fmt(shop.goldFenrirs ?? 0)}`),
      el('p', { class: 'hint' }, 'Necesita un lugar libre de 2x2 en el inventario antes de pagar.'));
  }
  if (id === 'level') {
    if (ch.level >= 400) blocked = 'Ya está en el nivel máximo.';
    else input = el('input', { type: 'number', min: String(ch.level + 1), max: '400', placeholder: 'Nivel (hasta 400)' });
  }
  if (id === 'rename') input = el('input', { type: 'text', maxlength: '10', placeholder: 'Nombre nuevo (3 a 10 letras o números)' });
  if (id === 'classChange') input = el('select', {}, ...CLASS_FAMILIES.map((n, i) => el('option', { value: String(i) }, n)).filter((_, i) => i !== ch.family));
  if (id === 'masterPoints') blocked = !ch.isMaster ? 'Solo para 3ra clase.' : ch.masterBought >= 200 ? 'Este personaje ya los compró.' : '';
  if (id === 'masterReset' && !ch.isMaster) blocked = 'Solo para 3ra clase.';
  if (id === 'classChange') card.append(el('p', { class: 'hint' }, 'Mantiene nivel, resets e items. Lo que tiene puesto pasa al inventario, así que tiene que haber lugar para todo antes de pagar. Los stats vuelven a la base y los puntos quedan libres.'));
  if (JEWEL_EACH[id]) card.append(el('p', { class: 'hint' }, `${JEWEL_EACH[id]} de cada una: Bless, Soul, Chaos, Life y Creation. Llegan en paquetes de 30 que se abren con Lahap (Lorencia 130, 121).`));
  if (ITEM_SLOTS[id]) card.append(el('p', { class: 'hint' }, `Necesita ${ITEM_SLOTS[id]} ${ITEM_SLOTS[id] === 1 ? 'lugar libre' : 'lugares libres'} en el inventario antes de pagar.`));
  if (blocked) { card.append(el('p', { class: 'hint' }, blocked)); return card; }
  if (input) card.append(input);
  const buttons = el('div', { class: 'actions' });
  const button = (method, label) => {
    const b = el('button', { class: 'btn btn-play', type: 'button' }, label);
    b.addEventListener('click', () => shopBuy(id, method, input?.value ?? ''));
    buttons.append(b);
  };
  if (shop.mp) button('mp', 'Mercado Pago (Argentina)');
  if (shop.usdt) button('usdt', 'USDT (Internacional)');
  card.append(buttons);
  return card;
}

/** Opens the pay box empty with a title; each way of paying fills its own part. */
function shopPayBox(title) {
  $('#shop-pay').hidden = false;
  for (const part of ['#shop-pay-vip', '#shop-pay-mp', '#shop-pay-usdt']) $(part).hidden = true;
  $('#shop-pay-ok').textContent = '';
  $('#shop-error').textContent = '';
  $('#shop-pay-title').textContent = title;
  $('#shop-pay').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** The address and "Ya pagué" stay hidden until the player ticks that they read how much has to arrive. */
function usdtLock(prefix) {
  $(`#${prefix}-usdt-ack`).checked = false;
  $(`#${prefix}-usdt-unlocked`).hidden = true;
}

function shopUsdt(body) {
  $('#shop-usdt-amount').textContent = body.amount;
  $('#shop-usdt-amount2').textContent = body.amount;
  usdtLock('shop');
  $('#shop-usdt-address').textContent = body.address;
  $('#shop-usdt-until').textContent = new Date(body.until).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  $('#shop-pay-usdt').hidden = false;
}

async function shopVip(method) {
  shopPayBox('VIP (1 mes) para tu cuenta');
  if (method === 'mp') {
    $('#shop-vip-price').textContent = `$${fmt(me.vipPrice)}`;
    if (!$('#shop-vip-email').value) $('#shop-vip-email').value = me.email || '';
    $('#shop-pay-vip').hidden = false;
    return;
  }
  const { ok, body } = await post('/api/vip/usdt/order', {});
  if (!ok) { $('#shop-error').textContent = body.error || 'No se pudo.'; return; }
  shopPending = 'vip';
  shopUsdt(body);
}

async function shopBuy(product, method, value) {
  const character = $('#shop-char').value;
  const extra = product === 'level' ? { level: Number(value) } : product === 'rename' ? { name: value.trim() } : product === 'classChange' ? { family: Number(value) } : {};
  shopPayBox(`${shop.products[product].title} para ${character}`);
  const { ok, body } = await post('/api/shop/order', { product, method, character, ...extra });
  if (!ok) { $('#shop-error').textContent = body.error || 'No se pudo.'; return; }
  shopPending = body.id;
  if (method === 'mp') {
    $('#shop-pay-ars').textContent = `$${fmt(shop.products[product].ars)}`;
    shopUrl = body.url;
    $('#shop-pay-mp').hidden = false;
    return;
  }
  shopUsdt(body);
}

async function shopCheck(id, paymentId) {
  if (id === 'vip') {
    $('#shop-pay-ok').textContent = 'Buscando tu pago...';
    const { ok, body } = await post('/api/vip/usdt/check', {});
    if (!ok) { $('#shop-pay-ok').textContent = ''; $('#shop-error').textContent = body.error || 'No se pudo.'; return; }
    $('#shop-pay-ok').textContent = body.paid ? '¡Listo! Ya sos VIP.' : 'Todavía no llegó. Puede tardar unos minutos; cuando llegue se activa solo, aunque cierres la página.';
    if (body.paid) { await loadMe(); shopCards(); }
    return;
  }
  $('#shop-error').textContent = '';
  $('#shop-pay-ok').textContent = 'Buscando tu pago...';
  const { ok, body } = await post('/api/shop/check', { id, paymentId });
  if (!ok) { $('#shop-pay-ok').textContent = ''; $('#shop-error').textContent = body.error || 'No se pudo.'; return; }
  $('#shop-pay-ok').textContent = body.applied ? '¡Listo! Ya llegó a tu personaje.'
    : body.paid ? `Pago recibido. ${body.note || 'Se entrega en un momento.'}`
    : 'Todavía no llegó. Puede tardar unos minutos; cuando llegue se entrega solo, aunque cierres la página.';
  if (body.paid) showShop();
}

/** Back from Mercado Pago: its query names the payment and the order (`shop-<id>`). */
function shopReturn() {
  const q = new URLSearchParams(location.search || location.hash.split('?')[1] || '');
  const ref = /^shop-(\d+)$/.exec(q.get('external_reference') || '');
  const paymentId = q.get('payment_id') || q.get('collection_id');
  if (!ref || !paymentId) return;
  window.history.replaceState(null, '', location.pathname + '#tienda');
  $('#shop-pay').hidden = false;
  $('#shop-pay-mp').hidden = true;
  $('#shop-pay-usdt').hidden = true;
  $('#shop-pay-title').textContent = 'Tu pago con Mercado Pago';
  shopCheck(Number(ref[1]), paymentId);
}

async function showAccount() {
  await loadMe();
  $('#login-box').hidden = !!me;
  $('#account').hidden = !me;
  applySession();
  if (!me) return;
  $('#account-name').textContent = me.login;
  showVip();
  $('#info-login').textContent = me.login;
  $('#info-email').textContent = me.email || 'Sin e-mail';
  $('#email-current').textContent = me.email
    ? 'Si olvidás la contraseña, te llega a ese e-mail.'
    : 'Cargá un e-mail para poder recuperar la cuenta si olvidás la contraseña.';
  for (const input of document.querySelectorAll('.tool-form input[name="username"]')) input.value = me.login;
  const picked = $('#move-name').value;
  $('#move-name').replaceChildren(...me.characters.map(c => el('option', { value: c.name }, c.name)));
  if (me.characters.some(c => c.name === picked)) $('#move-name').value = picked;
  $('#move-form').hidden = !me.characters.length;
  const cards = me.characters.map(characterCard);
  $('#characters').replaceChildren(...(cards.length ? cards : [el('p', { class: 'hint' }, 'Todavía no creaste personajes. ¡Entrá al juego y creá uno!')]));
}

/* ------------------------------------------------------------- GM panel */

let gmItem = null;

async function gmBrowse() {
  const group = $('#gm-group').value;
  const list = $('#gm-results');
  $('#gm-item').hidden = true;
  gmItem = null;
  list.hidden = group === '';
  if (group === '') return;
  const { ok, body } = await api(`/api/gm/items?group=${group}&family=${$('#gm-family').value}`);
  if (!ok) return;
  list.replaceChildren(...body.map(i => {
    const o = el('option', { value: i.id }, i.name);
    o.item = i;
    return o;
  }));
  if (!body.length) list.replaceChildren(el('option', { disabled: '' }, 'No hay ítems de este tipo para esa clase.'));
}

function checkbox(name, value, label, checked = false) {
  const input = el('input', { type: 'checkbox', name, value });
  input.checked = checked;
  return el('label', { class: 'check' }, input, ` ${label}`);
}

async function gmPick() {
  const option = $('#gm-results').selectedOptions[0];
  if (!option) return;
  gmItem = option.item;
  const { ok, body } = await api(`/api/gm/options?id=${gmItem.id}${$('#gm-group').value === 'ancients' ? '&set=ancient' : ''}`);
  if (!ok) return;
  $('#gm-item').hidden = false;
  $('#gm-item-name').textContent = gmItem.name;
  $('#gm-level').replaceChildren(...Array.from({ length: gmItem.maxLevel + 1 }, (_, l) => el('option', { value: String(l) }, `+${l}`)));
  $('#gm-level').value = String(gmItem.maxLevel);
  $('#gm-skill-row').hidden = !gmItem.hasSkill;
  $('#gm-skill-row input').checked = gmItem.hasSkill;
  const of = kind => body.filter(o => o.kind === kind);
  for (const kind of ['luck', 'excellent', 'wing']) {
    const box = $(`#gm-${kind}`);
    const legend = box.querySelector('legend');
    box.replaceChildren(legend, ...of(kind).map(o => checkbox('opt', o.id, o.label, true)));
    box.hidden = !of(kind).length;
  }
  // Fenrir: one kind per horn (Gold is several option lines with one number).
  const fenrir = $('#gm-fenrir');
  const kinds = [...new Map(of('fenrir').map(o => [o.number, o.label])).entries()];
  const radio = (value, label, checked) => {
    const input = el('input', { type: 'radio', name: 'fenrir', value });
    input.checked = checked;
    return el('label', { class: 'check' }, input, ` ${label}`);
  };
  fenrir.replaceChildren(fenrir.querySelector('legend'), radio('', 'Rojo: sin opción', !kinds.length), ...kinds.map(([n, label], i) => radio(String(n), label, i === kinds.length - 1)));
  fenrir.hidden = !kinds.length;
  gmItem.fenrirLines = of('fenrir');

  const extra = $('#gm-option');
  const lines = of('option');
  const pick = el('select', { name: 'optionId' }, el('option', { value: '' }, 'Ninguna'), ...lines.map(o => el('option', { value: o.id }, o.label)));
  const lvl = el('select', { name: 'optionLevel' });
  // Each line has its own top level (jewelry options have only level 1 on this server).
  const fillLevels = () => {
    const line = lines.find(o => o.id === pick.value);
    const top = line ? line.maxLevel : 1;
    lvl.replaceChildren(...Array.from({ length: top }, (_, i) => el('option', { value: String(i + 1) }, `Nivel ${i + 1}`)));
    lvl.value = String(top);
  };
  pick.addEventListener('change', fillLevels);
  if (lines.length) pick.value = lines[0].id;
  fillLevels();
  extra.replaceChildren(extra.querySelector('legend'), pick, lvl);
  extra.hidden = !lines.length;

  // Ancient: the set (or none), then its stat bonus +5 / +10 when the set has one.
  const anc = $('#gm-ancient');
  const sets = of('ancient');
  const setPick = el('select', { name: 'ancientId' }, el('option', { value: '' }, 'No ancient'), ...sets.map(o => el('option', { value: o.id }, o.label)));
  const bonus = el('select', { name: 'ancientLevel' });
  const fillBonus = () => {
    const set = sets.find(o => o.id === setPick.value);
    bonus.hidden = !set?.bonus;
    const stat = set?.bonusLabel ?? 'stat';
    bonus.replaceChildren(...[2, 1].map(l => el('option', { value: String(l) }, `${stat} +${l * 5}`)));
  };
  setPick.addEventListener('change', fillBonus);
  fillBonus();
  anc.replaceChildren(anc.querySelector('legend'), setPick, bonus);
  anc.hidden = !sets.length;
  // A whole ancient set: the set is the pick itself, only its bonus is asked.
  if ($('#gm-group').value === 'ancients') {
    setPick.replaceChildren(el('option', { value: gmItem.id }, gmItem.name));
    bonus.hidden = false;
    bonus.replaceChildren(...[2, 1].map(l => el('option', { value: String(l) }, `Bonus de stat +${l * 5}`)));
    anc.replaceChildren(anc.querySelector('legend'), setPick, bonus,
      checkbox('setLuck', 'on', 'Luck (en cada pieza que lo admita)', true),
      checkbox('setOption', 'on', 'Opción adicional al máximo', true));
    anc.hidden = false;
  }

  // Sockets: how many slots, then per slot a seed sphere (or empty) and its level 1-5.
  const box = $('#gm-sockets');
  const spheres = of('socket');
  const count = el('select', { name: 'socketCount' }, ...Array.from({ length: gmItem.sockets + 1 }, (_, n) => el('option', { value: String(n) }, n ? `${n} socket${n > 1 ? 's' : ''}` : 'Sin sockets')));
  count.value = String(gmItem.sockets);
  const rows = Array.from({ length: gmItem.sockets }, (_, i) => {
    const sphere = el('select', { name: `socket${i}` }, el('option', { value: '' }, 'Vacío'), ...spheres.map(o => el('option', { value: o.id }, o.label)));
    const level = el('select', { name: `socketLevel${i}` }, ...[1, 2, 3, 4, 5].map(l => el('option', { value: String(l) }, `Esfera nivel ${l}`)));
    level.value = '5';
    return el('div', { class: 'socket-row' }, `Socket ${i + 1}: `, sphere, level);
  });
  const showRows = () => rows.forEach((r, i) => { r.hidden = i >= Number(count.value); });
  count.addEventListener('change', showRows);
  showRows();
  box.replaceChildren(box.querySelector('legend'), count, ...rows);
  box.hidden = !gmItem.sockets;
}

async function gmGive(e) {
  e.preventDefault();
  if (!gmItem) return;
  const form = new FormData(e.target);
  const options = form.getAll('opt').map(id => ({ id, level: 0 }));
  if (form.get('optionId')) options.push({ id: form.get('optionId'), level: Number(form.get('optionLevel')) });
  const horn = form.get('fenrir');
  if (horn) for (const o of gmItem.fenrirLines ?? []) if (String(o.number) === horn) options.push({ id: o.id, level: 0 });
  $('#gm-error').textContent = '';
  $('#gm-ok').textContent = '';
  const button = e.target.querySelector('button[type=submit]');
  button.disabled = true;
  const isSet = $('#gm-group').value === 'sets' || $('#gm-group').value === 'ancients';
  const sockets = Array.from({ length: Number(form.get('socketCount') ?? 0) }, (_, i) => ({ id: form.get(`socket${i}`) || '', level: Number(form.get(`socketLevel${i}`)) }));
  const { ok, body } = await post(isSet ? '/api/gm/give-set' : '/api/gm/give', { character: form.get('character'), definitionId: gmItem.id, level: Number(form.get('level')), skill: form.get('skill') === 'on', options, sockets, ancient: form.get('ancientId') ? { id: form.get('ancientId'), level: Number(form.get('ancientLevel') ?? 0) } : null, excellent: form.getAll('opt'), luck: form.get('setLuck') === 'on', extraOption: form.get('setOption') === 'on' });
  button.disabled = false;
  if (!ok) $('#gm-error').textContent = body.error || 'No se pudo crear.';
  else if (isSet) $('#gm-ok').textContent = `Listo: ${body.given.join(', ')} +${form.get('level')} quedaron en el inventario de ${form.get('character')}.`;
  else $('#gm-ok').textContent = `Listo: ${body.name} +${form.get('level')} quedó en el inventario de ${form.get('character')}.`;
}

const STAT_FIELDS = ['level', 'resets', 'strength', 'agility', 'vitality', 'energy', 'leadership', 'points', 'masterPoints', 'zen'];

function fillStats(s) {
  const form = $('#stats-form');
  form.hidden = false;
  $('#stats-title').textContent = `${s.name} - ${s.class}${s.online ? ' (conectado: salí del juego para guardar)' : ''}`;
  $('#stats-leadership').hidden = s.leadership === null;
  $('#stats-class').replaceChildren(...s.classes.map(c => el('option', { value: String(c.number) }, c.name)));
  $('#stats-class').value = String(s.classNumber);
  for (const f of STAT_FIELDS) form.elements[f].value = s[f] ?? '';
}

async function statsLoad(e) {
  e.preventDefault();
  $('#stats-find-error').textContent = '';
  $('#stats-ok').textContent = '';
  $('#stats-error').textContent = '';
  const name = new FormData(e.target).get('name').trim();
  const { ok, body } = await api(`/api/gm/stats?name=${encodeURIComponent(name)}`);
  if (!ok) {
    $('#stats-form').hidden = true;
    $('#stats-find-error').textContent = body.error || 'No se pudo cargar.';
    return;
  }
  fillStats(body);
}

async function statsSave(e) {
  e.preventDefault();
  const form = e.target;
  const data = { name: $('#stats-find').elements.name.value.trim(), classNumber: Number($('#stats-class').value) };
  for (const f of STAT_FIELDS) if (!(f === 'leadership' && $('#stats-leadership').hidden)) data[f] = Number(form.elements[f].value);
  $('#stats-error').textContent = '';
  $('#stats-ok').textContent = '';
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  const { ok, body } = await post('/api/gm/stats', data);
  button.disabled = false;
  if (!ok) {
    $('#stats-error').textContent = body.error || 'No se pudo guardar.';
    return;
  }
  fillStats(body);
  $('#stats-ok').textContent = `Listo: guardé los cambios de ${body.name}.`;
}

/* ----------------------------------------------------------------- tabs */

/** The token of a recovery link (`#restablecer=<token>`), kept while the reset page is up. */
let resetToken = '';

async function showReset() {
  $('#reset-error').textContent = '';
  $('#reset-ok').textContent = '';
  $('#reset-form').hidden = false;
  const { ok, body } = await api(`/api/reset?token=${encodeURIComponent(resetToken)}`);
  $('#reset-for').textContent = ok ? `Cuenta: ${body.login}` : body.error || 'El link no sirve.';
  $('#reset-form').hidden = !ok;
}

function showTab() {
  if (location.hash.startsWith('#restablecer=')) {
    resetToken = location.hash.slice('#restablecer='.length);
    // The token leaves the address bar (and the history) at once.
    window.history.replaceState(null, '', '#restablecer');
  }
  const asked = (location.hash || '#inicio').slice(1);
  // Old links to #pk and #resets land on the joined page.
  const tab = asked === 'pk' || asked === 'resets' ? 'rankings' : asked;
  const panel = document.getElementById(tab) ? tab : 'inicio';
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== panel;
  for (const a of document.querySelectorAll('.tabs a')) a.classList.toggle('active', a.dataset.tab === panel);
  for (const table of document.querySelectorAll(`#${panel} table.ranking`)) loadRanking(table);
  if (panel === 'cuenta') showAccount();
  if (panel === 'comunidad') showCommunity();
  if (panel === 'tienda') loadMe().then(() => me ? showShop() : location.replace('#cuenta'));
  if (panel === 'inicio') { loadNews(); loadOnline(); }
  if (panel === 'gm' && me?.moderator) { loadNews(); loadAllReports(); loadWinners(); loadVip(); loadBans(); loadNpcLog(); loadShopLog(); }
  if (panel === 'restablecer') showReset();
  applySession();
}

document.addEventListener('DOMContentLoaded', () => {
  // "Mostrar contraseña": the form's password fields as plain text, so what is typed is what is kept.
  for (const box of document.querySelectorAll('.show-pass input')) {
    box.addEventListener('change', () => {
      for (const field of box.form.querySelectorAll('input[name$="assword"], input[name="repeat"], input[name="confirm"]')) field.type = box.checked ? 'text' : 'password';
    });
  }
  window.addEventListener('hashchange', showTab);
  loadMe().then(showTab);
  setInterval(() => { if (!$('#inicio').hidden) loadOnline(); }, 30_000);

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    const button = e.target.querySelector('button');
    button.disabled = true;
    $('#login-error').textContent = '';
    const { ok, body } = await post('/api/login', { username: form.get('username'), password: form.get('password') });
    button.disabled = false;
    if (!ok) {
      $('#login-error').textContent = body.error || 'No se pudo entrar.';
      return;
    }
    e.target.reset();
    showAccount();
  });

  $('#logout').addEventListener('click', async () => {
    await post('/api/logout', {});
    me = null;
    showAccount();
  });

  $('#recover-form').addEventListener('submit', async e => {
    e.preventDefault();
    const button = e.target.querySelector('button');
    $('#recover-error').textContent = '';
    $('#recover-ok').textContent = '';
    button.disabled = true;
    const { ok, body } = await post('/api/recover', { ask: new FormData(e.target).get('ask') });
    button.disabled = false;
    if (ok) $('#recover-ok').textContent = body.message;
    else $('#recover-error').textContent = body.error || 'No se pudo enviar.';
  });

  $('#reset-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#reset-error').textContent = '';
    if (form.get('password') !== form.get('confirm')) {
      $('#reset-error').textContent = 'Las contraseñas no coinciden.';
      return;
    }
    const { ok, body } = await post('/api/reset', { token: resetToken, password: form.get('password') });
    if (!ok) {
      $('#reset-error').textContent = body.error || 'No se pudo cambiar.';
      return;
    }
    e.target.reset();
    e.target.hidden = true;
    resetToken = '';
    $('#reset-ok').textContent = '';
    $('#reset-for').textContent = `Listo: la contraseña de ${body.login} cambió. Ya podés entrar al juego con la nueva.`;
  });

  // One form open at a time under "Tu cuenta"; its button opens and closes it.
  const toggleForm = (show, hide) => {
    $('#account-ok').textContent = '';
    $(hide).hidden = true;
    $(show).hidden = !$(show).hidden;
    if (!$(show).hidden) $(show).querySelector('input:not([hidden])').focus();
  };
  $('#show-email').addEventListener('click', () => toggleForm('#email-form', '#password-form'));
  $('#show-password').addEventListener('click', () => toggleForm('#password-form', '#email-form'));

  $('#email-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#email-error').textContent = '';
    const { ok, body } = await post('/api/account/email', { email: form.get('email'), password: form.get('password') });
    if (!ok) {
      $('#email-error').textContent = body.error || 'No se pudo guardar.';
      return;
    }
    e.target.reset();
    e.target.hidden = true;
    $('#account-ok').textContent = 'Listo: guardamos tu e-mail.';
    showAccount();
  });

  $('#password-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#password-error').textContent = '';
    if (form.get('newPassword') !== form.get('repeat')) {
      $('#password-error').textContent = 'Las dos contraseñas nuevas no son iguales.';
      return;
    }
    const { ok, body } = await post('/api/account/password', { password: form.get('password'), newPassword: form.get('newPassword') });
    if (!ok) {
      $('#password-error').textContent = body.error || 'No se pudo cambiar.';
      return;
    }
    e.target.reset();
    e.target.hidden = true;
    $('#account-ok').textContent = 'Listo: cambiamos tu contraseña. En el juego entrá con la nueva.';
  });

  $('#move-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#move-error').textContent = '';
    $('#move-ok').textContent = '';
    const { ok, body } = await post('/api/account/move', { name: form.get('name'), town: form.get('town') });
    if (!ok) {
      $('#move-error').textContent = body.error || 'No se pudo mover.';
      return;
    }
    $('#move-ok').textContent = `Listo: ${body.name} está en ${body.town}.`;
    showAccount();
  });

  $('#gm-group').addEventListener('change', gmBrowse);
  $('#gm-family').addEventListener('change', gmBrowse);
  $('#gm-results').addEventListener('change', gmPick);
  $('#gm-form').addEventListener('submit', gmGive);
  $('#vip-form').addEventListener('submit', vipSave);
  $('#vip-find').addEventListener('submit', vipFind);
  $('#vip-subscribe').addEventListener('click', () => vipPay('/api/vip/subscribe'));
  $('#vip-cancel').addEventListener('click', () => vipPay('/api/vip/cancel'));
  $('#vip-mp').addEventListener('click', mpOpen);
  for (const prefix of ['vip', 'shop']) {
    $(`#${prefix}-usdt-ack`).addEventListener('change', e => { $(`#${prefix}-usdt-unlocked`).hidden = !e.target.checked; });
  }
  $('#shop-char').addEventListener('change', shopCards);
  $('#shop-pay-go').addEventListener('click', () => { if (shopUrl) location.href = shopUrl; });
  $('#shop-vip-go').addEventListener('click', async () => {
    $('#shop-error').textContent = '';
    const { ok, body } = await post('/api/vip/subscribe', { email: $('#shop-vip-email').value.trim() });
    if (!ok) { $('#shop-error').textContent = body.error || 'No se pudo.'; return; }
    if (body.url) location.href = body.url;
  });
  $('#shop-usdt-check').addEventListener('click', () => shopPending && shopCheck(shopPending));
  $('#shop-usdt-copy').addEventListener('click', () => navigator.clipboard?.writeText($('#shop-usdt-address').textContent));
  $('#vip-usdt').addEventListener('click', usdtOrder);
  $('#vip-usdt-check').addEventListener('click', usdtCheck);
  $('#vip-usdt-copy').addEventListener('click', () => navigator.clipboard?.writeText($('#vip-usdt-address').textContent));
  $('#stats-find').addEventListener('submit', statsLoad);
  $('#stats-form').addEventListener('submit', statsSave);
  $('#stats-skills').addEventListener('click', async e => {
    $('#stats-error').textContent = '';
    $('#stats-ok').textContent = '';
    e.target.disabled = true;
    const name = $('#stats-find').elements.name.value.trim();
    const { ok, body } = await post('/api/gm/skills', { name });
    e.target.disabled = false;
    if (!ok) $('#stats-error').textContent = body.error || 'No se pudo.';
    else $('#stats-ok').textContent = body.added ? `Listo: ${name} aprendió ${body.added} poderes nuevos (tiene ${body.total}).` : `${name} ya tenía todos los poderes de su clase.`;
  });
  $('#stats-master').addEventListener('click', async e => {
    $('#stats-error').textContent = '';
    $('#stats-ok').textContent = '';
    e.target.disabled = true;
    const name = $('#stats-find').elements.name.value.trim();
    const { ok, body } = await post('/api/gm/master', { name });
    e.target.disabled = false;
    if (!ok) $('#stats-error').textContent = body.error || 'No se pudo.';
    else $('#stats-ok').textContent = `Listo: ${name} tiene sus ${body.count} poderes de maestría al máximo.`;
  });
  $('#gm-all-exc').addEventListener('click', () => {
    const boxes = [...document.querySelectorAll('#gm-excellent input')];
    const all = boxes.every(b => b.checked);
    for (const b of boxes) b.checked = !all;
  });

  $('#report-kind').addEventListener('change', e => {
    const kind = e.target.value;
    $('#report-target').hidden = kind !== 'player';
    $('#report-migration').hidden = kind !== 'migration';
    $('#report-link-label').textContent = kind === 'migration' ? 'Link de las capturas o el video (obligatorio)' : 'Link de prueba (opcional)';
  });
  $('#report-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#report-error').textContent = '';
    $('#report-ok').textContent = '';
    const { ok, body } = await post('/api/reports', { kind: form.get('kind'), target: form.get('target'), body: form.get('body'), link: form.get('link') });
    if (!ok) {
      $('#report-error').textContent = body.error || 'No se pudo enviar.';
      return;
    }
    e.target.reset();
    $('#report-target').hidden = true;
    $('#report-ok').textContent = 'Listo: el staff va a revisar tu reporte.';
    loadMyReports();
  });

  $('#news-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#news-error').textContent = '';
    const { ok, body } = await post('/api/news', { title: form.get('title'), body: form.get('body') });
    if (!ok) {
      $('#news-error').textContent = body.error || 'No se pudo publicar.';
      return;
    }
    e.target.reset();
    loadNews();
  });
});
