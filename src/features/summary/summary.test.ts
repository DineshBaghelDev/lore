import {
  ChannelType,
  Collection,
  DiscordAPIError,
  MessageFlags,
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
import type { UsageLimitService } from "../usage-limit/service.js";
import {
  summarize,
  SummaryAiUnavailableError,
  type StructuredSummary,
  type SummaryAiClient,
} from "./summarize.js";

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

describe("summary service", () => {
  let repo: SummaryRepo;
  let ai: SummaryAiClient;
  let usage: UsageLimitService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-17T12:00:00.000Z"));

    repo = {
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
        generateContent: vi.fn(async () => ({ text: sampleSummaryJson })),
      },
    };
    usage = {
      consumeCommandUse: vi.fn(async () => ({ status: "allowed" as const, limit: 3, used: 1 })),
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
    const service = createSummaryService(repo, ai, usage);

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
      hours: 2,
    });

    expect(repo.isChannelEnabled).toHaveBeenCalledWith("guild-1", "channel-1");
    expect(usage.consumeCommandUse).toHaveBeenCalledWith("guild-1", "user-self");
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
    expect(usage.consumeCommandUse).not.toHaveBeenCalled();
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
    ).resolves.toEqual({ status: "empty", hours: 1 });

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
    ).resolves.toEqual({ status: "missing_content", messageCount: 2, hours: 24 });

    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("returns not_allowed when the requester lacks the summon role", async () => {
    repo.getGuildSettings = vi.fn(async () => ({
      adminsOnly: false,
      summonRoleIds: ["role-1"],
      summonUserIds: [],
      anonymize: true,
      summaryMaxHours: 24,
    }));
    const channel = createChannel([message("1", "Hi", "2026-06-17T11:30:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: { userId: "user-self", roleIds: ["role-other"], hasManageGuild: false },
      }),
    ).resolves.toEqual({ status: "not_allowed" });

    expect(repo.isChannelEnabled).not.toHaveBeenCalled();
    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("allows a member holding the configured summon role", async () => {
    repo.getGuildSettings = vi.fn(async () => ({
      adminsOnly: false,
      summonRoleIds: ["role-1"],
      summonUserIds: [],
      anonymize: true,
      summaryMaxHours: 24,
    }));
    const channel = createChannel([message("1", "Hi", "2026-06-17T11:30:00.000Z", "user-1")]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: { userId: "user-self", roleIds: ["role-1"], hasManageGuild: false },
      }),
    ).resolves.toMatchObject({ status: "ok" });
  });

  it("returns ai_unavailable when every model fails to summarize", async () => {
    ai = { models: { generateContent: vi.fn().mockRejectedValue(new Error("rate limited")) } };
    const channel = createChannel([
      message("1", "Recent decision", "2026-06-17T11:30:00.000Z", "user-1"),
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
    ).resolves.toEqual({ status: "ai_unavailable" });

    expect(ai.models.generateContent).toHaveBeenCalledTimes(2);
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

  it("uses the configured summary cap when no hours are requested", async () => {
    repo.getGuildSettings = vi.fn(async () => ({
      adminsOnly: false,
      summonRoleIds: [],
      summonUserIds: [],
      anonymize: true,
      summaryMaxHours: 12,
    }));
    const channel = createChannel([
      message("3", "Inside configured default", "2026-06-17T01:00:00.000Z", "user-1"),
      message("2", "Outside configured default", "2026-06-16T23:30:00.000Z", "user-2"),
    ]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({
      status: "ok",
      summary: sampleSummary,
      messageCount: 1,
      hours: 12,
    });

    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.stringContaining("from the last 12 hour(s)"),
      }),
    );
    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.not.stringContaining("Outside configured default"),
      }),
    );
  });

  it("returns range_too_large without fetching when the request exceeds the configured cap", async () => {
    repo.getGuildSettings = vi.fn(async () => ({
      adminsOnly: false,
      summonRoleIds: [],
      summonUserIds: [],
      anonymize: true,
      summaryMaxHours: 24,
    }));
    const channel = createChannel([
      message("1", "Would be too expensive", "2026-06-17T11:30:00.000Z", "user-1"),
    ]);
    const service = createSummaryService(repo, ai);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 72,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "range_too_large", maxHours: 24 });

    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });

  it("returns usage_exhausted without fetching when the caller has no uses left", async () => {
    usage.consumeCommandUse = vi.fn(async () => ({
      status: "exhausted" as const,
      limit: 3,
      used: 3,
    }));
    const channel = createChannel([
      message("1", "Would fetch if allowed", "2026-06-17T11:30:00.000Z", "user-1"),
    ]);
    const service = createSummaryService(repo, ai, usage);

    await expect(
      service.summarize({
        guildId: "guild-1",
        channelId: "channel-1",
        channel,
        hours: 24,
        requester: anyoneRequester,
      }),
    ).resolves.toEqual({ status: "usage_exhausted", limit: 3, used: 3 });

    expect(channel.messages.fetch).not.toHaveBeenCalled();
    expect(ai.models.generateContent).not.toHaveBeenCalled();
  });
});

