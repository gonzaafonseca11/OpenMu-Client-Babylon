// The installer's single source of truth, persisted as KEY=VALUE in the state folder (see readme.md).
type Mode = 'domain' | 'ip';

export type Config = {
  mode: Mode;
  domain: string;
  publicIp: string;
  email: string;
  branch: string;
  openmuVersion: string;
  openmuSourceRef: string;
  serverName: string;
  serverDescription: string;
  serverLanguage: string;
  /** Names of the game servers players pick from, comma separated in server order (serverlist.md channels); empty: unnamed. */
  channelNames: string;
  /** The client served here opens straight on this server's login, no worlds list (`server.json` `directLogin`). */
  directLogin: boolean;
  /** Like `directLogin`, but only the worlds list goes: Start opens this server's game server list (`server.json` `directWorld`). */
  directWorld: boolean;
  /** The standalone signup page; off sends its address to the game, whose own signup keeps working. */
  registerPage: boolean;
  postgresPassword: string;
  adminUser: string;
  /** bcrypt of the admin panel password; the password itself is never stored. */
  adminHash: string;
  escrowSecret: string;
  marketTicketSecret: string;
  shopTicketSecret: string;
  /** The website's read-only database role password, and the key its login sessions are signed with; made when missing (state.ts). */
  siteDbSecret: string;
  siteSessionSecret: string;
  /** Resend API key for the website's account recovery mail; empty = recovery off. */
  siteMailKey: string;
  /** The recovery mail's sender, e.g. `Mu Bardo <cuentas@example.com>` on a domain verified at Resend. */
  siteMailFrom: string;
  /** Mercado Pago access token for the VIP subscription (TEST-... or APP_USR-...); empty = VIP payments off. */
  siteMpToken: string;
  /** Mercado Pago webhook secret: the site checks each notification's signature with it. */
  siteMpWebhookSecret: string;
  /** The VIP subscription's monthly price in pesos. */
  vipPrice: number;
  /** The TRON address (T...) that receives VIP payments in USDT; empty = USDT payments off. */
  vipUsdtAddress: string;
  /** The VIP's monthly price in USDT. */
  vipUsdtPrice: number;
  /** The website's shop (resets, levels, master points, renames, class changes, Kundun boxes); off by default. */
  siteShop: boolean;
  /** Free points a bought reset brings: the reset plugin's PointsPerReset. */
  shopPointsPerReset: number;
  /** The website footer's social links, `Name=https://...` pairs comma separated; empty = none. */
  siteSocialLinks: string;
  band: boolean;
  ping: boolean;
  /** Players per game server, with a waiting list past it (proxy `QUEUE_CAPS`): `port+port=cap` comma separated; empty = no cap. */
  serverQueue: string;
  weather: boolean;
  shopDelivery: boolean;
  marketFee: number;
  marketCommission: number;
  /** Accounts the register page creates per network per day (anti-bot; 1 is the original). */
  signupsPerDay: number;
  /** The world's `server.json` setting: hold the hit request until the blow lands (off = the original). */
  heldHitRequest: boolean;
  /** `server.json`: on "account already connected", send the login again a few times (off = the original). */
  retryLoginWhenConnected: boolean;
  /** `server.json`: start the MU Helper again after an automatic reconnect if it was running (off = never). */
  muHelperAfterReconnect: boolean;
  /** `server.json`: players may have a mana potion drunk by itself when mana runs low (off = never). */
  autoManaPotion: boolean;
  /** `server.json`: players may have the next quiver put in as soon as one runs out (off = at the next shot, the original). */
  autoQuiver: boolean;
  /** `server.json`: players may lean on any straight wall, and so rest (faster regeneration) anywhere (off = pose boxes only, the original). */
  restAnyWall: boolean;
  /** `server.json`: players may put Bless, Soul and Life on the common rings and pendants (off = the original; the server must support it). */
  jewelryUpgrade: boolean;
  /** `server.json`: players may bundle and unbundle jewels with a right click, no Lahap (off = the original; the server must support it). */
  jewelBundling: boolean;
  /** The client build also writes lighter copies (WebP, Opus) beside the originals, and `server.json` tells players to read them (off = the originals only). */
  liteAssets: boolean;
  /** `server.json`: the lighter copies go to Classic players too, unless they turn them off (off = only to Enhanced and up). */
  liteAssetsAllTiers: boolean;
  /** `server.json`: Options > Quality keeps only the presets, the lighting and material rows hidden (off = every row, the original). */
  qualityPresetsOnly: boolean;
  /** Lorencia's fountain becomes a fighting ring (`server.json` `lorenciaRing`); OpenMU's Lorencia tiles must be freed too. */
  lorenciaRing: boolean;
  /** `server.json`: map names in English whatever the player's language (off = the original, from the language pack). */
  englishMapNames: boolean;
  /** `server.json`: item names in English whatever the player's language (off = the original, from the language pack). */
  englishItemNames: boolean;
  /** `server.json`: skill names in English whatever the player's language (off = the original, from the language pack). */
  englishSkillNames: boolean;
  /** Optional client modules this world turns off, comma separated (`server.json` `modulesOff`). */
  modulesOff: string;
  /** Move window rows the client file lacks, `index:name:level:zen` separated by `;` (`server.json` `warps`). */
  extraWarps: string;
  /** Dialog.bmd pages this world rewrites, `page=text` separated by `|` (`server.json` `dialogPages`). */
  dialogPages: string;
  /** Chaos machine success caps raised past the original, `mixId=rate` separated by `,` (`server.json` `mixMaxRates`). */
  mixMaxRates: string;
  /** Prices the world set for items its merchants sell, `group/number=zen` separated by `,` (`server.json` `npcPrices`); the OpenMU price is set apart. */
  npcPrices: string;
  /** Starting options for new players, `option=value` separated by `,`: `fidelity`, `lightingQuality`, `materialQuality` 0-2, `fpsLimit` step 0-6 (`server.json` `optionDefaults`). */
  optionDefaults: string;
  /** The owner's ed25519 public key (base64url) baked into the client: modules it signed run in the page. Empty: none. */
  moduleSigningKey: string;
  /** Host a mail server and webmail at mail.<domain> (domain mode only); its admin mailbox is the certificate e-mail. */
  mail: boolean;
  /** bcrypt of the admin@<domain> mailbox password; the password itself is never stored. */
  mailAdminHash: string;
};

