import {
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type InteractionReplyOptions,
} from "discord.js";
import { guildConfigService, type GuildConfigService } from "./service.js";

type ConfigurableChannel = {
  id: string;
  type: ChannelType;
};

const allowedChannelTypes = new Set<ChannelType>([
  ChannelType.GuildText,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
]);

export const guildConfigCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription("Configure AI summarizer settings.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setDMPermission(false)
  .addSubcommandGroup((group) =>
    group
      .setName("channel")
      .setDescription("Manage channels enabled for summaries.")
      .addSubcommand((subcommand) =>
        subcommand
          .setName("enable")
          .setDescription("Enable summaries in a channel.")
          .addChannelOption((option) =>
            option
              .setName("channel")
              .setDescription("Channel to enable. Defaults to the current channel.")
              .setRequired(false)
              .addChannelTypes(
                ChannelType.GuildText,
                ChannelType.PublicThread,
                ChannelType.PrivateThread,
                ChannelType.AnnouncementThread,
              ),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("disable")
          .setDescription("Disable summaries in a channel.")
          .addChannelOption((option) =>
            option
              .setName("channel")
              .setDescription("Channel to disable. Defaults to the current channel.")
              .setRequired(false)
              .addChannelTypes(
                ChannelType.GuildText,
                ChannelType.PublicThread,
                ChannelType.PrivateThread,
                ChannelType.AnnouncementThread,
              ),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("list").setDescription("List channels enabled for summaries."),
      ),
  );

export async function handleGuildConfigCommand(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService = guildConfigService,
): Promise<void> {
  try {
    await handleGuildConfigCommandInner(interaction, service);
  } catch (err) {
    console.error("Failed to handle guild config command:", err);
    await replyEphemeral(interaction, {
      content: "I couldn't update the server config right now. Check the bot logs and try again.",
    });
  }
}

async function handleGuildConfigCommandInner(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guildId) {
    await replyEphemeral(interaction, {
      content: "Use this command inside a server.",
    });
    return;
  }

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await replyEphemeral(interaction, {
      content: "You need Manage Server permission to configure summary channels.",
    });
    return;
  }

  const group = interaction.options.getSubcommandGroup(false);
  const subcommand = interaction.options.getSubcommand();

  if (group !== "channel") {
    await replyEphemeral(interaction, {
      content: "Unknown config command.",
    });
    return;
  }

  if (subcommand === "list") {
    const channelIds = await service.listEnabledChannels(interaction.guildId);
    await replyEphemeral(interaction, {
      content:
        channelIds.length === 0
          ? "No channels enabled yet."
          : `Enabled channels:\n${channelIds.map((id) => `<#${id}>`).join("\n")}`,
    });
    return;
  }

  const channel = getTargetChannel(interaction);

  if (!channel || !allowedChannelTypes.has(channel.type)) {
    await replyEphemeral(interaction, {
      content: "Pick a text channel or thread I can summarize.",
    });
    return;
  }

  if (subcommand === "enable") {
    await service.enableChannel(interaction.guildId, channel.id);
    await replyEphemeral(interaction, {
      content: `<#${channel.id}> enabled for summaries.`,
    });
    return;
  }

  if (subcommand === "disable") {
    await service.disableChannel(interaction.guildId, channel.id);
    await replyEphemeral(interaction, {
      content: `<#${channel.id}> disabled.`,
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown channel config command.",
  });
}

function getTargetChannel(interaction: ChatInputCommandInteraction): ConfigurableChannel | null {
  const optionChannel = interaction.options.getChannel("channel", false);
  const channel = optionChannel ?? interaction.channel;

  if (!channel || typeof channel.type !== "number") {
    return null;
  }

  return {
    id: channel.id,
    type: channel.type,
  };
}

async function replyEphemeral(
  interaction: ChatInputCommandInteraction,
  options: InteractionReplyOptions,
): Promise<void> {
  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({ ...options, ephemeral: true });
    return;
  }

  await interaction.reply({ ...options, ephemeral: true });
}
