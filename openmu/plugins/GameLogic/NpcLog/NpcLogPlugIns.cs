// <copyright file="NpcLogPlugIns.cs" company="MUnique">
// Licensed under the MIT License. See LICENSE file in the project root for full license information.
// </copyright>

namespace MUnique.OpenMU.GameLogic.NpcLog;

using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using Microsoft.Extensions.Logging;
using MUnique.OpenMU.DataModel.Entities;
using MUnique.OpenMU.GameLogic.NPC;
using MUnique.OpenMU.GameLogic.PlugIns;
using MUnique.OpenMU.Persistence;
using MUnique.OpenMU.Persistence.EntityFramework;
using MUnique.OpenMU.PlugIns;
using Npgsql;

/// <summary>
/// The tables of Mu Bardo's NPC log (mu_plugins.npc_purchase and npc_encounter); the website's GM panel reads them.
/// See ../../readme.md (NPC log).
/// </summary>
internal static class NpcLogStore
{
    /// <summary>Merchants whose sales are logged: Santa Claus (465), Santa Village's (467-475), the Sea Merchant (600), the Dark Knight Merchant (601).</summary>
    public static readonly HashSet<short> SoldBy = [465, 467, 468, 469, 470, 471, 472, 473, 474, 475, 600, 601];

    /// <summary>The hidden merchants whose finders are logged: the Sea Merchant in Atlans and the Dark Knight Merchant in Lost Tower.</summary>
    public static readonly HashSet<short> FoundAt = [600, 601];

    /// <summary>The tables; the installer creates them too (install/cli/siteRole.ts), so the site can read them.</summary>
    public const string CreateSql = """
        CREATE SCHEMA IF NOT EXISTS mu_plugins;
        CREATE TABLE IF NOT EXISTS mu_plugins.npc_purchase (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), character_id uuid NOT NULL, character_name text NOT NULL, account text NOT NULL, npc_number smallint NOT NULL, item text NOT NULL, item_level smallint NOT NULL, price bigint NOT NULL);
        CREATE INDEX IF NOT EXISTS npc_purchase_at ON mu_plugins.npc_purchase (at);
        CREATE TABLE IF NOT EXISTS mu_plugins.npc_encounter (character_id uuid NOT NULL, npc_number smallint NOT NULL, character_name text NOT NULL, account text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, npc_number));
        """;

    private static string? connectionString;
    private static bool created;

    private static string ConnectionString => connectionString ??=
        new ConfigFileDatabaseConnectionStringProvider().GetConnectionSetting(typeof(EntityDataContext)).ConnectionString
        ?? throw new InvalidOperationException("OpenMU has no admin connection string.");

    /// <summary>Runs <paramref name="sql"/> off the game's path; a failure is logged, never thrown.</summary>
    public static void Write(ILogger logger, string sql, params (string Name, object Value)[] parameters)
    {
        _ = Task.Run(async () =>
        {
            try
            {
                await using var connection = new NpgsqlConnection(ConnectionString);
                await connection.OpenAsync().ConfigureAwait(false);
                if (!created)
                {
                    await using var create = new NpgsqlCommand(CreateSql, connection);
                    await create.ExecuteNonQueryAsync().ConfigureAwait(false);
                    created = true;
                }

                await using var command = new NpgsqlCommand(sql, connection);
                foreach (var (name, value) in parameters)
                {
                    command.Parameters.AddWithValue(name, value);
                }

                await command.ExecuteNonQueryAsync().ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Could not write the NPC log.");
            }
        });
    }

    /// <summary>The name without OpenMU's translations (<c>Name||de=...</c>).</summary>
    public static string PlainName(string? name) => (name ?? string.Empty).Split("||")[0];
}

/// <summary>
/// Logs every item bought from the merchants in <see cref="NpcLogStore.SoldBy"/>: who, what, its level and the price.
/// </summary>
[Guid("B4E1C7A2-5D39-4F86-9A0C-2E7B8D61F3A4")]
[PlugIn]
[Display(Name = "NPC purchase log", Description = "Logs who buys what from Santa, Santa Village's merchants, the Sea Merchant and the Dark Knight Merchant.")]
public class NpcPurchaseLogPlugIn : INpcItemPurchasePlugIn
{
    private readonly ItemPriceCalculator _prices = new();

