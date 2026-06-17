import {
  ChannelType,
  Collection,
  DiscordAPIError,
  RESTJSONErrorCodes,
  type ChatInputCommandInteraction,
  type Snowflake,
} from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleSummaryCommand } from "./command.js";
import { fetchMessagesSince, type FetchableMessage, type MessageFetchChannel } from "./fetch.js";
import { renderSummary } from "./render.js";
import type { SummaryRepo } from "./repo.js";
import { createSummaryService, type SummaryService } from "./service.js";
import { summarize, type StructuredSummary, type SummaryAiClient } from "./summarize.js";

const sampleSummary: StructuredSummary = {
  overview: "Here is what mattered.",
  updates: ["Launch is on track"],
  topics: ["Release planning"],
  decisions: [],
  openQuestions: [],
  actionItems: [],
  heatedConversations: [],
};

const sampleSummaryJson = JSON.stringify(sampleSummary);

vi.mock("../../lib/gemini.js", () => ({
  gemini: {
    models: {
      generateContent: vi.fn(async () => ({ text: "{}" })),
    },
  },
}));

vi.mock("./repo.js", () => ({
  summaryRepo: {
    isChannelEnabled: vi.fn(async () => true),
    getGuildSettings: vi.fn(async () => ({ summonRoleId: null, anonymize: true })),
  },
}));

const anyoneRequester = { roleIds: [], hasManageGuild: false };

describe("summary service", () => {
  let repo: SummaryRepo;
  let ai: SummaryAiClient;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-17T12:00:00.000Z"));

    repo = {
      isChannelEnabled: vi.fn(async () => true),
      getGuildSettings: vi.fn(async () => ({ summonRoleId: null, anonymize: true })),
    };
    ai = {
      models: {
        generateContent: vi.fn(async () => ({ text: sampleSummaryJson })),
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
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 2,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({
      status: "ok",
      summary: sampleSummary,
      messageCount: 2,
      capped: false,
    });

    expect(repo.isChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-2.5-flash",
        contents: expect.stringContaining("Recent decision"),
        config: expect.objectContaining({ responseMimeType: "application/json" }),
      }),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.not.stringContaining("Too old"),
      }),
    );
  });

  it("returns not_enabled without fetching or calling Gemini", async () => {
    repo.isChannelEnabled = vi.fn(async () => false);
    const channel = createChannel([message("1", "Nope", "2026-06-17T11:00:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: anyoneRequester,
      }),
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
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 1,
        requester: anyoneRequester,
      }),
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
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "missing_content", messageCount: 2 });

    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("returns not_allowed when the requester lacks the summon role", async () => {
    repo.getGuildSettings = vi.fn(async () => ({ summonRoleId: "role-1", anonymize: true }));
    const channel = createChannel([message("1", "Hi", "2026-06-17T11:30:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: { roleIds: ["role-other"], hasManageGuild: false },
      }),
    ).resolves.toEqual({ status: "not_allowed" });

    expect(repo.isChannelEnabled).not.toHaveBeenCalled();
    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("allows a member holding the configured summon role", async () => {
    repo.getGuildSettings = vi.fn(async () => ({ summonRoleId: "role-1", anonymize: true }));
    const channel = createChannel([message("1", "Hi", "2026-06-17T11:30:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: { roleIds: ["role-1"], hasManageGuild: false },
      }),
    ).resolves.toMatchObject({ status: "ok" });
  });

  it("returns missing_permissions when Discord denies the history fetch", async () => {
    const denied = new DiscordAPIError(
      { code: RESTJSONErrorCodes.MissingAccess, message: "Missing Access" },
      RESTJSONErrorCodes.MissingAccess,
      403,
      "GET",
      "/channels/channel-1/messages",
      {},
    );
    const channel: MessageFetchChannel = {
      messages: {
        fetch: vi.fn(async () => {
          throw denied;
        }),
      },
    };
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "missing_permissions" });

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

describe("summarize", () => {
  const inputMessage = {
    id: "1",
    authorId: "user-1",
    authorName: "Ada",
    content: "Shipping Friday",
    createdTimestamp: new Date("2026-06-17T11:00:00.000Z").getTime(),
  };

  function aiReturning(text: string): SummaryAiClient {
    return { models: { generateContent: vi.fn(async () => ({ text })) } };
  }

  it("parses structured JSON and trims string items", async () => {
    const ai = aiReturning(
      JSON.stringify({
        overview: "  Quick recap  ",
        updates: ["  Shipped v2  ", "", 42],
        topics: ["Roadmap"],
        decisions: [],
        openQuestions: ["When do we cut over?"],
        actionItems: [],
        heatedConversations: [],
      }),
    );

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)", capped: false }, ai),
    ).resolves.toEqual({
      overview: "Quick recap",
      updates: ["Shipped v2"],
      topics: ["Roadmap"],
      decisions: [],
      openQuestions: ["When do we cut over?"],
      actionItems: [],
      heatedConversations: [],
    });
  });

  it("coerces missing or non-array fields to safe defaults", async () => {
    const ai = aiReturning(JSON.stringify({ overview: "Only an overview" }));

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)", capped: false }, ai),
    ).resolves.toEqual({
      overview: "Only an overview",
      updates: [],
      topics: [],
      decisions: [],
      openQuestions: [],
      actionItems: [],
      heatedConversations: [],
    });
  });

  it("throws on an empty response", async () => {
    const ai = aiReturning("   ");

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)", capped: false }, ai),
    ).rejects.toThrow(/empty summary/);
  });

  it("throws on malformed JSON", async () => {
    const ai = aiReturning("not json");

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)", capped: false }, ai),
    ).rejects.toThrow(/not valid JSON/);
  });

  it("anonymizes authors as User N by default", async () => {
    const ai = aiReturning(sampleSummaryJson);

    await summarize([inputMessage], { windowLabel: "from the last 1 hour(s)", capped: false }, ai);

    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({ contents: expect.stringContaining("User 1: Shipping Friday") }),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({ contents: expect.not.stringContaining("Ada") }),
    );
  });

  it("uses real display names when anonymization is off", async () => {
    const ai = aiReturning(sampleSummaryJson);

    await summarize(
      [inputMessage],
      { windowLabel: "from the last 1 hour(s)", capped: false, anonymize: false },
      ai,
    );

    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({ contents: expect.stringContaining("Ada: Shipping Friday") }),
    );
  });
});

