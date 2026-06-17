import {
  ChannelType,
  Collection,
  MessageFlags,
  type ChatInputCommandInteraction,
  type Snowflake,
} from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleCatchupCommand } from "./command.js";
import type { CatchupRepo } from "./repo.js";
import { createCatchupService, type CatchupService } from "./service.js";
import type { UsageLimitService } from "../usage-limit/service.js";
import type { FetchableMessage, MessageFetchChannel } from "../summary/fetch.js";
import type { StructuredSummary, SummaryAiClient } from "../summary/summarize.js";

const catchupSummary: StructuredSummary = {
  overview: "Catch-up summary.",
  updates: ["Launch shipped"],
  topics: [],
  decisions: [],
  openQuestions: [],
  actionItems: [],
  heatedConversations: [],
};

const catchupSummaryJson = JSON.stringify(catchupSummary);

vi.mock("../../lib/gemini.js", () => ({
  gemini: {
    models: {
      generateContent: vi.fn(async () => ({ text: "{}" })),
    },
  },
}));

vi.mock("./repo.js", () => ({
  catchupRepo: {
    getCheckpoint: vi.fn(async () => null),
    setCheckpoint: vi.fn(async () => undefined),
    isChannelEnabled: vi.fn(async () => true),
    getGuildSettings: vi.fn(async () => ({
      adminsOnly: false,
      summonRoleIds: [],
      summonUserIds: [],
      anonymize: true,
      summaryMaxHours: 24,
    })),
  },
}));

vi.mock("../usage-limit/service.js", () => ({
  usageLimitService: {
    consumeCommandUse: vi.fn(async () => ({ status: "unlimited" })),
  },
}));

const anyoneRequester = { userId: "user-self", roleIds: [], hasManageGuild: false };