const KEYS: Record<keyof Config, string> = {
  mode: 'MU_MODE',
  domain: 'MU_DOMAIN',
  publicIp: 'MU_PUBLIC_IP',
  email: 'MU_EMAIL',
  branch: 'MU_BRANCH',
  openmuVersion: 'MU_OPENMU_VERSION',
  openmuSourceRef: 'MU_OPENMU_SOURCE_REF',
  serverName: 'MU_SERVER_NAME',
  serverDescription: 'MU_SERVER_DESCRIPTION',
  serverLanguage: 'MU_SERVER_LANGUAGE',
  channelNames: 'MU_CHANNEL_NAMES',
  directLogin: 'MU_DIRECT_LOGIN',
  directWorld: 'MU_DIRECT_WORLD',
  registerPage: 'MU_REGISTER_PAGE',
  postgresPassword: 'POSTGRES_PASSWORD',
  adminUser: 'MU_ADMIN_USER',
  adminHash: 'MU_ADMIN_HASH',
  escrowSecret: 'MARKETPLACE_ESCROW_SECRET',
  marketTicketSecret: 'MARKETPLACE_TICKET_SECRET',
  shopTicketSecret: 'CASHSHOP_TICKET_SECRET',
  siteDbSecret: 'MU_SITE_DB_SECRET',
  siteSessionSecret: 'MU_SITE_SESSION_SECRET',
  siteMailKey: 'MU_SITE_MAIL_KEY',
  siteMailFrom: 'MU_SITE_MAIL_FROM',
  siteMpToken: 'MU_SITE_MP_TOKEN',
  siteMpWebhookSecret: 'MU_SITE_MP_WEBHOOK_SECRET',
  vipPrice: 'MU_VIP_PRICE',
  vipUsdtAddress: 'MU_VIP_USDT_ADDRESS',
  vipUsdtPrice: 'MU_VIP_USDT_PRICE',
  siteShop: 'MU_SITE_SHOP',
  shopPointsPerReset: 'MU_SHOP_POINTS_PER_RESET',
  siteSocialLinks: 'MU_SITE_SOCIAL_LINKS',
  band: 'MU_BAND',
  ping: 'MU_PING',
  serverQueue: 'MU_SERVER_QUEUE',
  weather: 'MU_WEATHER',
  shopDelivery: 'MU_SHOP_DELIVERY',
  marketFee: 'MU_MARKET_FEE',
  marketCommission: 'MU_MARKET_COMMISSION',
  signupsPerDay: 'MU_SIGNUPS_PER_DAY',
  heldHitRequest: 'MU_HELD_HIT_REQUEST',
  retryLoginWhenConnected: 'MU_RETRY_LOGIN_WHEN_CONNECTED',
  muHelperAfterReconnect: 'MU_HELPER_AFTER_RECONNECT',
  autoManaPotion: 'MU_AUTO_MANA_POTION',
  autoQuiver: 'MU_AUTO_QUIVER',
  restAnyWall: 'MU_REST_ANY_WALL',
  jewelryUpgrade: 'MU_JEWELRY_UPGRADE',
  jewelBundling: 'MU_JEWEL_BUNDLING',
  liteAssets: 'MU_LITE_ASSETS',
  liteAssetsAllTiers: 'MU_LITE_ASSETS_ALL_TIERS',
  qualityPresetsOnly: 'MU_QUALITY_PRESETS_ONLY',
  lorenciaRing: 'MU_LORENCIA_RING',
  englishMapNames: 'MU_ENGLISH_MAP_NAMES',
  englishItemNames: 'MU_ENGLISH_ITEM_NAMES',
  englishSkillNames: 'MU_ENGLISH_SKILL_NAMES',
  modulesOff: 'MU_MODULES_OFF',
  extraWarps: 'MU_EXTRA_WARPS',
  dialogPages: 'MU_DIALOG_PAGES',
  mixMaxRates: 'MU_MIX_MAX_RATES',
  npcPrices: 'MU_NPC_PRICES',
  optionDefaults: 'MU_OPTION_DEFAULTS',
  moduleSigningKey: 'MU_MODULE_SIGNING_KEY',
  mail: 'MU_MAIL',
  mailAdminHash: 'MU_MAIL_ADMIN_HASH',
};

