import { LocalStorage } from '../../core/localStorage';
import { ServerConfig, onWorldEntered, type ServerProfile } from './serverConfig';
import { serverManifestUrl } from './serverServices';
import { setServerModulesOff } from '../module';
import { MODULE_ID as STREAMED_ID } from '../_api/contract';
import { setWorldEnglishItemNames, setWorldEnglishSkillNames } from '../../controllers/assets/mu';
import { offerOptionDefaults, type OptionDefaults } from '../../controllers/settings';
import { setNpcPrices } from '../../controllers/item_rules';

/**
 * A world's `server.json`: what the server decides for every player on it. Fetched when the world
 * is entered, checked strictly, cached per server. Missing, unreachable or invalid means the
 * original client's behaviour. Format and rules: readme.md.
 */

/** The settings a server may set. Each default is the original client's behaviour. */
type ServerSettings = {
  /** Hold the plain attack's HitRequest until the swing's hit key (ZzzInterface.cpp:3355 sends it on the click). */
  readonly heldHitRequest: boolean;
  /** On "account already connected", send the same login again a few times (the original only shows it). */
  readonly retryLoginWhenConnected: boolean;
  /** Ask for the MU Helper again after an automatic reconnect when it was running (ours: the original has no resume). */
  readonly muHelperAfterReconnect: boolean;
  /** Drink a mana potion from the bag when mana runs low (ours: the original never drinks by itself). */
  readonly autoManaPotion: boolean;
  /** Put the next quiver in as soon as one runs out (the original waits for the next shot's CheckArrow, ZzzInterface.cpp:1206). */
  readonly autoQuiver: boolean;
  /** Players may lean on any straight wall (ours: the original leans only at pose boxes); OpenMU regenerates a resting player faster. */
  readonly restAnyWall: boolean;
  /** Bless, Soul and Life may go on the common rings and pendants (ours: the original refuses them); the server must support it. */
  readonly jewelryUpgrade: boolean;
  /** A right click bundles and unbundles jewels with no Lahap open (ours: the original needs Lahap); the server must support it. */
  readonly jewelBundling: boolean;
  /** The client served here has lighter copies of its files (ours: WebP, Opus; `tools/liteAssets.ts`); the original reads the originals. */
  readonly liteAssets: boolean;
  /** The lighter copies go to Classic players too, unless they turn them off (ours: the original reads the originals). */
  readonly liteAssetsAllTiers: boolean;
  /** Options > Quality keeps only the presets: the lighting and material rows are hidden (ours: the original has every row). */
  readonly qualityPresetsOnly: boolean;
  /** Map names in English whatever the language (ours: the original takes them from the language pack): the entry banner and the Move window. */
  readonly englishMapNames: boolean;
  /** Item names in English whatever the language (ours: the original takes them from the language pack). */
  readonly englishItemNames: boolean;
  /** Skill names in English whatever the language (ours: the original takes them from the language pack). */
  readonly englishSkillNames: boolean;
  /** Lorencia's fountain becomes a fighting ring with no safe zone (ours: the original has the fountain); the server must free those tiles. */
  readonly lorenciaRing: boolean;
};

/** One module the world streams to its players (docs/module_streaming.md, phase 5). */
export type StreamedModuleEntry = {
  readonly id: string;
  /** Semver, `1.2.3`: consent is asked again for a new version. */
  readonly version: string;
  /** The module API range it needs (`_api/contract.ts` `canServe`), checked before it loads. */
  readonly api: string;
  /** Where its file is: absolute (http or https) or relative to the manifest. */
  readonly url: string;
  /** SHA-256 of the file, lowercase hex: the cache key and the check. */
  readonly sha256: string;
  /** ed25519 over `id|version|sha256`, base64url: present on first-party modules. */
  readonly signature?: string;
};

/** A Move window row the world adds to the client's `MoveReq` list (its OpenMU `WarpInfo` must exist). */
export type ExtraWarp = {
  readonly index: number;
  readonly name: string;
  readonly level: number;
  readonly zen: number;
  /** The index of the row it goes under; missing, after the file's rows. */
  readonly after?: number;
  /** For game masters only: other players never see the row (OpenMU refuses them, `WarpInfo.IsWarpable` false). */
  readonly gm?: boolean;
};

