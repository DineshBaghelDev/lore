import {
  ChannelType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type InteractionReplyOptions,
} from "discord.js";
import { catchupService, type CatchupService } from "./service.js";

const allowedChannelTypes = new Set<ChannelType>([
  ChannelType.GuildText,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
]);

export const catchupCommand = new SlashCommandBuilder()
  .setName("what-did-i-miss")
  .setDescription("Catch up on this channel since your last check.")
  .setDMPermission(false);

export async function handleCatchupCommand(
  interaction: ChatInputCommandInteraction,
  service: CatchupService = catchupService,
): Promise<void> {
  try {
    await handleCatchupCommandInner(interaction, service);
  } catch (err) {
    console.error("Failed to handle catch-up command:", err);
    await replyEphemeral(interaction, {
      content: "I couldn't catch you up right now. Check the bot logs and try again.",
    });
  }
}

async function handleCatchupCommandInner(
  interaction: ChatInputCommandInteraction,
  service: CatchupService,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guildId) {
    await replyEphemeral(interaction, {
      content: "Use this command inside a server.",
    });
    return;
  }

  const channel = interaction.channel;

  if (!channel || typeof channel.type !== "number" || !allowedChannelTypes.has(channel.type)) {
    await replyEphemeral(interaction, {
      content: "Use this command in a text channel or thread I can summarize.",
    });
    return;
  }

  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ ephemeral: true });
  }

  const result = await service.catchUp({
    guildId: interaction.guildId,
    channelId: channel.id,
    userId: interaction.user.id,
    channel,
  });

  if (result.status === "not_enabled") {
    await replyEphemeral(interaction, {
      content: "This channel isn't enabled for summaries yet. Ask a server manager to run `/config channel enable` here.",
    });
    return;
  }

  if (result.status === "empty") {
    await replyEphemeral(interaction, {
      content: result.firstCheck
        ? "First check here: I looked back 24h, and there was nothing new to summarize."
        : "You're all caught up - nothing new since your last check.",
    });
    return;
  }

  if (result.status === "missing_content") {
    await replyEphemeral(interaction, {
      content:
        `I found ${result.messageCount} message(s) since your last check, but none had readable text to summarize. ` +
        "If you expected text here, make sure the bot has the privileged Message Content intent enabled in the Discord Developer Portal.",
    });
    return;
  }

  const firstCheckNote = result.firstCheck
    ? "First check here: I summarized the last 24h. Future catch-ups will start from this request.\n\n"
    : "";
  const capNote = result.capped
    ? "\n\nNote: I hit the 500-message cap, so older messages in the requested range may be omitted."
    : "";

  await replyEphemeral(interaction, {
    content: `${firstCheckNote}${result.text}${capNote}`,
  });
}

async function replyEphemeral(
  interaction: ChatInputCommandInteraction,
  options: InteractionReplyOptions,
): Promise<void> {
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply({ content: options.content });
    return;
  }

  await interaction.reply({ ...options, ephemeral: true });
}
