import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  PermissionsBitField,
  type ChatInputCommandInteraction,
} from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleGuildConfigCommand } from "./command.js";
import type { GuildConfigRepo } from "./repo.js";
import { createGuildConfigService, type GuildConfigService } from "./service.js";

vi.mock("./repo.js", () => ({
  guildConfigRepo: {
    ensureGuild: vi.fn(async () => undefined),
    setChannelEnabled: vi.fn(async () => undefined),
    getEnabledChannels: vi.fn(async () => []),
    addSummonPrincipal: vi.fn(async () => undefined),
    removeSummonPrincipal: vi.fn(async () => undefined),
    clearSummonPrincipals: vi.fn(async () => undefined),
    setAdminsOnly: vi.fn(async () => undefined),
    getSummonAccess: vi.fn(async () => ({ adminsOnly: false, roleIds: [], userIds: [] })),
    setAnonymize: vi.fn(async () => undefined),
    setRetentionDays: vi.fn(async () => undefined),
    setSummaryMaxHours: vi.fn(async () => undefined),
    setCommandUseLimit: vi.fn(async () => undefined),
    getGuildConfig: vi.fn(async () => ({
      anonymize: true,
      retentionDays: 7,
      summaryMaxHours: 24,
      commandUseLimit: 3,
    })),
    deleteGuildData: vi.fn(async () => undefined),
  },
}));

const defaultConfig = { anonymize: true, retentionDays: 7, summaryMaxHours: 24, commandUseLimit: 3 };