type ServerManifest = {
  readonly version: 1;
  readonly settings: ServerSettings;
  /** The optional modules the server turned off, by id (`src/modules/modules.ts`). */
  readonly modulesOff: readonly string[];
  /** The server issues login tokens (our OpenMU plugin, `openmu/readme.md`); a saved login may keep one. */
  readonly loginTokens: boolean;
  /** The client served beside this file opens straight on this world's login (`directLogin.ts`); read at boot only. */
  readonly directLogin: boolean;
  /** Like `directLogin`, but only the worlds list is skipped: Start opens this world's server list; read at boot only. */
  readonly directWorld: boolean;
  /** The modules the world streams (phase 5); malformed entries are left out and named in `modulesDropped`. */
  readonly modules: readonly StreamedModuleEntry[];
  /** The entries left out of `modules`, by id (`#<index>` when the id itself is bad), for the notice. */
  readonly modulesDropped: readonly string[];
  /** Move window rows the world adds; malformed entries are left out. */
  readonly warps: readonly ExtraWarp[];
  /** Dialog.bmd pages the world rewrites, by page (`g_DialogScript`, 0-199): its own NPCs, its own words. */
  readonly dialogPages: Readonly<Record<number, string>>;
  /** Chaos machine success caps the world raises, by mix id (`m_iMixID`, the OpenMU crafting number): 1-100. */
  readonly mixMaxRates: Readonly<Record<number, number>>;
  /** What the world's merchants charge for an item, by `group/number`, in zen (ours): the shop window shows it. */
  readonly npcPrices: Readonly<Record<string, number>>;
  /** Starting options for this world's players (light machines: Classic, 30 FPS), taken once per browser. */
  readonly optionDefaults: OptionDefaults;
};

/** What a manifest puts in force for its world. */
type InForce = Pick<ServerManifest, 'settings' | 'loginTokens' | 'warps' | 'dialogPages' | 'mixMaxRates' | 'npcPrices'>;

const SERVER_MANIFEST_VERSION = 1;

export const ORIGINAL_SETTINGS: ServerSettings = {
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
  englishMapNames: false,
  englishItemNames: false,
  englishSkillNames: false,
  lorenciaRing: false,
};

const ORIGINAL: InForce = { settings: ORIGINAL_SETTINGS, loginTokens: false, warps: [], dialogPages: {}, mixMaxRates: {}, npcPrices: {} };

const MODULE_ID = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_MODULES_OFF = 64;
const MAX_STREAMED = 32;
const SEMVER = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const SHA256 = /^[0-9a-f]{64}$/;
/** 64 bytes in base64url without padding: 86 characters, the last one carrying 4 bits. */
const SIGNATURE = /^[A-Za-z0-9_-]{85}[AQgw]$/;

/** The type each known setting must have; a key not listed here is ignored. */
const SETTING_TYPES: { readonly [K in keyof ServerSettings]: 'boolean' } = {
  heldHitRequest: 'boolean',
  retryLoginWhenConnected: 'boolean',
  muHelperAfterReconnect: 'boolean',
  autoManaPotion: 'boolean',
  autoQuiver: 'boolean',
  restAnyWall: 'boolean',
  jewelryUpgrade: 'boolean',
  jewelBundling: 'boolean',
  liteAssets: 'boolean',
  liteAssetsAllTiers: 'boolean',
  qualityPresetsOnly: 'boolean',
  englishMapNames: 'boolean',
  englishItemNames: 'boolean',
  englishSkillNames: 'boolean',
  lorenciaRing: 'boolean',
};

const CACHE_KEY = 'mu_server_manifests';
const MAX_BYTES = 16 * 1024;
const TIMEOUT_MS = 5000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** `modulesOff`, when present: at most 64 lowercase module ids. Anything else is invalid. */
function parseModulesOff(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_MODULES_OFF) return null;
  if (!raw.every(id => typeof id === 'string' && MODULE_ID.test(id))) return null;
  return [...new Set(raw as string[])];
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** A module's file address: http or https, absolute or relative to the manifest. */
function isModuleUrl(url: unknown): url is string {
  if (!isText(url, 2048)) return false;
  try {
    return ['http:', 'https:'].includes(new URL(url, 'https://manifest.invalid/').protocol);
  } catch {
    return false;
  }
}

