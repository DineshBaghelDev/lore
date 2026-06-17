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
const minSummaryMaxHours = 1;
const maxSummaryMaxHours = 168;
const minCommandUseLimit = 0;
const maxCommandUseLimit = 1000;

const allowedChannelTypes = new Set<ChannelType>([
  ChannelType.GuildText,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
]);

export const guildConfigCommand = new SlashCommandBuilder()
  .setName("lore-config")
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
          .setName("add-role")
          .setDescription("Allow a role to request summaries.")
          .addRoleOption((option) =>
            option
              .setName("role")
              .setDescription("Role to allow.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("remove-role")
          .setDescription("Stop allowing a role to request summaries.")
          .addRoleOption((option) =>
            option
              .setName("role")
              .setDescription("Role to revoke.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("add-user")
          .setDescription("Allow a specific member to request summaries.")
          .addUserOption((option) =>
            option
              .setName("user")
              .setDescription("Member to allow.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("remove-user")
          .setDescription("Stop allowing a specific member to request summaries.")
          .addUserOption((option) =>
            option
              .setName("user")
              .setDescription("Member to revoke.")
              .setRequired(true),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("admins-only")
          .setDescription("Lock summaries to Manage Server members only."),
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName("clear")
          .setDescription("Clear all restrictions so everyone may request summaries."),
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
  )
  .addSubcommandGroup((group) =>
    group
      .setName("summary")
      .setDescription("Control summary lookback limits.")
      .addSubcommand((subcommand) =>
        subcommand
          .setName("set-limit")
          .setDescription("Set the maximum lookback window for /lore summary.")
          .addIntegerOption((option) =>
            option
              .setName("hours")
              .setDescription(`Maximum lookback in hours (${minSummaryMaxHours}-${maxSummaryMaxHours}).`)
              .setRequired(true)
              .setMinValue(minSummaryMaxHours)
              .setMaxValue(maxSummaryMaxHours),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("show").setDescription("Show the current summary lookback limit."),
      ),
  )
  .addSubcommandGroup((group) =>
    group
      .setName("usage")
      .setDescription("Control per-user summary and catch-up usage limits.")
      .addSubcommand((subcommand) =>
        subcommand
          .setName("set-limit")
          .setDescription("Set the combined per-user summary and catch-up use limit.")
          .addIntegerOption((option) =>
            option
              .setName("uses")
              .setDescription(`Allowed uses per user (${minCommandUseLimit}-${maxCommandUseLimit}; 0 disables).`)
              .setRequired(true)
              .setMinValue(minCommandUseLimit)
              .setMaxValue(maxCommandUseLimit),
          ),
      )
      .addSubcommand((subcommand) =>
        subcommand.setName("show").setDescription("Show the current per-user usage limit."),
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

  if (group === "summary") {
    await handleSummaryGroup(interaction, service);
    return;
  }

  if (group === "usage") {
    await handleUsageGroup(interaction, service);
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

  if (subcommand === "add-role") {
    const role = interaction.options.getRole("role", true);
    await service.addSummonRole(guildId, role.id);
    await replyEphemeral(interaction, {
      content: `<@&${role.id}> can request summaries now.`,
    });
    return;
  }

  if (subcommand === "remove-role") {
    const role = interaction.options.getRole("role", true);
    await service.removeSummonRole(guildId, role.id);
    await replyEphemeral(interaction, {
      content: `<@&${role.id}> can no longer request summaries (unless allowed another way or via Manage Server).`,
    });
    return;
  }

  if (subcommand === "add-user") {
    const user = interaction.options.getUser("user", true);
    await service.addSummonUser(guildId, user.id);
    await replyEphemeral(interaction, {
      content: `<@${user.id}> can request summaries now.`,
    });
    return;
  }

  if (subcommand === "remove-user") {
    const user = interaction.options.getUser("user", true);
    await service.removeSummonUser(guildId, user.id);
    await replyEphemeral(interaction, {
      content: `<@${user.id}> can no longer request summaries (unless allowed via a role or Manage Server).`,
    });
    return;
  }

  if (subcommand === "admins-only") {
    await service.lockToAdmins(guildId);
    await replyEphemeral(interaction, {
      content: "Locked down. Only members with Manage Server can request summaries now.",
    });
    return;
  }

  if (subcommand === "clear") {
    await service.clearSummonAccess(guildId);
    await replyEphemeral(interaction, {
      content: "Restrictions cleared. Anyone can request summaries now.",
    });
    return;
  }

  if (subcommand === "show") {
    const { adminsOnly, roleIds, userIds } = await service.getSummonAccess(guildId);

    if (adminsOnly) {
      await replyEphemeral(interaction, {
        content: "Locked down: only members with Manage Server can request summaries.",
      });
      return;
    }

    if (roleIds.length === 0 && userIds.length === 0) {
      await replyEphemeral(interaction, {
        content: "Anyone can request summaries.",
      });
      return;
    }

    const lines = [
      ...roleIds.map((id) => `• <@&${id}>`),
      ...userIds.map((id) => `• <@${id}>`),
    ];
    await replyEphemeral(interaction, {
      content: `Summaries are restricted to the following (plus Manage Server):\n${lines.join("\n")}`,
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

async function handleSummaryGroup(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  const guildId = interaction.guildId as string;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "set-limit") {
    const hours = interaction.options.getInteger("hours", true);
    await service.setSummaryMaxHours(guildId, hours);
    await replyEphemeral(interaction, {
      content: `/lore summary can now look back up to ${hours} hour(s).`,
    });
    return;
  }

  if (subcommand === "show") {
    const cfg = await service.getGuildConfig(guildId);
    await replyEphemeral(interaction, {
      content: `/lore summary can look back up to ${cfg.summaryMaxHours} hour(s).`,
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown summary command.",
  });
}

async function handleUsageGroup(
  interaction: ChatInputCommandInteraction,
  service: GuildConfigService,
): Promise<void> {
  const guildId = interaction.guildId as string;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "set-limit") {
    const uses = interaction.options.getInteger("uses", true);
    await service.setCommandUseLimit(guildId, uses);
    await replyEphemeral(interaction, {
      content:
        uses === 0
          ? "Per-user summary and catch-up usage limits are disabled."
          : `Each member can now use /lore summary or /lore catch-up ${uses} time(s) total.`,
    });
    return;
  }

  if (subcommand === "show") {
    const cfg = await service.getGuildConfig(guildId);
    await replyEphemeral(interaction, {
      content:
        cfg.commandUseLimit === 0
          ? "Per-user summary and catch-up usage limits are disabled."
          : `Each member can use /lore summary or /lore catch-up ${cfg.commandUseLimit} time(s) total.`,
    });
    return;
  }

  await replyEphemeral(interaction, {
    content: "Unknown usage command.",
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