describe("catch-up service", () => {
  let repo: CatchupRepo;
  let ai: SummaryAiClient;
  let usage: UsageLimitService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-17T12:00:00.000Z"));

    repo = {
      getCheckpoint: vi.fn(async () => null),
      setCheckpoint: vi.fn(async () => undefined),
      isChannelEnabled: vi.fn(async () => true),
      getGuildSettings: vi.fn(async () => ({
        adminsOnly: false,
        summonRoleIds: [],
        summonUserIds: [],
        anonymize: true,
        summaryMaxHours: 24,
      })),
    };
    ai = {
      models: {
        generateContent: vi.fn(async () => ({ text: catchupSummaryJson })),
      },
    };
    usage = {
      consumeCommandUse: vi.fn(async () => ({ status: "allowed" as const, limit: 3, used: 1 })),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses a 24h fallback for the first check and advances the checkpoint", async () => {
    const channel = createChannel([
      message("3", "Recent launch update", "2026-06-17T11:30:00.000Z", "user-1"),
      message("2", "Too old", "2026-06-16T11:30:00.000Z", "user-2"),
    ]);
    const service = createCatchupService(repo, ai, usage);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({
      status: "ok",
      summary: catchupSummary,
      messageCount: 1,
      firstCheck: true,
    });

    expect(repo.isChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(usage.consumeCommandUse).toHaveBeenCalledWith("guild-1", "user-9");
    expect(repo.getCheckpoint).toHaveBeenCalledWith("guild-1", "channel-1", "user-9");
    expect(repo.setCheckpoint).toHaveBeenCalledWith(
      "guild-1",
      "channel-1",
      "user-9",
      new Date("2026-06-17T12:00:00.000Z"),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-2.5-flash",
        contents: expect.stringContaining("from the last 24 hour(s)"),
      }),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.not.stringContaining("Too old"),
      }),
    );
  });

  it("uses an existing checkpoint as the fetch boundary", async () => {
    repo.getCheckpoint = vi.fn(async () => new Date("2026-06-17T10:00:00.000Z"));
    const channel = createChannel([
      message("3", "After checkpoint", "2026-06-17T10:30:00.000Z", "user-1"),
      message("2", "Before checkpoint", "2026-06-17T09:59:00.000Z", "user-2"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toMatchObject({
      status: "ok",
      messageCount: 1,
      firstCheck: false,
    });

    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-2.5-flash",
        contents: expect.stringContaining("since 2026-06-17T10:00:00.000Z"),
      }),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.not.stringContaining("Before checkpoint"),
      }),
    );
  });

  it("falls back to the next model when the first one throws", async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(new Error("primary model exploded"))
      .mockResolvedValueOnce({ text: catchupSummaryJson });
    ai = { models: { generateContent } };
    const channel = createChannel([
      message("3", "Recent launch update", "2026-06-17T11:30:00.000Z", "user-1"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toMatchObject({ status: "ok", summary: catchupSummary });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ model: "gemini-2.5-flash" }),
    );
    expect(generateContent).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ model: "gemini-2.5-flash-lite" }),
    );
    expect(repo.setCheckpoint).toHaveBeenCalledTimes(1);
  });

  it("returns ai_unavailable without advancing the checkpoint when all models fail", async () => {
    ai = { models: { generateContent: vi.fn().mockRejectedValue(new Error("rate limited")) } };
    const channel = createChannel([
      message("3", "Recent launch update", "2026-06-17T11:30:00.000Z", "user-1"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "ai_unavailable" });

    expect(ai.models.generateContent).toHaveBeenCalledTimes(2);
    expect(repo.setCheckpoint).not.toHaveBeenCalled();
  });

  it("returns not_enabled without fetching or touching checkpoints", async () => {
    repo.isChannelEnabled = vi.fn(async () => false);
    const channel = createChannel([
      message("1", "Should not fetch", "2026-06-17T11:00:00.000Z", "user-1"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "not_enabled" });

    expect(repo.getCheckpoint).not.toHaveBeenCalled();
    expect(repo.setCheckpoint).not.toHaveBeenCalled();
    expect(usage.consumeCommandUse).not.toHaveBeenCalled();
    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("advances the checkpoint when there is nothing new", async () => {
    repo.getCheckpoint = vi.fn(async () => new Date("2026-06-17T11:00:00.000Z"));
    const channel = createChannel([
      message("1", "Already covered", "2026-06-17T10:59:00.000Z", "user-1"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "empty", firstCheck: false });

    expect(repo.setCheckpoint).toHaveBeenCalledWith(
      "guild-1",
      "channel-1",
      "user-9",
      new Date("2026-06-17T12:00:00.000Z"),
    );
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("advances the checkpoint when messages have no readable content", async () => {
    const channel = createChannel([
      message("2", "", "2026-06-17T11:30:00.000Z", "user-1"),
      message("1", "   ", "2026-06-17T11:00:00.000Z", "user-2"),
    ]);
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "missing_content", messageCount: 2 });

    expect(repo.setCheckpoint).toHaveBeenCalledTimes(1);
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("returns usage_exhausted without reading the checkpoint when the caller has no uses left", async () => {
    usage.consumeCommandUse = vi.fn(async () => ({
      status: "exhausted" as const,
      limit: 3,
      used: 3,
    }));
    const channel = createChannel([
      message("1", "Would fetch if allowed", "2026-06-17T11:30:00.000Z", "user-1"),
    ]);
    const service = createCatchupService(repo, ai, usage);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "usage_exhausted", limit: 3, used: 3 });

    expect(repo.getCheckpoint).not.toHaveBeenCalled();
    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });
});

describe("catch-up command", () => {
  let service: CatchupService;

  beforeEach(() => {
    service = {
      catchUp: vi.fn(async () => ({
        status: "ok" as const,
        summary: catchupSummary,
        messageCount: 2,
        firstCheck: true,
      })),
    };
  });

  it("defers ephemerally and replies with a summary embed carrying the first-check note", async () => {
    const { interaction, deferReply, editReply } = createInteraction();

    await handleCatchupCommand(interaction, service);

    expect(deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(service.catchUp).toHaveBeenCalledWith({
      guildId: "guild-1",
      channelId: "channel-1",
      userId: "user-9",
      channel: interaction.channel,
      requester: { userId: "user-9", roleIds: [], hasManageGuild: false },
    });

    const reply = editReply.mock.calls[0]?.[0] as unknown as {
      embeds?: { toJSON(): { description?: string; footer?: { text: string } } }[];
    };
    const embed = reply.embeds?.[0]?.toJSON();
    expect(embed?.description).toBe("Catch-up summary.");
    expect(embed?.footer?.text).toContain("First check here");
  });

  it("rejects unsupported channels before calling the service", async () => {
    const { interaction, reply } = createInteraction({
      channel: { id: "voice-1", type: ChannelType.GuildVoice },
    });

    await handleCatchupCommand(interaction, service);

    expect(service.catchUp).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith({
      content: "Use this command in a text channel or thread I can summarize.",
      flags: MessageFlags.Ephemeral,
    });
  });

  it("explains when the caller has used their request limit", async () => {
    service.catchUp = vi.fn(async () => ({
      status: "usage_exhausted" as const,
      limit: 3,
      used: 3,
    }));
    const { interaction, editReply } = createInteraction();

    await handleCatchupCommand(interaction, service);

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("3/3") }),
    );
  });
});

type TestChannel = {
  id: string;
  type: ChannelType;
};

function createInteraction(args: { channel?: TestChannel } = {}) {
  const reply = vi.fn(async (_options?: unknown) => undefined);
  const editReply = vi.fn(async (_options?: unknown) => undefined);
  const deferReply = vi.fn(async function defer(this: { deferred: boolean }) {
    this.deferred = true;
  });
  const interaction = {
    inGuild: () => true,
    guildId: "guild-1",
    user: { id: "user-9" },
    channel: args.channel ?? { id: "channel-1", type: ChannelType.GuildText },
    options: {
      getBoolean: () => false,
    },
    replied: false,
    deferred: false,
    reply,
    editReply,
    deferReply,
  };

  return {
    interaction: interaction as unknown as ChatInputCommandInteraction,
    reply,
    editReply,
    deferReply,
  };
}

function createChannel(messages: FetchableMessage[]): MessageFetchChannel {
  const sorted = messages.slice().sort((a, b) => Number(BigInt(b.id) - BigInt(a.id)));
  const fetch = vi.fn(async (options?: { limit?: number; before?: Snowflake }) => {
    const beforeIndex = options?.before
      ? sorted.findIndex((message) => message.id === options.before)
      : -1;
    const start = beforeIndex >= 0 ? beforeIndex + 1 : 0;
    const page = sorted.slice(start, start + (options?.limit ?? 100));

    return new Collection<Snowflake, FetchableMessage>(
      page.map((pageMessage) => [pageMessage.id, pageMessage]),
    );
  });

  return {
    messages: { fetch },
  };
}

function message(
  id: Snowflake,
  content: string,
  isoTimestamp: string,
  authorId: Snowflake,
): FetchableMessage {
  return {
    id,
    content,
    createdTimestamp: new Date(isoTimestamp).getTime(),
    author: {
      id: authorId,
      bot: false,
    },
  };
}