/** One `modules` entry, or null when anything in it is malformed. An entry claiming `core` is refused. */
function parseStreamed(raw: unknown): StreamedModuleEntry | null {
  if (!isObject(raw) || Object.hasOwn(raw, 'core')) return null;
  const { id, version, api, url, sha256, signature } = raw;
  if (typeof id !== 'string' || !STREAMED_ID.test(id)) return null;
  if (typeof version !== 'string' || !SEMVER.test(version) || !isText(api, 64) || !isModuleUrl(url)) return null;
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) return null;
  if (signature !== undefined && (typeof signature !== 'string' || !SIGNATURE.test(signature))) return null;
  return { id, version, api, url, sha256, ...(signature === undefined ? {} : { signature }) };
}

const isCount = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

/** `warps`: at most 32 well-formed rows, a repeated index kept once; anything else is left out. */
function parseWarps(raw: unknown): ExtraWarp[] {
  if (!Array.isArray(raw)) return [];
  const warps: ExtraWarp[] = [];
  for (const item of raw.slice(0, 32)) {
    if (!isObject(item)) continue;
    const { index, name, level, zen, after, gm } = item;
    if (!isCount(index, 255) || !isText(name, 32) || !isCount(level, 1000) || !isCount(zen, 100_000_000)) continue;
    if (!warps.some(w => w.index === index)) warps.push({ index, name, level, zen, ...(isCount(after, 255) ? { after } : {}), ...(gm === true ? { gm } : {}) });
  }
  return warps;
}

/** `dialogPages`: page 0-199 to a text of 1-300 characters (`DIALOG_SCRIPT.m_lpszText`); anything else is left out. */
function parseDialogPages(raw: unknown): Record<number, string> {
  if (!isObject(raw)) return {};
  const pages: Record<number, string> = {};
  for (const [key, text] of Object.entries(raw)) {
    if (/^\d{1,3}$/.test(key) && Number(key) < 200 && isText(text, 300)) pages[Number(key)] = text;
  }
  return pages;
}

/** `mixMaxRates`: mix id 0-255 to a whole 1-100; anything else is left out. */
function parseMixMaxRates(raw: unknown): Record<number, number> {
  if (!isObject(raw)) return {};
  const rates: Record<number, number> = {};
  for (const [key, rate] of Object.entries(raw)) {
    if (/^\d{1,3}$/.test(key) && Number(key) < 256 && typeof rate === 'number' && Number.isInteger(rate) && rate >= 1 && rate <= 100) rates[Number(key)] = rate;
  }
  return rates;
}

/** `npcPrices`: `group/number` (group 0-15, number 0-511) to a whole price of 1 to 2,000,000,000 zen; anything else is left out. */
function parseNpcPrices(raw: unknown): Record<string, number> {
  if (!isObject(raw)) return {};
  const prices: Record<string, number> = {};
  for (const [key, price] of Object.entries(raw)) {
    const m = /^(\d{1,2})\/(\d{1,3})$/.exec(key);
    if (m && Number(m[1]) < 16 && Number(m[2]) < 512 && typeof price === 'number' && Number.isInteger(price) && price >= 1 && price <= 2_000_000_000) prices[key] = price;
  }
  return prices;
}

/** `optionDefaults`: Fidelity 0-2, the FPS cap step 0-6 (`FPS_LIMIT_STEPS`) and the lighting / material tiers 0-2, whole numbers; anything else is left out. */
const OPTION_DEFAULT_RANGES = { fidelity: 2, fpsLimit: 6, lightingQuality: 2, materialQuality: 2, lootZen: 13 } as const;
/** The loot page's switches (ours): true or false. */
const OPTION_DEFAULT_SWITCHES = ['lootFilter', 'dropTooltips', 'lootJewels', 'lootExcellent', 'lootAncient', 'lootHighLevel', 'lootOther', 'helperItemFilters'] as const;