    /// <inheritdoc />
    public ValueTask BeforePurchaseAsync(Player player, NonPlayerCharacter merchant, NpcItemPurchaseArgs eventArgs) => ValueTask.CompletedTask;

    /// <inheritdoc />
    public ValueTask AfterPurchaseAsync(Player player, NonPlayerCharacter merchant, NpcItemPurchaseArgs eventArgs, Item boughtItem)
    {
        var number = merchant.Definition.Number;
        if (!NpcLogStore.SoldBy.Contains(number) || player.SelectedCharacter is not { } character)
        {
            return ValueTask.CompletedTask;
        }

        var price = eventArgs.Price ?? this._prices.CalculateFinalBuyingPrice(eventArgs.StoreItem);
        NpcLogStore.Write(
            player.Logger,
            "INSERT INTO mu_plugins.npc_purchase (character_id, character_name, account, npc_number, item, item_level, price) VALUES (@c, @n, @a, @npc, @i, @l, @p)",
            ("c", character.Id),
            ("n", character.Name),
            ("a", player.Account?.LoginName ?? string.Empty),
            ("npc", number),
            ("i", NpcLogStore.PlainName(boughtItem.Definition?.Name)),
            ("l", (short)boughtItem.Level),
            ("p", price));
        return ValueTask.CompletedTask;
    }
}

/// <summary>
/// Every 10 s, logs the first time each character comes within <see cref="Reach"/> tiles of a merchant in
/// <see cref="NpcLogStore.FoundAt"/>: who found the hidden merchants, and when.
/// </summary>
[Guid("C9A2F5E8-1B47-4D63-8E0F-7A3C5B92D1E6")]
[PlugIn]
[Display(Name = "NPC encounter log", Description = "Logs the first time each character finds the Sea Merchant (Atlans) and the Dark Knight Merchant (Lost Tower).")]
public class NpcEncounterLogPlugIn : IPeriodicTaskPlugIn
{
    /// <summary>Tiles from the merchant (in either direction) that count as having found it.</summary>
    public const int Reach = 5;

    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(10);

    /// <summary>Already written this run, so the database is asked once per character and merchant.</summary>
    private readonly ConcurrentDictionary<(Guid Character, short Npc), byte> _logged = new();

    private DateTime _nextRunUtc;

    /// <inheritdoc />
    public async ValueTask ExecuteTaskAsync(GameContext gameContext)
    {
        if (DateTime.UtcNow < this._nextRunUtc)
        {
            return;
        }

        this._nextRunUtc = DateTime.UtcNow + Interval;
        var spots = gameContext.Configuration.Maps
            .SelectMany(map => map.MonsterSpawns
                .Where(spawn => spawn.MonsterDefinition is { } npc && NpcLogStore.FoundAt.Contains(npc.Number))
                .Select(spawn => (Map: (ushort)map.Number, Npc: spawn.MonsterDefinition!.Number, X: (int)spawn.X1, Y: (int)spawn.Y1)))
            .ToList();
        if (spots.Count == 0)
        {
            return;
        }

        foreach (var player in await gameContext.GetPlayersAsync().ConfigureAwait(false))
        {
            if (player.SelectedCharacter is not { } character || player.CurrentMap is not { } map)
            {
                continue;
            }

            foreach (var spot in spots)
            {
                if (spot.Map != map.MapId
                    || Math.Max(Math.Abs(player.Position.X - spot.X), Math.Abs(player.Position.Y - spot.Y)) > Reach
                    || !this._logged.TryAdd((character.Id, spot.Npc), 0))
                {
                    continue;
                }

                NpcLogStore.Write(
                    player.Logger,
                    "INSERT INTO mu_plugins.npc_encounter (character_id, npc_number, character_name, account) VALUES (@c, @npc, @n, @a) ON CONFLICT DO NOTHING",
                    ("c", character.Id),
                    ("npc", spot.Npc),
                    ("n", character.Name),
                    ("a", player.Account?.LoginName ?? string.Empty));
            }
        }
    }

    /// <inheritdoc />
    public void ForceStart()
    {
    }
}
