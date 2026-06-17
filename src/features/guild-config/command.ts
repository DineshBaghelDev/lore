import {
  ChannelType,
  MessageFlags,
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

const minRetentionDays = 1;
const maxRetentionDays = 90;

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
  )
  .addSubcommandGroup((group) =>
    group
      .setName("access")
      .setDescription("Control who may request summaries.")
      .addSubcommand((subcommand) =>
        subcommand
          .setName("set-role")
          .setDescription("Restrict summaries to members with a role (plus Manage Server).")
          .addRoleOption((option) =>
            option
              .setName("role")
              .setDescription("Role allowed to request summaries.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("clear").setDescription("Allow everyone to request summaries."),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("show").setDescription("Show who may request summaries."),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("privacy")
      .setDescription("Privacy controls: anonymization, retention, and data deletion.")
      .addSubcommand((subcommand) =>
        subcommand
          .setName("anonymize")
          .setDescription("Toggle anonymizing authors as \"User N\" in summaries.")
          .addBooleanOption((option) =>
            option
              .setName("enabled")
              .setDescription("On anonymizes authors; off uses display names.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("set-retention")
          .setDescription("Days before stale catch-up checkpoints are pruned.")
          .addIntegerOption((option) =>
            option
              .setName("days")
              .setDescription(`Retention in days (${minRetentionDays}-${maxRetentionDays}).`)
              .setRequired(true)
              .setMinValue(minRetentionDays)
              .setMaxValue(maxRetentionDays),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("delete-data")
          .setDescription("Delete all stored config and checkpoints for this server.")
          .addBooleanOption((option) =>
            option
              .setName("confirm")
              .setDescription("Set to True to confirm permanent deletion.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("show").setDescription("Show current privacy settings."),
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

  if (group === "channel") {
    await handleChannelGroup(interaction, service);
    return;
  }

  if (group === "access") {
    await handleAccessGroup(interaction, service);
    return;
  }

  if (group === "privacy") {
    await handlePrivacyGroup(interaction, service);
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown config command.",
  });
}

async function handleChannelGroup(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  const guildId = interaction.guildId as string;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "list") {
    const channelIds = await service.listEnabledChannels(guildId);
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
    await service.enableChannel(guildId, channel.id);
    await replyEphemeral(interaction, {
      content: `<#${channel.id}> enabled for summaries.`,
    });
    return;
  }

  if (subcommand === "disable") {
    await service.disableChannel(guildId, channel.id);
    await replyEphemeral(interaction, {
      content: `<#${channel.id}> disabled.`,
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown channel config command.",
  });
}

async function handleAccessGroup(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  const guildId = interaction.guildId as string;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "set-role") {
    const role = interaction.options.getRole("role", true);
    await service.setSummonRole(guildId, role.id);
    await replyEphemeral(interaction, {
      content: `Only members with <@&${role.id}> (or Manage Server) can request summaries now.`,
    });
    return;
  }

  if (subcommand === "clear") {
    await service.setSummonRole(guildId, null);
    await replyEphemeral(interaction, {
      content: "Anyone can request summaries now.",
    });
    return;
  }

  if (subcommand === "show") {
    const cfg = await service.getGuildConfig(guildId);
    await replyEphemeral(interaction, {
      content: cfg.summonRoleId
        ? `Summaries are restricted to <@&${cfg.summonRoleId}> (and Manage Server).`
        : "Anyone can request summaries.",
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown access command.",
  });
}

async function handlePrivacyGroup(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  const guildId = interaction.guildId as string;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "anonymize") {
    const enabled = interaction.options.getBoolean("enabled", true);
    await service.setAnonymize(guildId, enabled);
    await replyEphemeral(interaction, {
      content: enabled
        ? 'Summaries will anonymize authors as "User N".'
        : "Summaries will use members' server display names.",
    });
    return;
  }

  if (subcommand === "set-retention") {
    const days = interaction.options.getInteger("days", true);
    await service.setRetentionDays(guildId, days);
    await replyEphemeral(interaction, {
      content: `Stale catch-up checkpoints will be pruned after ${days} day(s).`,
    });
    return;
  }

  if (subcommand === "delete-data") {
    const confirm = interaction.options.getBoolean("confirm", true);

    if (!confirm) {
      await replyEphemeral(interaction, {
        content:
          "This permanently deletes all stored config and checkpoints for this server. " +
          "Re-run with `confirm: True` to proceed.",
      });
      return;
    }

    await service.deleteGuildData(guildId);
    await replyEphemeral(interaction, {
      content:
        "Deleted all stored data for this server (channel config and catch-up checkpoints). " +
        "No message content was ever stored.",
    });
    return;
  }

  if (subcommand === "show") {
    const cfg = await service.getGuildConfig(guildId);
    await replyEphemeral(interaction, {
      content: `Anonymize: ${cfg.anonymize ? "on" : "off"}. Checkpoint retention: ${cfg.retentionDays} day(s).`,
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown privacy command.",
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
    await interaction.followUp({ ...options, flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply({ ...options, flags: MessageFlags.Ephemeral });
}
