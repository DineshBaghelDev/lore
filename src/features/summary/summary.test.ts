import { Collection, type Snowflake } from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMessagesSince, type FetchableMessage, type MessageFetchChannel } from "./fetch.js";
import type { SummaryRepo } from "./repo.js";
import { createSummaryService } from "./service.js";
import type { SummaryAiClient } from "./summarize.js";

vi.mock("../../lib/gemini.js", () => ({
  gemini: {
    models: {
      generateContent: vi.fn(async () => ({ text: "mock summary" })),
    },
  },
}));

vi.mock("./repo.js", () => ({
  summaryRepo: {
    isChannelEnabled: vi.fn(async () => true),
  },
}));

describe("summary service", () => {
  let repo: SummaryRepo;
  let ai: SummaryAiClient;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-17T12:00:00.000Z"));

    repo = {
      isChannelEnabled: vi.fn(async () => true),
    };
    ai = {
      models: {
        generateContent: vi.fn(async () => ({ text: "Here is what mattered." })),
      },
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("summarizes the requested hour range through Gemini", async () => {
    const channel = createChannel([
      message("3", "Recent decision", "2026-06-17T11:30:00.000Z", "user-1"),
      message("2", "Older topic", "2026-06-17T10:15:00.000Z", "user-2"),
      message("1", "Too old", "2026-06-17T09:55:00.000Z", "user-1"),
    ]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({ guildId: "guild-1", channelId: "channel-1", channel, hours: 2 }),
    ).resolves.toEqual({
      status: "ok",
      text: "Here is what mattered.",
      messageCount: 2,
      capped: false,
    });

    expect(repo.isChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.stringContaining("Recent decision"),
    });
    expect(ai.models.generateContent).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: expect.not.stringContaining("Too old"),
    });
  });

  it("returns not_enabled without fetching or calling Gemini", async () => {
    repo.isChannelEnabled = vi.fn(async () => false);
    const channel = createChannel([message("1", "Nope", "2026-06-17T11:00:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({ guildId: "guild-1", channelId: "channel-1", channel, hours: 24 }),
    ).resolves.toEqual({ status: "not_enabled" });

    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("returns empty when no messages fall inside the range", async () => {
    const channel = createChannel([
      message("1", "Too old", "2026-06-16T11:00:00.000Z", "user-1"),
    ]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({ guildId: "guild-1", channelId: "channel-1", channel, hours: 1 }),
    ).resolves.toEqual({ status: "empty" });

    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("detects all-empty content before calling Gemini", async () => {
    const channel = createChannel([
      message("2", "", "2026-06-17T11:30:00.000Z", "user-1"),
      message("1", "   ", "2026-06-17T11:00:00.000Z", "user-2"),
    ]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({ guildId: "guild-1", channelId: "channel-1", channel, hours: 24 }),
    ).resolves.toEqual({ status: "missing_content", messageCount: 2 });

    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });
});

describe("fetchMessagesSince", () => {
  it("caps transient fetches at 500 messages", async () => {
    const messages = Array.from({ length: 600 }, (_, index) =>
      message(
        String(1_000 - index),
        `message ${index}`,
        new Date(Date.UTC(2026, 5, 17, 12, 0, 0) - index * 1_000).toISOString(),
        "user-1",
      ),
    );
    const channel = createChannel(messages);

    const result = await fetchMessagesSince(channel, new Date("2026-06-17T00:00:00.000Z"));

    expect(result.messages).toHaveLength(500);
    expect(result.capped).toBe(true);
    expect(channel.messages.fetch).toHaveBeenCalledTimes(5);
  });
});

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