describe("fetchMessagesSince", () => {
  it("fetches every message in the window with no count cap", async () => {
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

    // All 600 in-window messages are returned, not capped at the old 500 limit.
    expect(result).toHaveLength(600);
    // Paged 100 at a time (6 full pages) plus one final empty fetch that ends it.
    expect(channel.messages.fetch).toHaveBeenCalledTimes(7);
  });

  it("stops paging once a message older than the window is reached", async () => {
    const messages = [
      message("3", "in window", "2026-06-17T11:30:00.000Z", "user-1"),
      message("2", "in window", "2026-06-17T11:00:00.000Z", "user-2"),
      message("1", "too old", "2026-06-16T11:00:00.000Z", "user-1"),
    ];
    const channel = createChannel(messages);

    const result = await fetchMessagesSince(channel, new Date("2026-06-17T00:00:00.000Z"));

    expect(result.map((m) => m.id)).toEqual(["3", "2"]);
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
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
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
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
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

  it("falls back to the next model when the first one throws", async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(new Error("primary model exploded"))
      .mockResolvedValueOnce({ text: sampleSummaryJson });
    const ai: SummaryAiClient = { models: { generateContent } };

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
    ).resolves.toEqual(sampleSummary);

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ model: "gemini-2.5-flash" }),
    );
    expect(generateContent).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ model: "gemini-2.5-flash-lite" }),
    );
  });

  it("falls back to the next model when the first returns empty text", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: "   " })
      .mockResolvedValueOnce({ text: sampleSummaryJson });
    const ai: SummaryAiClient = { models: { generateContent } };

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
    ).resolves.toEqual(sampleSummary);

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("throws SummaryAiUnavailableError when every model fails", async () => {
    const generateContent = vi.fn().mockRejectedValue(new Error("rate limited"));
    const ai: SummaryAiClient = { models: { generateContent } };

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
    ).rejects.toBeInstanceOf(SummaryAiUnavailableError);

    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("throws SummaryAiUnavailableError when every model returns empty text", async () => {
    const ai = aiReturning("   ");

    await expect(
      summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai),
    ).rejects.toBeInstanceOf(SummaryAiUnavailableError);
  });

  it("anonymizes authors as User N by default", async () => {
    const ai = aiReturning(sampleSummaryJson);

    await summarize([inputMessage], { windowLabel: "from the last 1 hour(s)" }, ai);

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
      { windowLabel: "from the last 1 hour(s)", anonymize: false },
      ai,
    );

    expect(ai.models.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({ contents: expect.stringContaining("Ada: Shipping Friday") }),
    );
  });
});

