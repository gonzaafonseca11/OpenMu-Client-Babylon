// The website's database role: it may log in and read what the site shows, nothing else (site/readme.md).
import type { Config } from './config';
import type { Stack } from './docker';
import { SITE_DB_ROLE } from './stack';

/** Account columns the site needs: its login check, the GM/ban filter, the chat ban and the recovery e-mail. Never vault or security code. */
const ACCOUNT_COLUMNS = ['Id', 'LoginName', 'PasswordHash', 'State', 'IsBot', 'IsTemplate', 'ChatBanUntil', 'EMail'];
const TABLES = ['data."Character"', 'data."StatAttribute"', 'config."AttributeDefinition"', 'config."CharacterClass"', 'config."GameMapDefinition"',
  // The GM panel's item maker reads the item definitions and the bag it fills.
  'config."ItemDefinition"', 'config."ItemDefinitionCharacterClass"', 'config."ItemDefinitionItemOptionDefinition"', 'config."IncreasableItemOption"', 'config."ItemOptionType"',
  'config."ItemOptionOfLevel"', 'config."PowerUpDefinition"', 'data."Item"', 'data."ItemOptionLink"',
  'config."Skill"', 'config."SkillCharacterClass"', 'config."MasterSkillDefinition"', 'data."SkillEntry"', 'config."ItemOfItemSet"', 'config."ItemSetGroup"', 'data."ItemItemOfItemSet"',
  // The shop's class change and level purchase read each class's base stats and points per level.
  'config."StatAttributeDefinition"'];
/** The only rows the site may add: a GM's item, its options, its ancient set and skills (site/server/gm.ts), and a stat the shop's new class has. */
const INSERT_TABLES = ['data."Item"', 'data."ItemOptionLink"', 'data."SkillEntry"', 'data."ItemItemOfItemSet"', 'data."StatAttribute"'];

