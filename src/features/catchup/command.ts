import {
  ChannelType,
  MessageFlags,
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
    await respond(interaction, {
      content: "I couldn't catch you up right now. Check the bot logs and try again.",
    });
  }
}

async function handleCatchupCommandInner(
  interaction: ChatInputCommandInteraction,
  service: CatchupService,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guildId) {
    await respond(interaction, {
      content: "Use this command inside a server.",
    });
    return;
  }

  const channel = interaction.channel;

  if (!channel || typeof channel.type !== "number" || !allowedChannelTypes.has(channel.type)) {
    await respond(interaction, {
      content: "Use this command in a text channel or thread I can summarize.",
    });
    return;
  }

  const visible = interaction.options.getBoolean("visible", false) ?? true;

  // Always defer ephemerally so the loading state and any error, permission, or
  // status notice stays private; a successful summary is reposted publicly below
  // when `visible` is set.
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }

  const result = await service.catchUp({
    guildId: interaction.guildId,
    channelId: channel.id,
    userId: interaction.user.id,
    channel,
    requester: getRequester(interaction),
  });

  if (result.status === "not_allowed") {
    await respond(interaction, {
      content:
        "You don't have permission to request summaries in this server. Ask a server manager for access.",
    });
    return;
  }

  if (result.status === "not_enabled") {
    await respond(interaction, {
      content: "This channel isn't enabled for summaries yet. Ask a server manager to run `/config channel enable` here.",
    });
    return;
  }

  if (result.status === "missing_permissions") {
    await respond(interaction, {
      content:
        "I can't read this channel's history. Ask a server manager to grant me View Channel and Read Message History here.",
    });
    return;
  }

  if (result.status === "empty") {
    await respond(interaction, {
      content: result.firstCheck
        ? "First check here: I looked back 24h, and there was nothing new to summarize."
        : "You're all caught up - nothing new since your last check.",
    });
    return;
  }

  if (result.status === "missing_content") {
    await respond(interaction, {
      content:
        `I found ${result.messageCount} message(s) since your last check, but none had readable text to summarize. ` +
        "If you expected text here, make sure the bot has the privileged Message Content intent enabled in the Discord Developer Portal.",
    });
    return;
  }

  if (result.status === "ai_unavailable") {
    await respond(interaction, {
      content:
        "The summarizer is rate-limited or unavailable right now. Give it a minute and try again.",
    });
    return;
  }

  const embeds = renderSummary(result.summary, { capped: result.capped, firstCheck: result.firstCheck });

  if (visible) {
    // Post the summary as a normal channel message so it is reliably public and
    // persistent — an interaction follow-up tied to an ephemeral defer can flash
    // and vanish — then confirm privately via the ephemeral reply.
    await channel.send({ embeds });
    await respond(interaction, { content: "Catch-up posted in the channel. ✅" });
    return;
  }

  await respond(interaction, { embeds });
}

// Once the interaction is deferred (always ephemerally), edit that ephemeral
// reply; before the defer, reply ephemerally so pre-defer usage errors stay
// private.
async function respond(
  interaction: ChatInputCommandInteraction,
  options: InteractionReplyOptions,
): Promise<void> {
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply({ content: options.content, embeds: options.embeds });
    return;
  }

  await interaction.reply({ ...options, flags: MessageFlags.Ephemeral });
}
