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
    setSummonRole: vi.fn(async () => undefined),
    setAnonymize: vi.fn(async () => undefined),
    setRetentionDays: vi.fn(async () => undefined),
    getGuildConfig: vi.fn(async () => ({ summonRoleId: null, anonymize: true, retentionDays: 7 })),
    deleteGuildData: vi.fn(async () => undefined),
  },
}));

const defaultConfig = { summonRoleId: null, anonymize: true, retentionDays: 7 };

describe("guild config service", () => {
  let repo: GuildConfigRepo;

  beforeEach(() => {
    repo = {
      ensureGuild: vi.fn(async () => undefined),
      setChannelEnabled: vi.fn(async () => undefined),
      getEnabledChannels: vi.fn(async () => ["10", "20"]),
      setSummonRole: vi.fn(async () => undefined),
      setAnonymize: vi.fn(async () => undefined),
      setRetentionDays: vi.fn(async () => undefined),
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

  it("delegates privacy and access settings to the repo", async () => {
    const service = createGuildConfigService(repo);

    await service.setSummonRole("guild-1", "role-7");
    await service.setSummonRole("guild-1", null);
    await service.setAnonymize("guild-1", false);
    await service.setRetentionDays("guild-1", 30);
    await service.deleteGuildData("guild-1");

    expect(repo.setSummonRole).toHaveBeenNthCalledWith(1, "guild-1", "role-7");
    expect(repo.setSummonRole).toHaveBeenNthCalledWith(2, "guild-1", null);
    expect(repo.setAnonymize).toHaveBeenCalledWith("guild-1", false);
    expect(repo.setRetentionDays).toHaveBeenCalledWith("guild-1", 30);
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
      setSummonRole: vi.fn(async () => undefined),
      setAnonymize: vi.fn(async () => undefined),
      setRetentionDays: vi.fn(async () => undefined),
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

  it("restricts summaries to a configured role", async () => {
    const { interaction, reply } = createInteraction({
      group: "access",
      subcommand: "set-role",
      role: { id: "role-7" },
    });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setSummonRole).toHaveBeenCalledWith("guild-1", "role-7");
    expect(reply).toHaveBeenCalledWith({
      content: "Only members with <@&role-7> (or Manage Server) can request summaries now.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("clears the summon role so anyone may summon", async () => {
    const { interaction, reply } = createInteraction({ group: "access", subcommand: "clear" });

    await handleGuildConfigCommand(interaction, service);

    expect(service.setSummonRole).toHaveBeenCalledWith("guild-1", null);
    expect(reply).toHaveBeenCalledWith({
      content: "Anyone can request summaries now.",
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
  group?: "channel" | "access" | "privacy";
  subcommand: string;
  optionChannel?: TestChannel | null;
  currentChannel?: TestChannel | null;
  memberPermissions?: PermissionsBitField;
  role?: { id: string } | null;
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
