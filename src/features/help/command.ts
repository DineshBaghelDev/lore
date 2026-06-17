import {
  EmbedBuilder,
  MessageFlags,
  SlashCommandSubcommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";

// Configures the `/lore help` subcommand on the shared `/lore` base command.
export function buildHelpSubcommand(
  subcommand: SlashCommandSubcommandBuilder,
): SlashCommandSubcommandBuilder {
  return subcommand.setName("help").setDescription("Show what each AI summarizer command does.");
}

export async function handleHelpCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  try {
    const embed = new EmbedBuilder()
      .setTitle("AI Summarizer — commands")
      .setDescription(
        "On-demand summaries for channels a server manager has enabled. " +
          "Summaries are generated live from recent messages; no message content is stored.",
      )
      .addFields(
        {
          name: "/lore summary [hours] [visible]",
          value:
            "Summarize recent messages in this channel. `hours` (1–168) sets the window; defaults to the last 24h. " +
            "Posts in the channel by default — set `visible: False` to keep it private to you.",
        },
        {
          name: "/lore catch-up [visible]",
          value:
            "Catch up on this channel since your last check. " +
            "Posts in the channel by default — set `visible: False` to keep it private to you.",
        },
        {
          name: "/lore help",
          value: "Show this message.",
        },
        {
          name: "/lore-config  (Manage Server only)",
          value:
            "• `channel enable|disable|list` — choose which channels can be summarized.\n" +
            "• `access add-role|remove-role|add-user|remove-user|admins-only|clear|show` — control who may request summaries.\n" +
            "• `privacy anonymize|set-retention|delete-data|show` — anonymization, checkpoint retention, and data deletion.",
        },
        {
          name: "/lore-config summary",
          value: "`set-limit|show` - cap how far back summary requests may look.",
        },
        {
          name: "/lore-config usage",
          value: "`set-limit|show` - cap combined summary and catch-up uses per member.",
        },
      );

    // Help is public by default so it can be shared in-channel; only the
    // error fallback below stays ephemeral.
    await interaction.reply({ embeds: [embed] });
  } catch (err) {
    console.error("Failed to handle help command:", err);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "I couldn't show help right now. Try again.",
        flags: MessageFlags.Ephemeral,
      });
    }
  }
}
