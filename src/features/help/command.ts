import {
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";

export const helpCommand = new SlashCommandBuilder()
  .setName("help")
  .setDescription("Show what each AI summarizer command does.")
  .setDMPermission(false);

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
          name: "/summary [hours] [visible]",
          value:
            "Summarize recent messages in this channel. `hours` (1–168) sets the window; defaults to the last 24h. " +
            "Posts in the channel by default — set `visible: False` to keep it private to you.",
        },
        {
          name: "/what-did-i-miss [visible]",
          value:
            "Catch up on this channel since your last check. " +
            "Posts in the channel by default — set `visible: False` to keep it private to you.",
        },
        {
          name: "/config  (Manage Server only)",
          value:
            "• `channel enable|disable|list` — choose which channels can be summarized.\n" +
            "• `access set-role|clear|show` — control who may request summaries.\n" +
            "• `privacy anonymize|set-retention|delete-data|show` — anonymization, checkpoint retention, and data deletion.",
        },
        {
          name: "/help",
          value: "Show this message.",
        },
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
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
