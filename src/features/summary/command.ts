import {
  ChannelType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type InteractionReplyOptions,
} from "discord.js";
import { summaryService, type SummaryService } from "./service.js";

const defaultHours = 24;
const minHours = 1;
const maxHours = 168;

const allowedChannelTypes = new Set<ChannelType>([
  ChannelType.GuildText,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
]);

export const summaryCommand = new SlashCommandBuilder()
  .setName("summary")
  .setDescription("Summarize recent messages in this channel.")
  .setDMPermission(false)
  .addIntegerOption((option) =>
    option
      .setName("hours")
      .setDescription("How many hours to summarize. Defaults to 24.")
      .setRequired(false)
      .setMinValue(minHours)
      .setMaxValue(maxHours),
  );

export async function handleSummaryCommand(
  interaction: ChatInputCommandInteraction,
  service: SummaryService = summaryService,
): Promise<void> {
  try {
    await handleSummaryCommandInner(interaction, service);
  } catch (err) {
    console.error("Failed to handle summary command:", err);
    await replyEphemeral(interaction, {
      content: "I couldn't summarize this channel right now. Check the bot logs and try again.",
    });
  }
}

async function handleSummaryCommandInner(
  interaction: ChatInputCommandInteraction,
  service: SummaryService,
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

  const hours = interaction.options.getInteger("hours", false) ?? defaultHours;

  if (hours < minHours || hours > maxHours) {
    await replyEphemeral(interaction, {
      content: `Pick a range from ${minHours} to ${maxHours} hours.`,
    });
    return;
  }

  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ ephemeral: true });
  }

  const result = await service.summarize({
    guildId: interaction.guildId,
    channelId: channel.id,
    channel,
    hours,
  });

  if (result.status === "not_enabled") {
    await replyEphemeral(interaction, {
      content: "This channel isn't enabled for summaries yet. Ask a server manager to run `/config channel enable` here.",
    });
    return;
  }

  if (result.status === "empty") {
    await replyEphemeral(interaction, {
      content: `No messages to summarize in the last ${hours}h.`,
    });
    return;
  }

  if (result.status === "missing_content") {
    await replyEphemeral(interaction, {
      content:
        `I found ${result.messageCount} message(s) in the last ${hours}h, but none had readable text to summarize. ` +
        "If you expected text here, make sure the bot has the privileged Message Content intent enabled in the Discord Developer Portal.",
    });
    return;
  }

  const capNote = result.capped
    ? "\n\nNote: I hit the 500-message cap, so older messages in the requested range may be omitted."
    : "";

  await replyEphemeral(interaction, {
    content: `${result.text}${capNote}`,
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
