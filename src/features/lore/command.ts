import { SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import { buildCatchupSubcommand, handleCatchupCommand } from "../catchup/command.js";
import { buildHelpSubcommand, handleHelpCommand } from "../help/command.js";
import { buildSummarySubcommand, handleSummaryCommand } from "../summary/command.js";

// `/lore` is the user-facing base command; each feature owns its subcommand
// definition and handler, and this module just composes them. Admin commands
// live under the separate `/lore-config` base so Discord can keep them gated to
// Manage Server (per-subcommand permissions aren't supported).
export const loreCommand = new SlashCommandBuilder()
  .setName("lore")
  .setDescription("Summarize and catch up on this channel.")
  .setDMPermission(false)
  .addSubcommand(buildSummarySubcommand)
  .addSubcommand(buildCatchupSubcommand)
  .addSubcommand(buildHelpSubcommand);

export async function handleLoreCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  switch (interaction.options.getSubcommand()) {
    case "summary":
      await handleSummaryCommand(interaction);
      return;
    case "catch-up":
      await handleCatchupCommand(interaction);
      return;
    case "help":
      await handleHelpCommand(interaction);
      return;
  }
}
