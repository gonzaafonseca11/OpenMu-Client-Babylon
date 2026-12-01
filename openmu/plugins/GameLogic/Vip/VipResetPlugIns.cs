// <copyright file="VipResetPlugIns.cs" company="MUnique">
// Licensed under the MIT License. See LICENSE file in the project root for full license information.
// </copyright>

namespace MUnique.OpenMU.GameLogic.Vip;

using System.Runtime.InteropServices;
using MUnique.OpenMU.DataModel.Entities;
using MUnique.OpenMU.GameLogic.Attributes;
using MUnique.OpenMU.GameLogic.NPC;
using MUnique.OpenMU.GameLogic.PlugIns.ChatCommands;
using MUnique.OpenMU.GameLogic.Resets;
using MUnique.OpenMU.PlugIns;

/// <summary>
/// The reset level by server: 350 on the VIP server, 400 on the others. OpenMU's reset reads one level
/// for all (its ResetFeaturePlugIn is set to 350), so this takes the place of its /reset command and
/// holds the other servers at 400 before handing over to it. Leo the Helper does no reset (OpenMU's is off).
/// On the VIP server a reset also pays back half its zen and gives a fifth more points.
/// A Dark Lord gets 100 more points per reset on every server: 600 per reset, 700 on the VIP one.
/// </summary>
internal static class VipReset
{
    /// <summary>The extra points per reset on top of the 500 of everyone, for the VIP and for a Dark Lord.</summary>
    private const int ExtraPointsPerReset = 100;

    /// <summary>Dark Lord and Lord Emperor.</summary>
    private static readonly int[] DarkLordClasses = { 16, 17 };

    public static async ValueTask ResetAsync(Player player, NonPlayerCharacter? npc)
    {
        var vip = Vip.OnVipServer(player);
        var required = vip ? Vip.VipResetLevel : Vip.NormalResetLevel;
        if (player.Level < required)
        {
            await Vip.SayAsync(player, $"Necesitás nivel {required} para hacer reset.").ConfigureAwait(false);
            return;
        }

        var character = player.SelectedCharacter;
        var resetsBefore = character is null ? 0 : ResetsOf(character);
        var moneyBefore = character?.Inventory?.Money ?? 0;

        await new ResetCharacterAction(player, npc).ResetCharacterAsync().ConfigureAwait(false);

        // The reset logs out to the character list, so the bonus goes on the character itself.
        var darkLord = DarkLordClasses.Contains(character?.CharacterClass?.Number ?? -1);
        if (!(vip || darkLord) || character?.Inventory is not { } inventory || ResetsOf(character) <= resetsBefore)
        {
            return;
        }

        // OpenMU set the points to 500 per reset, so the extra is per reset too.
        var resets = ResetsOf(character);
        var extra = ExtraPointsPerReset * ((vip ? 1 : 0) + (darkLord ? 1 : 0)) * resets;
        var refund = vip ? Math.Max(0, moneyBefore - inventory.Money) / 2 : 0;
        inventory.Money += refund;
        character.LevelUpPoints += extra;
        await player.SaveProgressAsync().ConfigureAwait(false);
        var zen = vip ? $" y te devolvimos {refund:N0} de zen" : string.Empty;
        await Vip.SayAsync(player, $"Bonus{(vip ? " VIP" : string.Empty)}{(darkLord ? " Dark Lord" : string.Empty)}: +{extra} puntos{zen}.").ConfigureAwait(false);
    }

    private static int ResetsOf(Character character)
        => (int)(character.Attributes.FirstOrDefault(a => a.Definition == Stats.Resets)?.Value ?? 0);
}

/// <summary>The /reset command, at 350 on the VIP server and 400 elsewhere.</summary>
[PlugIn]
[Display(Name = "Reset command (VIP 350)", Description = "/reset at level 350 on the VIP server, 400 on the others.")]
[Guid("E7C25B90-4A13-4D6F-B8E2-9A0F3C6D1B47")]
public class VipResetChatCommandPlugIn : IChatCommandPlugIn
{
    /// <inheritdoc />
    public string Key => "/reset";

    /// <inheritdoc />
    public CharacterStatus MinCharacterStatusRequirement => CharacterStatus.Normal;

    /// <inheritdoc />
    public ValueTask HandleCommandAsync(Player player, string command) => VipReset.ResetAsync(player, null);
}
