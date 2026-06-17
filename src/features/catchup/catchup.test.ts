import { ChannelType, Collection, type ChatInputCommandInteraction, type Snowflake } from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleCatchupCommand } from "./command.js";
import type { CatchupRepo } from "./repo.js";
import { createCatchupService, type CatchupService } from "./service.js";
import type { FetchableMessage, MessageFetchChannel } from "../summary/fetch.js";
import type { SummaryAiClient } from "../summary/summarize.js";

vi.mock("../../lib/gemini.js", () => ({
  gemini: {
    models: {
      generateContent: vi.fn(async () => ({ text: "mock summary" })),
    },
  },
}));

vi.mock("./repo.js", () => ({
  catchupRepo: {
    getCheckpoint: vi.fn(async () => null),
    setCheckpoint: vi.fn(async () => undefined),
    isChannelEnabled: vi.fn(async () => true),
  },
}));

describe("catch-up service", () => {
  let repo: CatchupRepo;
  let ai: SummaryAiClient;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-17T12:00:00.000Z"));

    repo = {
      getCheckpoint: vi.fn(async () => null),
      setCheckpoint: vi.fn(async () => undefined),
      isChannelEnabled: vi.fn(async () => true),
    };
    ai = {
      models: {
        generateContent: vi.fn(async () => ({ text: "Catch-up summary." })),
      },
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
    const service = createCatchupService(repo, ai);

    await expect(
      service.catchUp({
        guildId: "guild-1",
        channelId: "channel-1",
        userId: "user-9",
        channel,
      }),
    ).resolves.toEqual({
      status: "ok",
      text: "Catch-up summary.",
      messageCount: 1,
      capped: false,
      firstCheck: true,
    });

    expect(repo.isChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(repo.getCheckpoint).toHaveBeenCalledWith("guild-1", "channel-1", "user-9");
    expect(repo.setCheckpoint).toHaveBeenCalledWith(
      "guild-1",
      "channel-1",
      "user-9",
      new Date("2026-06-17T12:00:00.000Z"),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.stringContaining("from the last 24 hour(s)"),
    });
    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.not.stringContaining("Too old"),
    });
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
      }),
    ).resolves.toMatchObject({
      status: "ok",
      messageCount: 1,
      firstCheck: false,
    });

    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.stringContaining("since 2026-06-17T10:00:00.000Z"),
    });
    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.not.stringContaining("Before checkpoint"),
    });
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
      }),
    ).resolves.toEqual({ status: "not_enabled" });

    expect(repo.getCheckpoint).not.toHaveBeenCalled();
    expect(repo.setCheckpoint).not.toHaveBeenCalled();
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
      }),
    ).resolves.toEqual({ status: "missing_content", messageCount: 2 });

    expect(repo.setCheckpoint).toHaveBeenCalledTimes(1);
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });
});

describe("catch-up command", () => {
  let service: CatchupService;

  beforeEach(() => {
    service = {
      catchUp: vi.fn(async () => ({
        status: "ok" as const,
        text: "Here is what mattered.",
        messageCount: 2,
        capped: false,
        firstCheck: true,
      })),
    };
  });

  it("defers ephemerally and replies with the first-check note", async () => {
    const { interaction, deferReply, editReply } = createInteraction();

    await handleCatchupCommand(interaction, service);

    expect(deferReply).toHaveBeenCalledWith({ ephemeral: true });
    expect(service.catchUp).toHaveBeenCalledWith({
      guildId: "guild-1",
      channelId: "channel-1",
      userId: "user-9",
      channel: interaction.channel,
    });
    expect(editReply).toHaveBeenCalledWith({
      content:
        "First check here: I summarized the last 24h. Future catch-ups will start from this request.\n\nHere is what mattered.",
    });
  });

  it("rejects unsupported channels before calling the service", async () => {
    const { interaction, reply } = createInteraction({
      channel: { id: "voice-1", type: ChannelType.GuildVoice },
    });

    await handleCatchupCommand(interaction, service);

    expect(service.catchUp).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith({
      content: "Use this command in a text channel or thread I can summarize.",
      ephemeral: true,
    });
  });
});

type TestChannel = {
  id: string;
  type: ChannelType;
};

function createInteraction(args: { channel?: TestChannel } = {}) {
  const reply = vi.fn(async () => undefined);
  const editReply = vi.fn(async () => undefined);
  const deferReply = vi.fn(async function defer(this: { deferred: boolean }) {
    this.deferred = true;
  });
  const interaction = {
    inGuild: () => true,
    guildId: "guild-1",
    user: { id: "user-9" },
    channel: args.channel ?? { id: "channel-1", type: ChannelType.GuildText },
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