describe("renderSummary", () => {
  it("omits empty categories and renders populated ones as bullets", () => {
    const pages = renderSummary(sampleSummary, {});

    expect(pages).toHaveLength(1);
    expect(pages[0]).toHaveLength(1);
    const data = pages[0]![0]!.toJSON();

    expect(data.description).toBe("Here is what mattered.");
    expect(data.fields?.map((field) => field.name)).toEqual(["Updates", "Topics"]);
    expect(data.fields?.[0]?.value).toBe("• Launch is on track");
    expect(data.footer).toBeUndefined();
  });

  it("falls back to a placeholder overview when nothing is substantive", () => {
    const pages = renderSummary(
      {
        overview: "",
        updates: [],
        topics: [],
        decisions: [],
        openQuestions: [],
        actionItems: [],
        heatedConversations: [],
      },
      {},
    );

    expect(pages).toHaveLength(1);
    const data = pages[0]![0]!.toJSON();
    expect(data.description).toBe("Not much substantive activity to report.");
    expect(data.fields ?? []).toHaveLength(0);
  });

  it("notes first-check in the footer without trimming when it fits", () => {
    const manyUpdates = Array.from({ length: 12 }, (_, index) => `update ${index}`);
    const pages = renderSummary(
      { ...sampleSummary, updates: manyUpdates },
      { firstCheck: true },
    );

    // All 12 short updates fit in one embed on one page — nothing is dropped.
    expect(pages).toHaveLength(1);
    const data = pages[0]![0]!.toJSON();

    expect(data.footer?.text).toContain("First check here");
    expect(data.footer?.text).not.toContain("trimmed");
    // Single page, so no "Page X of Y" marker.
    expect(data.footer?.text).not.toContain("Page");
    expect(data.fields?.[0]?.value.split("\n")).toHaveLength(12);
  });

  it("keeps every field value at or below Discord's 1024 limit", () => {
    const longItems = Array.from({ length: 8 }, () => "x".repeat(200));
    const pages = renderSummary({ ...sampleSummary, topics: longItems }, {});

    for (const embed of pages.flat()) {
      for (const field of embed.toJSON().fields ?? []) {
        expect(field.value.length).toBeLessThanOrEqual(1024);
      }
    }
  });

  it("paginates overflow across multiple messages without dropping any bullets", () => {
    // A field value caps at ~1000 chars (≈ two ~450-char bullets), and an embed
    // caps at ~5500. Sixteen such bullets total well over one embed's budget, so
    // they pack into continuation fields, spill into more embeds, and — because a
    // message caps at ~5800 combined chars — those embeds split across pages.
    const bulletCount = 16;
    const bullets = Array.from({ length: bulletCount }, (_, index) =>
      `${index}-${"y".repeat(450)}`,
    );
    const pages = renderSummary({ ...sampleSummary, topics: bullets }, {});

    // Overflow spans more than one page, and every page is footered "Page X of Y".
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((page, index) => {
      expect(page[0]!.toJSON().footer?.text).toContain(`Page ${index + 1} of ${pages.length}`);
    });

    // Every page stays within Discord's per-message limits (≤10 embeds, ≤6000
    // combined chars) and every field under the per-field ceiling.
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(10);
      let pageTotal = 0;
      for (const embed of page) {
        const data = embed.toJSON();
        pageTotal += (data.title?.length ?? 0) + (data.description?.length ?? 0);
        pageTotal += data.footer?.text.length ?? 0;
        for (const field of data.fields ?? []) {
          expect(field.value.length).toBeLessThanOrEqual(1024);
          pageTotal += field.name.length + field.value.length;
        }
      }
      expect(pageTotal).toBeLessThanOrEqual(6000);
    }

    // Reassemble the Topics bullets across all pages and confirm each input
    // bullet's identifying prefix survives — nothing was dropped.
    const allBulletLines = pages
      .flat()
      .flatMap((embed) => embed.toJSON().fields ?? [])
      .filter((field) => field.name === "Topics" || field.name === "Topics (cont.)")
      .map((field) => field.value)
      .join("\n")
      .split("\n");

    expect(allBulletLines).toHaveLength(bulletCount);
    for (let i = 0; i < bulletCount; i += 1) {
      expect(allBulletLines.some((line) => line.startsWith(`• ${i}-`))).toBe(true);
    }
  });

  it("never exceeds Discord's 6000-char message ceiling when many categories are full", () => {
    // A large overview plus several packed categories forces multiple full fields
    // and multiple embeds. Each embed must stay under 6000, and each page (the
    // real Discord message) must stay under 6000 combined — otherwise the whole
    // message is rejected.
    const items = Array.from({ length: 12 }, (_, i) => `${i}-${"z".repeat(120)}`);
    const summary = {
      overview: "o".repeat(3500),
      updates: items,
      topics: items,
      decisions: items,
      openQuestions: items,
      actionItems: items,
      heatedConversations: items,
    };

    const pages = renderSummary(summary, {});

    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(10);
      let pageTotal = 0;
      for (const embed of page) {
        const data = embed.toJSON();
        let embedTotal = (data.title?.length ?? 0) + (data.description?.length ?? 0);
        embedTotal += data.footer?.text.length ?? 0;
        for (const field of data.fields ?? []) {
          expect(field.value.length).toBeLessThanOrEqual(1024);
          embedTotal += field.name.length + field.value.length;
        }
        expect(embedTotal).toBeLessThanOrEqual(6000);
        pageTotal += embedTotal;
      }
      expect(pageTotal).toBeLessThanOrEqual(6000);
    }

    // Nothing dropped: every bullet across all six categories survives.
    const renderedLines = pages
      .flat()
      .flatMap((embed) => embed.toJSON().fields ?? [])
      .map((field) => field.value)
      .join("\n")
      .split("\n");
    expect(renderedLines).toHaveLength(6 * items.length);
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
        hours: 24,
      })),
    };
  });

  it("defers ephemerally, then posts the summary to the channel when visible is set", async () => {
    const { interaction, deferReply, editReply, followUp, channelSend } = createCommandInteraction({
      visible: true,
    });

    await handleSummaryCommand(interaction, service);

    // The loading/error state stays private; the successful summary is sent to
    // the channel as a normal (persistent, public) message — not an interaction
    // follow-up, which can flash and vanish.
    expect(deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    const posted = channelSend.mock.calls[0]?.[0] as unknown as { embeds?: unknown[] };
    expect(posted.embeds).toHaveLength(1);
    expect(followUp).not.toHaveBeenCalled();
    // The user gets a private confirmation rather than the public embed echoed back.
    const confirm = editReply.mock.calls[0]?.[0] as unknown as { content?: string };
    expect(confirm.content).toContain("posted");
  });

  it("defers ephemerally and keeps the summary private when visible is false", async () => {
    const { interaction, deferReply, editReply } = createCommandInteraction({ visible: false });

    await handleSummaryCommand(interaction, service);

    expect(deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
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

  it("explains when the requested range exceeds the server limit", async () => {
    service.summarize = vi.fn(async () => ({ status: "range_too_large" as const, maxHours: 24 }));
    const { interaction, editReply } = createCommandInteraction({ visible: false, hours: 72 });

    await handleSummaryCommand(interaction, service);

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("up to 24h") }),
    );
  });

  it("explains when the caller has used their request limit", async () => {
    service.summarize = vi.fn(async () => ({
      status: "usage_exhausted" as const,
      limit: 3,
      used: 3,
    }));
    const { interaction, editReply } = createCommandInteraction({ visible: false });

    await handleSummaryCommand(interaction, service);

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("3/3") }),
    );
  });
});

function createCommandInteraction(args: { visible: boolean; hours?: number | null }) {
  const reply = vi.fn(async (_options?: unknown) => undefined);
  const editReply = vi.fn(async (_options?: unknown) => undefined);
  const followUp = vi.fn(async (_options?: unknown) => undefined);
  const channelSend = vi.fn(async (_options?: unknown) => undefined);
  const deferReply = vi.fn(async function defer(this: { deferred: boolean }) {
    this.deferred = true;
  });
  const interaction = {
    inGuild: () => true,
    guildId: "guild-1",
    user: { id: "user-9" },
    channel: { id: "channel-1", type: ChannelType.GuildText, send: channelSend },
    options: {
      getInteger: () => args.hours ?? null,
      getBoolean: () => args.visible,
    },
    replied: false,
    deferred: false,
    reply,
    editReply,
    followUp,
    deferReply,
  };

  return {
    interaction: interaction as unknown as ChatInputCommandInteraction,
    reply,
    editReply,
    followUp,
    channelSend,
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