describe("guild config service", () => {
  let repo: GuildConfigRepo;

  beforeEach(() => {
    repo = {
      ensureGuild: vi.fn(async () => undefined),
      setChannelEnabled: vi.fn(async () => undefined),
      getEnabledChannels: vi.fn(async () => ["10", "20"]),
      addSummonPrincipal: vi.fn(async () => undefined),
      removeSummonPrincipal: vi.fn(async () => undefined),
      clearSummonPrincipals: vi.fn(async () => undefined),
      setAdminsOnly: vi.fn(async () => undefined),
      getSummonAccess: vi.fn(async () => ({ adminsOnly: false, roleIds: [], userIds: [] })),
      setAnonymize: vi.fn(async () => undefined),
      setRetentionDays: vi.fn(async () => undefined),
      setSummaryMaxHours: vi.fn(async () => undefined),
      setCommandUseLimit: vi.fn(async () => undefined),
      getGuildConfig: vi.fn(async () => defaultConfig),
      deleteGuildData: vi.fn(async () => undefined),
    };
  });

  it("enables channels idempotently through the repo", async () => {
    const service = createGuildConfigService(repo);

    await service.enableChannel("guild-1", "channel-1");
    await service.enableChannel("guild-1", "channel-1");

    expect(repo.ensureGuild).toHaveBeenCalledTimes(2);
    expect(repo.setChannelEnabled).toHaveBeenNthCalledWith(1, "guild-1", "channel-1", true);
    expect(repo.setChannelEnabled).toHaveBeenNthCalledWith(2, "guild-1", "channel-1", true);
  });

  it("disables channels through the repo", async () => {
    const service = createGuildConfigService(repo);

    await service.disableChannel("guild-1", "channel-1");

    expect(repo.ensureGuild).toHaveBeenCalledWith("guild-1");
    expect(repo.setChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1", false);
  });

  it("lists enabled channels after ensuring the guild row exists", async () => {
    const service = createGuildConfigService(repo);

    await expect(service.listEnabledChannels("guild-1")).resolves.toEqual(["10", "20"]);
    expect(repo.ensureGuild).toHaveBeenCalledWith("guild-1");
    expect(repo.getEnabledChannels).toHaveBeenCalledWith("guild-1");
  });

  it("adds summon principals and leaves admins-only mode", async () => {
    const service = createGuildConfigService(repo);

    await service.addSummonRole("guild-1", "role-7");
    await service.addSummonUser("guild-1", "user-3");

    expect(repo.setAdminsOnly).toHaveBeenCalledWith("guild-1", false);
    expect(repo.addSummonPrincipal).toHaveBeenNthCalledWith(1, "guild-1", "role", "role-7");
    expect(repo.addSummonPrincipal).toHaveBeenNthCalledWith(2, "guild-1", "user", "user-3");
  });

  it("removes summon principals through the repo", async () => {
    const service = createGuildConfigService(repo);

    await service.removeSummonRole("guild-1", "role-7");
    await service.removeSummonUser("guild-1", "user-3");

    expect(repo.removeSummonPrincipal).toHaveBeenNthCalledWith(1, "guild-1", "role", "role-7");
    expect(repo.removeSummonPrincipal).toHaveBeenNthCalledWith(2, "guild-1", "user", "user-3");
  });

  it("locks summaries to admins via the flag", async () => {
    const service = createGuildConfigService(repo);

    await service.lockToAdmins("guild-1");

    expect(repo.setAdminsOnly).toHaveBeenCalledWith("guild-1", true);
  });

  it("clears both the allow-list and admins-only mode", async () => {
    const service = createGuildConfigService(repo);

    await service.clearSummonAccess("guild-1");

    expect(repo.clearSummonPrincipals).toHaveBeenCalledWith("guild-1");
    expect(repo.setAdminsOnly).toHaveBeenCalledWith("guild-1", false);
  });

  it("delegates privacy settings to the repo", async () => {
    const service = createGuildConfigService(repo);

    await service.setAnonymize("guild-1", false);
    await service.setRetentionDays("guild-1", 30);
    await service.setSummaryMaxHours("guild-1", 12);
    await service.setCommandUseLimit("guild-1", 3);
    await service.deleteGuildData("guild-1");

    expect(repo.setAnonymize).toHaveBeenCalledWith("guild-1", false);
    expect(repo.setRetentionDays).toHaveBeenCalledWith("guild-1", 30);
    expect(repo.setSummaryMaxHours).toHaveBeenCalledWith("guild-1", 12);
    expect(repo.setCommandUseLimit).toHaveBeenCalledWith("guild-1", 3);
    expect(repo.deleteGuildData).toHaveBeenCalledWith("guild-1");
  });
});

describe("guild config command", () => {
  let service: GuildConfigService;

  beforeEach(() => {
    service = {
      enableChannel: vi.fn(async () => undefined),
      disableChannel: vi.fn(async () => undefined),
      listEnabledChannels: vi.fn(async () => ["10", "20"]),
      addSummonRole: vi.fn(async () => undefined),
      removeSummonRole: vi.fn(async () => undefined),
      addSummonUser: vi.fn(async () => undefined),
      removeSummonUser: vi.fn(async () => undefined),
      lockToAdmins: vi.fn(async () => undefined),
      clearSummonAccess: vi.fn(async () => undefined),
      getSummonAccess: vi.fn(async () => ({ adminsOnly: false, roleIds: [], userIds: [] })),
      setAnonymize: vi.fn(async () => undefined),
      setRetentionDays: vi.fn(async () => undefined),
      setSummaryMaxHours: vi.fn(async () => undefined),
      setCommandUseLimit: vi.fn(async () => undefined),
      getGuildConfig: vi.fn(async () => defaultConfig),
      deleteGuildData: vi.fn(async () => undefined),
    };
  });

  it("enables the selected text channel", async () => {
    const { interaction, reply } = createInteraction({
      subcommand: "enable",
      optionChannel: { id: "channel-1", type: ChannelType.GuildText },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.enableChannel).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(reply).toHaveBeenCalledWith({
      content: "<#channel-1> enabled for summaries.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("disables the current thread when no channel option is supplied", async () => {
    const { interaction, reply } = createInteraction({
      subcommand: "disable",
      currentChannel: { id: "thread-1", type: ChannelType.PublicThread },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.disableChannel).toHaveBeenCalledWith("guild-1", "thread-1");
    expect(reply).toHaveBeenCalledWith({
      content: "<#thread-1> disabled.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("lists enabled channels", async () => {
    const { interaction, reply } = createInteraction({ subcommand: "list" });

    await handleGuildConfigCommand(interaction, service);

    expect(service.listEnabledChannels).toHaveBeenCalledWith("guild-1");
    expect(reply).toHaveBeenCalledWith({
      content: "Enabled channels:\n<#10>\n<#20>",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("rejects invalid channels without calling the service", async () => {
    const { interaction, reply } = createInteraction({
      subcommand: "enable",
      optionChannel: { id: "voice-1", type: ChannelType.GuildVoice },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.enableChannel).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith({
      content: "Pick a text channel or thread I can summarize.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("requires Manage Server permission", async () => {
    const { interaction, reply } = createInteraction({
      subcommand: "enable",
      memberPermissions: new PermissionsBitField(),
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.enableChannel).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith({
      content: "You need Manage Server permission to configure summary channels.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("adds a role to the summon allow-list", async () => {
    const { interaction, reply } = createInteraction({
      group: "access",
      subcommand: "add-role",
      role: { id: "role-7" },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.addSummonRole).toHaveBeenCalledWith("guild-1", "role-7");
    expect(reply).toHaveBeenCalledWith({
      content: "<@&role-7> can request summaries now.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("removes a role from the summon allow-list", async () => {
    const { interaction, reply } = createInteraction({
      group: "access",
      subcommand: "remove-role",
      role: { id: "role-7" },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.removeSummonRole).toHaveBeenCalledWith("guild-1", "role-7");
    expect(reply).toHaveBeenCalledWith({
      content:
        "<@&role-7> can no longer request summaries (unless allowed another way or via Manage Server).",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("adds a user to the summon allow-list", async () => {
    const { interaction, reply } = createInteraction({
      group: "access",
      subcommand: "add-user",
      user: { id: "user-3" },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.addSummonUser).toHaveBeenCalledWith("guild-1", "user-3");
    expect(reply).toHaveBeenCalledWith({
      content: "<@user-3> can request summaries now.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("removes a user from the summon allow-list", async () => {
    const { interaction, reply } = createInteraction({
      group: "access",
      subcommand: "remove-user",
      user: { id: "user-3" },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.removeSummonUser).toHaveBeenCalledWith("guild-1", "user-3");
    expect(reply).toHaveBeenCalledWith({
      content:
        "<@user-3> can no longer request summaries (unless allowed via a role or Manage Server).",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("locks summaries to admins only", async () => {
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "admins-only" });

    await handleGuildConfigCommand(interaction, service);

    expect(service.lockToAdmins).toHaveBeenCalledWith("guild-1");
    expect(reply).toHaveBeenCalledWith({
      content: "Locked down. Only members with Manage Server can request summaries now.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("clears the summon restrictions so anyone may summon", async () => {
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "clear" });

    await handleGuildConfigCommand(interaction, service);

    expect(service.clearSummonAccess).toHaveBeenCalledWith("guild-1");
    expect(reply).toHaveBeenCalledWith({
      content: "Restrictions cleared. Anyone can request summaries now.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("shows the configured summon allow-list", async () => {
    service.getSummonAccess = vi.fn(async () => ({
      adminsOnly: false,
      roleIds: ["role-7"],
      userIds: ["user-3"],
    }));
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "show" });

    await handleGuildConfigCommand(interaction, service);

    expect(reply).toHaveBeenCalledWith({
      content:
        "Summaries are restricted to the following (plus Manage Server):\n• <@&role-7>\n• <@user-3>",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("reports admins-only on show", async () => {
    service.getSummonAccess = vi.fn(async () => ({ adminsOnly: true, roleIds: [], userIds: [] }));
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "show" });

    await handleGuildConfigCommand(interaction, service);

    expect(reply).toHaveBeenCalledWith({
      content: "Locked down: only members with Manage Server can request summaries.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("reports an open allow-list on show", async () => {
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "show" });

    await handleGuildConfigCommand(interaction, service);

    expect(reply).toHaveBeenCalledWith({
      content: "Anyone can request summaries.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("turns anonymization off", async () => {
    const { interaction, reply } = createInteraction({
      group: "privacy",
      subcommand: "anonymize",
      boolean: false,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setAnonymize).toHaveBeenCalledWith("guild-1", false);
    expect(reply).toHaveBeenCalledWith({
      content: "Summaries will use members' server display names.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("sets the checkpoint retention window", async () => {
    const { interaction, reply } = createInteraction({
      group: "privacy",
      subcommand: "set-retention",
      integer: 30,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setRetentionDays).toHaveBeenCalledWith("guild-1", 30);
    expect(reply).toHaveBeenCalledWith({
      content: "Stale catch-up checkpoints will be pruned after 30 day(s).",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("sets the summary lookback limit", async () => {
    const { interaction, reply } = createInteraction({
      group: "summary",
      subcommand: "set-limit",
      integer: 12,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setSummaryMaxHours).toHaveBeenCalledWith("guild-1", 12);
    expect(reply).toHaveBeenCalledWith({
      content: "/lore summary can now look back up to 12 hour(s).",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("shows the summary lookback limit", async () => {
    service.getGuildConfig = vi.fn(async () => ({
      anonymize: true,
      retentionDays: 7,
      summaryMaxHours: 12,
      commandUseLimit: 3,
    }));
    const { interaction, reply } = createInteraction({
      group: "summary",
      subcommand: "show",
    });

    await handleGuildConfigCommand(interaction, service);

    expect(reply).toHaveBeenCalledWith({
      content: "/lore summary can look back up to 12 hour(s).",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("sets the command usage limit", async () => {
    const { interaction, reply } = createInteraction({
      group: "usage",
      subcommand: "set-limit",
      integer: 3,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setCommandUseLimit).toHaveBeenCalledWith("guild-1", 3);
    expect(reply).toHaveBeenCalledWith({
      content: "Each member can now use /lore summary or /lore catch-up 3 time(s) total.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("allows disabling the command usage limit", async () => {
    const { interaction, reply } = createInteraction({
      group: "usage",
      subcommand: "set-limit",
      integer: 0,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setCommandUseLimit).toHaveBeenCalledWith("guild-1", 0);
    expect(reply).toHaveBeenCalledWith({
      content: "Per-user summary and catch-up usage limits are disabled.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("shows the command usage limit", async () => {
    service.getGuildConfig = vi.fn(async () => defaultConfig);
    const { interaction, reply } = createInteraction({
      group: "usage",
      subcommand: "show",
    });

    await handleGuildConfigCommand(interaction, service);

    expect(reply).toHaveBeenCalledWith({
      content: "Each member can use /lore summary or /lore catch-up 3 time(s) total.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("refuses to delete server data without confirmation", async () => {
    const { interaction, reply } = createInteraction({
      group: "privacy",
      subcommand: "delete-data",
      boolean: false,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.deleteGuildData).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith({
      content:
        "This permanently deletes all stored config and checkpoints for this server. " +
        "Re-run with `confirm: True` to proceed.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("deletes server data when confirmed", async () => {
    const { interaction, reply } = createInteraction({
      group: "privacy",
      subcommand: "delete-data",
      boolean: true,
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.deleteGuildData).toHaveBeenCalledWith("guild-1");
    expect(reply).toHaveBeenCalledWith({
      content:
        "Deleted all stored data for this server (channel config and catch-up checkpoints). " +
        "No message content was ever stored.",
      flags: MessageFlags.Ephemeral,
    });
  });
});

type TestChannel = {
  id: string;
  type: ChannelType;
};

type InteractionArgs = {
  group?: "channel" | "access" | "privacy" | "summary" | "usage";
  subcommand: string;
  optionChannel?: TestChannel | null;
  currentChannel?: TestChannel | null;
  memberPermissions?: PermissionsBitField;
  role?: { id: string } | null;
  user?: { id: string } | null;
  boolean?: boolean | null;
  integer?: number | null;
};

function createInteraction(args: InteractionArgs) {
  const reply = vi.fn(async () => undefined);
  const followUp = vi.fn(async () => undefined);
  const interaction = {
    inGuild: () => true,
    guildId: "guild-1",
    memberPermissions:
      args.memberPermissions ?? new PermissionsBitField(PermissionFlagsBits.ManageGuild),
    options: {
      getSubcommandGroup: () => args.group ?? "channel",
      getSubcommand: () => args.subcommand,
      getChannel: () => args.optionChannel ?? null,
      getRole: () => args.role ?? null,
      getUser: () => args.user ?? null,
      getBoolean: () => args.boolean ?? null,
      getInteger: () => args.integer ?? null,
    },
    channel: args.currentChannel ?? { id: "current-channel", type: ChannelType.GuildText },
    replied: false,
    deferred: false,
    reply,
    followUp,
  };

  return { interaction: interaction as unknown as ChatInputCommandInteraction, reply, followUp };
}
