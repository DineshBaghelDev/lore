import {
  ChannelType,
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
  },
}));

describe("guild config service", () => {
  let repo: GuildConfigRepo;

  beforeEach(() => {
    repo = {
      ensureGuild: vi.fn(async () => undefined),
      setChannelEnabled: vi.fn(async () => undefined),
      getEnabledChannels: vi.fn(async () => ["10", "20"]),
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
});

describe("guild config command", () => {
  let service: GuildConfigService;

  beforeEach(() => {
    service = {
      enableChannel: vi.fn(async () => undefined),
      disableChannel: vi.fn(async () => undefined),
      listEnabledChannels: vi.fn(async () => ["10", "20"]),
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
      ephemeral: true,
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
      ephemeral: true,
    });
  });

  it("lists enabled channels", async () => {
    const { interaction, reply } = createInteraction({ subcommand: "list" });

    await handleGuildConfigCommand(interaction, service);

    expect(service.listEnabledChannels).toHaveBeenCalledWith("guild-1");
    expect(reply).toHaveBeenCalledWith({
      content: "Enabled channels:\n<#10>\n<#20>",
      ephemeral: true,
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
      ephemeral: true,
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
      ephemeral: true,
    });
  });
});

type TestChannel = {
  id: string;
  type: ChannelType;
};

type InteractionArgs = {
  subcommand: "enable" | "disable" | "list";
  optionChannel?: TestChannel | null;
  currentChannel?: TestChannel | null;
  memberPermissions?: PermissionsBitField;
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
      getSubcommandGroup: () => "channel",
      getSubcommand: () => args.subcommand,
      getChannel: () => args.optionChannel ?? null,
    },
    channel: args.currentChannel ?? { id: "current-channel", type: ChannelType.GuildText },
    replied: false,
    deferred: false,
    reply,
    followUp,
  };

  return { interaction: interaction as unknown as ChatInputCommandInteraction, reply, followUp };
}