export const DEFAULTS: Config = {
  mode: 'domain',
  domain: '',
  publicIp: '',
  email: '',
  branch: 'main',
  openmuVersion: '0.9.10',
  openmuSourceRef: '',
  serverName: 'My MU',
  serverDescription: 'Season 6 Episode 3, played in the browser',
  serverLanguage: 'en',
  channelNames: '',
  directLogin: false,
  directWorld: false,
  registerPage: true,
  postgresPassword: '',
  adminUser: 'admin',
  adminHash: '',
  escrowSecret: '',
  marketTicketSecret: '',
  shopTicketSecret: '',
  siteDbSecret: '',
  siteSessionSecret: '',
  siteMailKey: '',
  siteMailFrom: '',
  siteMpToken: '',
  siteMpWebhookSecret: '',
  vipPrice: 5000,
  vipUsdtAddress: '',
  vipUsdtPrice: 5,
  siteShop: false,
  shopPointsPerReset: 500,
  siteSocialLinks: '',
  band: true,
  ping: true,
  serverQueue: '',
  weather: true,
  shopDelivery: false,
  marketFee: 0,
  marketCommission: 0,
  signupsPerDay: 1,
  heldHitRequest: false,
  retryLoginWhenConnected: false,
  muHelperAfterReconnect: false,
  autoManaPotion: false,
  autoQuiver: false,
  restAnyWall: false,
  jewelryUpgrade: false,
  jewelBundling: false,
  liteAssets: false,
  liteAssetsAllTiers: false,
  qualityPresetsOnly: false,
  lorenciaRing: false,
  englishMapNames: false,
  englishItemNames: false,
  englishSkillNames: false,
  modulesOff: '',
  extraWarps: '',
  dialogPages: '',
  mixMaxRates: '',
  npcPrices: '',
  optionDefaults: '',
  moduleSigningKey: '',
  mail: false,
  mailAdminHash: '',
};

/** Where players open the client. */
export function clientOrigin(c: Config): string {
  return c.mode === 'domain' ? `https://play.${c.domain}` : `http://${c.publicIp}`;
}

export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const raw = m[2];
    out[m[1]] = /^'.*'$|^".*"$/.test(raw) ? raw.slice(1, -1) : raw;
  }
  return out;
}

/** Single-quoted, so Compose and shells read every value literally. Values never hold a quote (see validate.ts). */
export function toEnvFile(vars: Record<string, string>): string {
  return Object.entries(vars).map(([k, v]) => `${k}='${v}'`).join('\n') + '\n';
}

export function configToEnv(c: Config): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, key] of Object.entries(KEYS) as [keyof Config, string][]) {
    const v = c[field];
    out[key] = typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v);
  }
  return out;
}

export function envToConfig(env: Record<string, string>): Config {
  const c = { ...DEFAULTS } as Record<keyof Config, unknown>;
  for (const [field, key] of Object.entries(KEYS) as [keyof Config, string][]) {
    const v = env[key];
    if (v === undefined) continue;
    const d = DEFAULTS[field];
    c[field] = typeof d === 'boolean' ? v === 'on' : typeof d === 'number' ? Number(v) || 0 : v;
  }
  return c as Config;
}