describe("renderSummary", () => {
  it("omits empty categories and renders populated ones as bullets", () => {
    const embed = renderSummary(sampleSummary, { capped: false });
    const data = embed.toJSON();

    expect(data.description).toBe("Here is what mattered.");
    expect(data.fields?.map((field) => field.name)).toEqual(["Updates", "Topics"]);
    expect(data.fields?.[0]?.value).toBe("• Launch is on track");
    expect(data.footer).toBeUndefined();
  });

  it("falls back to a placeholder overview when nothing is substantive", () => {
    const embed = renderSummary(
      {
        overview: "",
        updates: [],
        topics: [],
        decisions: [],
        openQuestions: [],
        actionItems: [],
        heatedConversations: [],
      },
      { capped: false },
    );

    expect(embed.toJSON().description).toBe("Not much substantive activity to report.");
    expect(embed.toJSON().fields ?? []).toHaveLength(0);
  });

  it("notes cap, first-check, and trimming in the footer", () => {
    const manyUpdates = Array.from({ length: 12 }, (_, index) => `update ${index}`);
    const embed = renderSummary(
      { ...sampleSummary, updates: manyUpdates },
      { capped: true, firstCheck: true },
    );
    const data = embed.toJSON();

    expect(data.footer?.text).toContain("First check here");
    expect(data.footer?.text).toContain("500-message cap");
    expect(data.footer?.text).toContain("trimmed");
    expect(data.fields?.[0]?.value.split("\n")).toHaveLength(8);
  });

  it("truncates an overlong field below the Discord limit", () => {
    const longItems = Array.from({ length: 8 }, () => "x".repeat(200));
    const embed = renderSummary({ ...sampleSummary, topics: longItems }, { capped: false });
    const topics = embed.toJSON().fields?.find((field) => field.name === "Topics");

    expect(topics?.value.length).toBeLessThanOrEqual(700);
    expect(topics?.value.endsWith("…")).toBe(true);
    expect(embed.toJSON().footer?.text).toContain("trimmed");
  });
});

describe("summary command", () => {
  let service: SummaryService;

  beforeEach(() => {
    service = {
      summarize: vi.fn(async () => ({
        status: "ok" as const,
        summary: sampleSummary,
        messageCount: 3,
        capped: false,
      })),
    };
  });

  it("posts the summary publicly and clears the ephemeral placeholder when visible is set", async () => {
    const { interaction, followUp, deleteReply } = createCommandInteraction({ visible: true });

    await handleSummaryCommand(interaction, service);

    expect(followUp).toHaveBeenCalledWith(expect.objectContaining({ ephemeral: false }));
    expect(deleteReply).toHaveBeenCalled();
  });

  it("keeps the summary private by default", async () => {
    const { interaction, followUp, editReply } = createCommandInteraction({ visible: false });

    await handleSummaryCommand(interaction, service);

    expect(followUp).not.toHaveBeenCalled();
    const reply = editReply.mock.calls[0]?.[0] as unknown as { embeds?: unknown[] };
    expect(reply.embeds).toHaveLength(1);
  });

  it("explains when the requester is not allowed to summon", async () => {
    service.summarize = vi.fn(async () => ({ status: "not_allowed" as const }));
    const { interaction, editReply } = createCommandInteraction({ visible: false });

    await handleSummaryCommand(interaction, service);

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("don't have permission") }),
    );
  });
});

function createCommandInteraction(args: { visible: boolean }) {
  const reply = vi.fn(async (_options?: unknown) => undefined);
  const editReply = vi.fn(async (_options?: unknown) => undefined);
  const followUp = vi.fn(async (_options?: unknown) => undefined);
  const deleteReply = vi.fn(async (_options?: unknown) => undefined);
  const deferReply = vi.fn(async function defer(this: { deferred: boolean }) {
    this.deferred = true;
  });
  const interaction = {
    inGuild: () => true,
    guildId: "guild-1",
    user: { id: "user-9" },
    channel: { id: "channel-1", type: ChannelType.GuildText },
    options: {
      getInteger: () => null,
      getBoolean: () => args.visible,
    },
    replied: false,
    deferred: false,
    reply,
    editReply,
    followUp,
    deleteReply,
    deferReply,
  };

  return {
    interaction: interaction as unknown as ChatInputCommandInteraction,
    reply,
    editReply,
    followUp,
    deleteReply,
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