/** Idempotent: creates the role when missing, sets its password and its grants every time. */
export function siteRoleSql(c: Config): string {
  // newSecret() is base64url, so it never holds a quote; refuse anything else rather than escape it.
  if (!/^[A-Za-z0-9_-]+$/.test(c.siteDbSecret)) throw new Error('The website database secret is missing or malformed.');
  const role = SITE_DB_ROLE;
  return [
    `DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} LOGIN; END IF; END $$;`,
    `ALTER ROLE ${role} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${c.siteDbSecret}';`,
    `ALTER ROLE ${role} SET default_transaction_read_only = on;`,
    `GRANT CONNECT ON DATABASE openmu TO ${role};`,
    `GRANT USAGE ON SCHEMA data, config TO ${role};`,
    `GRANT SELECT (${ACCOUNT_COLUMNS.map(col => `"${col}"`).join(', ')}) ON data."Account" TO ${role};`,
    `GRANT SELECT ON ${TABLES.join(', ')} TO ${role};`,
    `GRANT INSERT ON ${INSERT_TABLES.join(', ')} TO ${role};`,
    // Banned characters on the GM panel (site/server/bans.ts): the status, and why (openmu/plugins/GameLogic/Bans).
    `GRANT UPDATE ("CharacterStatus") ON data."Character" TO ${role};`,
    // The GM stat editor (site/server/gm.ts); InventoryId only for FOR UPDATE while a bag is filled.
    `GRANT UPDATE ("InventoryId", "LevelUpPoints", "MasterLevelUpPoints", "Experience", "CharacterClassId") ON data."Character" TO ${role};`,
    // "Mover personaje" on Mi cuenta (site/server/move.ts).
    `GRANT UPDATE ("CurrentMapId", "PositionX", "PositionY") ON data."Character" TO ${role};`,
    `GRANT UPDATE ("Value") ON data."StatAttribute" TO ${role};`,
    `GRANT UPDATE ("Level") ON data."SkillEntry" TO ${role};`,
    // The shop (site/server/shopApply.ts): a new name; a class change or master reset drops skills and a stat the new class lacks.
    `GRANT UPDATE ("Name") ON data."Character" TO ${role};`,
    `GRANT UPDATE ("ItemSlot") ON data."Item" TO ${role};`,
    `GRANT DELETE ON data."SkillEntry", data."StatAttribute" TO ${role};`,
    // Account recovery (site/server/recovery.ts): a new password behind a mailed link, and the player's own e-mail.
    `GRANT UPDATE ("PasswordHash", "EMail") ON data."Account" TO ${role};`,
    `GRANT SELECT ("Id", "Money"), UPDATE ("Money") ON data."ItemStorage" TO ${role};`,
    // PK rankings: the kills OpenMU's PvpKillLogPlugIn logs (openmu/plugins/GameLogic/PvpRanking); made here too so the grant holds.
    'CREATE SCHEMA IF NOT EXISTS mu_plugins;',
    'CREATE TABLE IF NOT EXISTS mu_plugins.pvp_kill (id bigserial PRIMARY KEY, killer_id uuid NOT NULL, victim_id uuid NOT NULL, at timestamptz NOT NULL DEFAULT now());',
    'CREATE INDEX IF NOT EXISTS pvp_kill_at ON mu_plugins.pvp_kill (at);',
    // The victim's HeroState at the kill: an outlaw's killer counts for the heroes ranking.
    'ALTER TABLE mu_plugins.pvp_kill ADD COLUMN IF NOT EXISTS victim_state smallint NOT NULL DEFAULT 3;',
    `GRANT USAGE ON SCHEMA mu_plugins TO ${role};`,
    // VIP accounts (OpenMU's Vip plugin reads them; the site's GM panel and payments write them).
    'CREATE TABLE IF NOT EXISTS mu_plugins.vip (account_id uuid PRIMARY KEY, until timestamptz NOT NULL, auto_renew boolean NOT NULL DEFAULT false, subscription_id text, updated_at timestamptz NOT NULL DEFAULT now());',
    `GRANT SELECT, INSERT, UPDATE ON mu_plugins.vip TO ${role};`,
    // The welcome gift given in game, and the VIP end the site last mailed a reminder for.
    'ALTER TABLE mu_plugins.vip ADD COLUMN IF NOT EXISTS gift_at timestamptz;',
    'ALTER TABLE mu_plugins.vip ADD COLUMN IF NOT EXISTS reminded_for timestamptz;',
    // Mercado Pago payments already counted, so a repeated notification never adds a second month.
    'CREATE TABLE IF NOT EXISTS mu_plugins.vip_payment (id text PRIMARY KEY, account_id uuid NOT NULL, at timestamptz NOT NULL DEFAULT now());',
    `GRANT SELECT, INSERT ON mu_plugins.vip_payment TO ${role};`,
    `GRANT SELECT ON mu_plugins.pvp_kill TO ${role};`,
    // The NPC log (openmu/plugins/GameLogic/NpcLog): who bought from the logged merchants and who found the hidden ones.
    'CREATE TABLE IF NOT EXISTS mu_plugins.npc_purchase (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), character_id uuid NOT NULL, character_name text NOT NULL, account text NOT NULL, npc_number smallint NOT NULL, item text NOT NULL, item_level smallint NOT NULL, price bigint NOT NULL);',
    'CREATE INDEX IF NOT EXISTS npc_purchase_at ON mu_plugins.npc_purchase (at);',
    'CREATE TABLE IF NOT EXISTS mu_plugins.npc_encounter (character_id uuid NOT NULL, npc_number smallint NOT NULL, character_name text NOT NULL, account text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, npc_number));',
    `GRANT SELECT ON mu_plugins.npc_purchase, mu_plugins.npc_encounter TO ${role};`,
    // Guild rankings: the guilds, their members, and the wars OpenMU's GuildWarLogPlugIn logs (openmu/plugins/GameLogic/GuildWars).
    'CREATE TABLE IF NOT EXISTS mu_plugins.guild_war (id bigserial PRIMARY KEY, winner_id uuid, loser_id uuid, winner_name text NOT NULL, loser_name text NOT NULL, winner_score int NOT NULL, loser_score int NOT NULL, soccer boolean NOT NULL, at timestamptz NOT NULL DEFAULT now());',
    'CREATE INDEX IF NOT EXISTS guild_war_at ON mu_plugins.guild_war (at);',
    `GRANT SELECT ON mu_plugins.guild_war TO ${role};`,
    `GRANT USAGE ON SCHEMA guild TO ${role};`,
    `GRANT SELECT ("Id", "Name") ON guild."Guild" TO ${role};`,
    `GRANT SELECT ON guild."GuildMember" TO ${role};`,
    'CREATE TABLE IF NOT EXISTS mu_plugins.character_ban (character_id uuid PRIMARY KEY, character_name text NOT NULL, reason text NOT NULL, banned_at timestamptz NOT NULL DEFAULT now());',
    `GRANT SELECT, DELETE ON mu_plugins.character_ban TO ${role};`,
    '',
  ].join('\n');
}

/** Run after the database is up; the site retries its connection, so it needs no restart. */
export async function ensureSiteRole(stack: Stack): Promise<void> {
  const r = await stack.exec('database', ['psql', '-v', 'ON_ERROR_STOP=1', '-q', '-U', 'postgres', '-d', 'openmu'], siteRoleSql(stack.config));
  if (r.code !== 0) throw new Error(`Could not set up the website's database role: ${r.err}`);
}
