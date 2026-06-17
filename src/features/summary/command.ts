import {
  ChannelType,
  MessageFlags,
  SlashCommandSubcommandBuilder,
  type ChatInputCommandInteraction,
  type InteractionReplyOptions,
} from "discord.js";
import { getRequester } from "../guild-config/access.js";
import { renderSummary } from "./render.js";
import { summaryService, type SummaryService } from "./service.js";

const minHours = 1;
const maxHours = 168;

const allowedChannelTypes = new Set<ChannelType>([
  ChannelType.GuildText,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
]);

// Configures the `/lore summary` subcommand on the shared `/lore` base command.
export function buildSummarySubcommand(
  subcommand: SlashCommandSubcommandBuilder,
): SlashCommandSubcommandBuilder {
  return subcommand
    .setName("summary")
    .setDescription("Summarize recent messages in this channel.")
    .addIntegerOption((option) =>
      option
        .setName("hours")
        .setDescription("How many hours to summarize. Defaults to 24, capped by server config.")
        .setRequired(false)
        .setMinValue(minHours)
        .setMaxValue(maxHours),
    )
    .addBooleanOption((option) =>
      option
        .setName("visible")
        .setDescription("Post in the channel for everyone (default). Set False to keep it private to you.")
        .setRequired(false),
    );
}

export async function handleSummaryCommand(
  interaction: ChatInputCommandInteraction,
  service: SummaryService = summaryService,
): Promise<void> {
  try {
    await handleSummaryCommandInner(interaction, service);
  } catch (err) {
    console.error("Failed to handle summary command:", err);
    await respond(interaction, {
      content: "I couldn't summarize this channel right now. Check the bot logs and try again.",
    });
  }
}

async function handleSummaryCommandInner(
  interaction: ChatInputCommandInteraction,
  service: SummaryService,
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

  const requestedHours = interaction.options.getInteger("hours", false);

  if (requestedHours !== null && (requestedHours < minHours || requestedHours > maxHours)) {
    await respond(interaction, {
      content: `Pick a range from ${minHours} to ${maxHours} hours.`,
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

  const result = await service.summarize({
    guildId: interaction.guildId,
    channelId: channel.id,
    channel,
    hours: requestedHours ?? undefined,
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

  if (result.status === "range_too_large") {
    await respond(interaction, {
      content:
        `This server only allows summaries up to ${result.maxHours}h. ` +
        "Ask a server manager to change `/lore-config summary set-limit` if needed.",
    });
    return;
  }

  if (result.status === "usage_exhausted") {
    await respond(interaction, {
      content:
        `You've used ${result.used}/${result.limit} summary or catch-up request(s) in this server. ` +
        "Ask a server manager to change `/lore-config usage set-limit` if needed.",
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
      content: `No messages to summarize in the last ${result.hours}h.`,
    });
    return;
  }

  if (result.status === "missing_content") {
    await respond(interaction, {
      content:
        `I found ${result.messageCount} message(s) in the last ${result.hours}h, but none had readable text to summarize. ` +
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

  const pages = renderSummary(result.summary, {});

  if (visible) {
    // Post the summary as normal channel messages so it is reliably public and
    // persistent — an interaction follow-up tied to an ephemeral defer can flash
    // and vanish. Long summaries span multiple pages, sent in order.
    for (const embeds of pages) {
      await channel.send({ embeds });
    }
    await respond(interaction, { content: "Summary posted in the channel. ✅" });
    return;
  }

  // Private: the deferred ephemeral reply carries the first page; any extra
  // pages follow as further ephemeral messages so nothing is dropped.
  await respond(interaction, { embeds: pages[0] });

  for (const embeds of pages.slice(1)) {
    await interaction.followUp({ embeds, flags: MessageFlags.Ephemeral });
  }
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