function parseOptionDefaults(raw: unknown): OptionDefaults {
  if (!isObject(raw)) return {};
  const defaults: Record<string, number | boolean> = {};
  for (const [key, max] of Object.entries(OPTION_DEFAULT_RANGES)) {
    const value = raw[key];
    if (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max) defaults[key] = value as number;
  }
  for (const key of OPTION_DEFAULT_SWITCHES) if (typeof raw[key] === 'boolean') defaults[key] = raw[key];
  return defaults;
}

/**
 * `modules`: a malformed entry, a repeated id and anything past 32 entries is dropped and named, never
 * the whole document; a `modules` that is not a list drops everything.
 */
function parseModules(raw: unknown): Pick<ServerManifest, 'modules' | 'modulesDropped'> {
  if (raw === undefined) return { modules: [], modulesDropped: [] };
  if (!Array.isArray(raw)) return { modules: [], modulesDropped: ['modules'] };
  const modules: StreamedModuleEntry[] = [];
  const modulesDropped: string[] = [];
  raw.forEach((item: unknown, i) => {
    const entry = parseStreamed(item);
    if (entry && modules.length < MAX_STREAMED && !modules.some(m => m.id === entry.id)) return void modules.push(entry);
    const id = isObject(item) ? item.id : undefined;
    modulesDropped.push(typeof id === 'string' && STREAMED_ID.test(id) ? id : `#${i}`);
  });
  return { modules, modulesDropped };
}

/**
 * A `server.json` body, or null. It must be an object with `version` 1 and a `settings` object
 * whose known keys have their type, and may carry `modulesOff`, `loginTokens`, `directLogin`, `directWorld` and `modules`; a wrong
 * type rejects the whole document, except in `modules`, where only the bad entry goes. Unknown keys are skipped: a newer server may know settings this client does not.
 */
export function parseServerManifest(raw: unknown): ServerManifest | null {
  if (!isObject(raw) || raw.version !== SERVER_MANIFEST_VERSION || !isObject(raw.settings)) return null;

  const settings: Record<string, unknown> = { ...ORIGINAL_SETTINGS };

  for (const key of Object.keys(SETTING_TYPES) as (keyof ServerSettings)[]) {
    if (!Object.prototype.hasOwnProperty.call(raw.settings, key)) continue;
    const value = raw.settings[key];
    if (typeof value !== SETTING_TYPES[key]) return null;
    settings[key] = value;
  }

  const modulesOff = Object.prototype.hasOwnProperty.call(raw, 'modulesOff') ? parseModulesOff(raw.modulesOff) : [];
  if (!modulesOff) return null;

  const loginTokens = raw.loginTokens ?? false;
  if (typeof loginTokens !== 'boolean') return null;

  const directLogin = raw.directLogin ?? false;
  if (typeof directLogin !== 'boolean') return null;

  const directWorld = raw.directWorld ?? false;
  if (typeof directWorld !== 'boolean') return null;

  return {
    version: SERVER_MANIFEST_VERSION,
    settings: settings as ServerSettings,
    modulesOff,
    loginTokens,
    directLogin,
    directWorld,
    ...parseModules(raw.modules),
    warps: parseWarps(raw.warps),
    dialogPages: parseDialogPages(raw.dialogPages),
    mixMaxRates: parseMixMaxRates(raw.mixMaxRates),
    npcPrices: parseNpcPrices(raw.npcPrices),
    optionDefaults: parseOptionDefaults(raw.optionDefaults),
  };
}

const inForce = (manifest: ServerManifest | null): InForce =>
  manifest
    ? { settings: manifest.settings, loginTokens: manifest.loginTokens, warps: manifest.warps, dialogPages: manifest.dialogPages, mixMaxRates: manifest.mixMaxRates, npcPrices: manifest.npcPrices }
    : ORIGINAL;

/** What is in force, by manifest URL. */
const current = new Map<string, InForce>();
/** URLs fetched (or being fetched) this launch. */
const asked = new Set<string>();

function readCache(): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(LocalStorage.load(CACHE_KEY) ?? '{}');
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeCache(url: string, manifest: ServerManifest | null): void {
  const cache = readCache();
  if (manifest) cache[url] = manifest;
  else delete cache[url];
  LocalStorage.save(CACHE_KEY, JSON.stringify(cache));
}

