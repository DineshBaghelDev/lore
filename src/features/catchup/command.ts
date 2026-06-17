import {
  ChannelType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type InteractionReplyOptions,
} from "discord.js";
import { getRequester } from "../guild-config/access.js";
import { renderSummary } from "../summary/render.js";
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
  .setDMPermission(false)
  .addBooleanOption((option) =>
    option
      .setName("visible")
      .setDescription("Post in the channel for everyone (default). Set False to keep it private to you.")
      .setRequired(false),
  );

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

  const visible = interaction.options.getBoolean("visible", false) ?? true;

  // Always defer ephemerally so the loading state and any error stay private;
  // a successful summary is posted publicly afterwards when `visible` is set.
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ ephemeral: true });
  }

  const result = await service.catchUp({
    guildId: interaction.guildId,
    channelId: channel.id,
    userId: interaction.user.id,
    channel,
    requester: getRequester(interaction),
  });

  if (result.status === "not_allowed") {
    await replyEphemeral(interaction, {
      content:
        "You don't have permission to request summaries in this server. Ask a server manager for access.",
    });
    return;
  }

  if (result.status === "not_enabled") {
    await replyEphemeral(interaction, {
      content: "This channel isn't enabled for summaries yet. Ask a server manager to run `/config channel enable` here.",
    });
    return;
  }

  if (result.status === "missing_permissions") {
    await replyEphemeral(interaction, {
      content:
        "I can't read this channel's history. Ask a server manager to grant me View Channel and Read Message History here.",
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

  const embed = renderSummary(result.summary, { capped: result.capped, firstCheck: result.firstCheck });

  if (visible) {
    // Post the summary publicly, then drop the ephemeral "thinking" placeholder
    // so the only thing left is the public embed (no private "only you" confirm).
    await interaction.followUp({ embeds: [embed], ephemeral: false });
    await interaction.deleteReply();
    return;
  }

  await replyEphemeral(interaction, { embeds: [embed] });
}

async function replyEphemeral(
  interaction: ChatInputCommandInteraction,
  options: InteractionReplyOptions,
): Promise<void> {
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply({ content: options.content, embeds: options.embeds });
    return;
  }

  await interaction.reply({ ...options, ephemeral: true });
}
