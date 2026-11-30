# site

The world's own website, on its bare domain (`https://<domain>`, IP mode: port 8082): the PK and
reset rankings anyone can read, a player's characters behind a login with their game account, and
the community: server news (anyone reads, Game Master accounts post and delete) and a chat for
logged-in players (Game Masters delete lines).

## Files

- `server/main.ts`: the Bun server. Serves `public/`, the logo (`public/ui/world_select/logo.webp`
  of the client) and the JSON API: `GET /api/ranking/pk`, `/api/ranking/heroes` (kills of players with an orange or red name, PK warning
  and up, from the `victim_state` OpenMU's `PvpKillLogPlugIn` writes), `GET /api/ranking/resets`
  (the 15 best; `-month` for this month, the 7 best), `GET /api/ranking/guilds` and `/api/ranking/guilds-month`
  (15 and 7 guilds by guild wars won, then by their players' resets; the month lists only guilds that won a war
  in it; wars come from OpenMU's `GuildWarLogPlugIn`, `mu_plugins.guild_war`), all cached a minute,
  `POST /api/login`, `POST /api/logout`, `GET /api/me`, `POST /api/vip/usdt/order` and `/api/vip/usdt/check` (VIP in USDT, below).
- `server/queries.ts`: every read from OpenMU's database. Rankings leave out Game Masters,
  spectators, banned accounts or characters, bots and templates.
- `server/community.ts`: chat and news in the site's own SQLite file (`SITE_DB_PATH`,
  `/data/site/site.sqlite`; schema in `server/migrations/`). OpenMU's database is never written.
  Hiding a line only flags it; chat older than 30 days is dropped, and a report a week after it was
  first resolved (`done_at`, migration 007; reopening it clears the date). `GET /api/news`,
  `GET /api/chat?after=<id>` (logged in; polled every 4 s), `POST /api/chat`, and for Game
  Masters `POST /api/news`, `/api/news/delete`, `/api/chat/delete`.
- `server/rules.ts`: what the community accepts: 1 to 300 characters a chat line, one every 3
  seconds and 15 a minute per account, the speaker one of the account's own characters, OpenMU's
  chat ban (`ChatBanUntil`) honoured, moderators are `AccountState` 2 and 3.
- `server/session.ts`: the login session, a signed cookie (HttpOnly, SameSite=Strict, 7 days)
  holding the account id and a fingerprint of its password hash, so a password change ends it.
- `public/`: the page (`index.html`, `site.css`, `site.js`), plain files, no build. Text goes into
  the page with `textContent`, never as HTML, and the CSP allows only the site's own files.

## Safety

- It connects as `mu_site` (`install/cli/siteRole.ts`): SELECT on the tables it shows and on seven
  columns of `data."Account"` (never e-mail, vault or security code), and every transaction read
  only. What players write lives in the site's own SQLite file, backed up with the other services'. The installer sets the role up after every start, update and settings change.
- Login: ten attempts per network in ten minutes (`src/core/rateLimit.ts`), a missing account
  answers as slowly as a wrong password, banned accounts are refused.

## Environment

`PORT`, `HOSTNAME`, `DATABASE_URL`, `SITE_DB_PATH`, `SITE_SESSION_SECRET` (empty: logins refused),
`SITE_SECURE_COOKIE` (`off` only without HTTPS), `SITE_NAME`, `SITE_PLAY_URL`,
`SITE_REGISTER_URL`, `SITE_SOCIAL_LINKS` (links above the footer, with the logo of known networks, like `Discord=https://...,Instagram=https://...`, from `MU_SITE_SOCIAL_LINKS`; empty = none), `TRUSTED_PROXIES`, `LOGIN_LIMIT`. The installer renders them
(`install/cli/render/env.ts`).

## Run it locally

`bun run site` with `DATABASE_URL` pointing at an OpenMU database and `SITE_SECURE_COOKIE=off`.

## GM panel

Game Master accounts (State 2 or 3) see a "Panel GM" tab: pick a class and an item type, then an item, its level, skill, luck,
the extra option, excellent and wing options, and it is inserted into an offline character's bag
(`server/gm.ts`). The site asks OpenMU's `/api/status` (`OPENMU_API_URL`) who is online first and
refuses a connected character, since OpenMU would overwrite the bag on its next save. The role may
INSERT only into `data."Item"` and `data."ItemOptionLink"` (`install/cli/siteRole.ts`).

The same tab has a stat editor: level (experience set to that level's start), resets, base stats up to 32500, free points and zen of an offline character. The role may UPDATE only those columns.

## Account recovery

Signup asks for an e-mail (register service, both forms). On the site a player can set or change it under Mi cuenta (current password required), and #recuperar takes an account name or an e-mail: every matching account gets a one-use link (an hour, only its hash kept in the site's SQLite) to #restablecer, which sets a new password in OpenMU's format. Mail goes through Resend (MU_SITE_MAIL_KEY, MU_SITE_MAIL_FROM); without them recovery answers that it is off. The answer never says whether an account exists.

## VIP paid in USDT

Off until `MU_VIP_USDT_ADDRESS` holds a TRON address (`T...`, for example the USDT TRC20 deposit address of a Binance account); `MU_VIP_USDT_PRICE` is the month's price (5 by default). "Pagar con USDT" under Mi cuenta gives the account an order with its own amount, the price plus 1 to 99 cents (`server/usdt.ts`, `server/usdtOrders.ts`, `migrations/005_usdt.sql`), shown for an hour. A confirmed USDT transfer of exactly that amount into the address, seen on TronGrid's public API after the order was made, pays it: one month through `vipAddPaidMonth` (payment id `usdt-<txid>`, so a transaction counts once). The site looks every 2 minutes while an order under a day old is open, and when the player presses "Ya pagué" (TronGrid asked at most every 15 seconds). No key or secret is involved: the address is public. Env: `USDT_ADDRESS`, `USDT_PRICE`.

## Shop

Off until `MU_SITE_SHOP=on`. A "Tienda" tab for logged-in players sells the VIP (the same Mercado Pago subscription and USDT month as Mi cuenta) and, for one of their characters: packs of 10, 30, 60 and 120 resets (each reset brings `MU_SHOP_POINTS_PER_RESET` free points, 500 by default, like a reset does), a level up to 400 (with the class's points per level), the 200 master points (third classes, once per character), a master tree reset (its levels come back as master points), a new name (3 to 10 letters or digits, not taken), a class change (the same stage in the new family; level, resets and items stay, the worn items move into free bag squares first, stats go back to the new base and every spent point is freed, skills are dropped) and Boxes of Kundun +5 (Box of Luck at level 12) alone or in packs of 5, 10 and 20, and jewel combos (30, 60 or 120 each of Bless, Soul, Chaos, Life and Creation, as Packed Jewels +2 of 30 that Lahap opens); an item pack arrives whole or not at all (`ITEM_PACKS`); and the gold Fenrir as a premium collaboration (the Horn of Fenrir with every Gold Fenrir Option, as the GM panel makes it, needing a free 2x2), whose card counts the gold Fenrirs players hold (`goldFenrirCount`: normal accounts only, the rankings' filter, so Game Masters' and the banned test accounts' ones do not count). Prices are in `server/shop.ts` (pesos and USDT).

Paying: Mercado Pago one-time payments (Checkout Pro, `createPreference` in `server/mp.ts`; the notice is checked by asking Mercado Pago for the payment, so it needs no signature) or USDT (a `usdt_orders` row pointing at the shop order, same matching as the VIP). Orders live in `migrations/006_shop.sql`. A character in the game cannot be ordered for (the shop says to log out first), nor one whose bag has no room for the items or for what it wears before a class change (the shop says to empty it). A paid order is put on the character by `server/shopApply.ts` once the character is offline (OpenMU would overwrite it otherwise), checked every minute and on each payment; until then the purchase list shows why it waits. Routes: `GET /api/shop`, `POST /api/shop/order`, `POST /api/shop/check`.

The "Descargar" tab explains installing the game as an app (the client's manifest and Options > Interfaz > Instalar aplicación) and its full download.

The GM panel lists the month's paid orders under the news (`GET /api/gm/shop-log`: character, account, product, price, delivered or why not). Orders older than a month are deleted hourly (`shopOrders.prune`), except master points, which sell once per character and are counted from these rows, and paid ones not yet delivered.

The GM panel's "Registro de NPCs" reads `GET /api/gm/npc-log` (`server/npcLog.ts`): who found the Sea Merchant (Atlans) and the Dark Knight Merchant (Lost Tower), and the last 200 purchases from them, Santa and Santa Village (openmu/readme.md, NPC log).