/** The body at `url`, parsed, or null for any failure. */
async function fetchManifest(url: string): Promise<ServerManifest | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: abort.signal });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > MAX_BYTES) return null;
    return parseServerManifest(JSON.parse(text));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type ModulesListener = (world: string, manifestUrl: string, modules: readonly StreamedModuleEntry[], dropped: readonly string[]) => void;
const modulesListeners = new Set<ModulesListener>();

/**
 * Runs `fn` with each world's module list as its fetch answers (`_api/streamPorts.ts`, the streamer);
 * a failed fetch lists none. The cached copy never does: code loads only from a fresh list. Returns the end.
 */
export function onModulesListed(fn: ModulesListener): () => void {
  modulesListeners.add(fn);
  return () => void modulesListeners.delete(fn);
}

/**
 * Fetches the world's manifest and puts it in force for that world. Until it answers, the cached
 * copy (if any) applies; a failed fetch drops the cache and leaves the original behaviour.
 */
export async function loadServerManifest(
  profile: ServerProfile = ServerConfig.active
): Promise<ServerSettings> {
  const url = serverManifestUrl(profile);
  if (!url) {
    setServerModulesOff([]);
    setWorldEnglishItemNames(false);
    setNpcPrices({});
    setWorldEnglishSkillNames(false);
    for (const fn of modulesListeners) fn(profile.id, '', [], []);
    return ORIGINAL_SETTINGS;
  }

  asked.add(url);
  const cached = cachedManifest(url);
  if (!current.has(url)) current.set(url, inForce(cached));
  setServerModulesOff(cached?.modulesOff ?? []);
  setWorldEnglishItemNames(inForce(cached).settings.englishItemNames);
  setNpcPrices(inForce(cached).npcPrices);
  setWorldEnglishSkillNames(inForce(cached).settings.englishSkillNames);

  const manifest = await fetchManifest(url);
  current.set(url, inForce(manifest));
  setServerModulesOff(manifest?.modulesOff ?? []);
  setWorldEnglishItemNames(inForce(manifest).settings.englishItemNames);
  setNpcPrices(inForce(manifest).npcPrices);
  setWorldEnglishSkillNames(inForce(manifest).settings.englishSkillNames);
  writeCache(url, manifest);
  offerOptionDefaults(manifest?.optionDefaults ?? {});
  for (const fn of modulesListeners) fn(profile.id, url, manifest?.modules ?? [], manifest?.modulesDropped ?? []);

  return inForce(manifest).settings;
}

function cachedManifest(url: string): ServerManifest | null {
  return parseServerManifest(readCache()[url]);
}

/**
 * What the world being played has in force. Safe per click: a map read. A world nobody fetched yet
 * (entered without the server screen) starts its fetch here and answers from the cache meanwhile.
 */
function worldInForce(): InForce {
  const url = serverManifestUrl(ServerConfig.active);
  if (!url) return ORIGINAL;

  let found = current.get(url);
  if (!found) {
    found = inForce(cachedManifest(url));
    current.set(url, found);
  }
  if (!asked.has(url)) void loadServerManifest(ServerConfig.active);

  return found;
}

/** One setting of the world being played. */
export function serverSetting<K extends keyof ServerSettings>(key: K): ServerSettings[K] {
  return worldInForce().settings[key];
}

/** Whether the world being played issues login tokens: off unless its `server.json` says `loginTokens: true`. */
export function serverOffersLoginTokens(): boolean {
  return worldInForce().loginTokens;
}

/** The Move window rows the world being played adds (its `server.json` `warps`). */
export function serverWarps(): readonly ExtraWarp[] {
  return worldInForce().warps;
}

/** The world's own text for a Dialog.bmd page (its `server.json` `dialogPages`), or undefined. */
export function serverDialogPage(page: number): string | undefined {
  return worldInForce().dialogPages[page];
}

/** The chaos mix caps the world being played raises (its `server.json` `mixMaxRates`), by mix id. */
export function serverMixMaxRates(): Readonly<Record<number, number>> {
  return worldInForce().mixMaxRates;
}

/** Tests only: forget what this launch fetched. */
export function resetServerManifests(): void {
  current.clear();
  asked.clear();
}

onWorldEntered(profile => void loadServerManifest(profile));
