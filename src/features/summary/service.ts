import { gemini } from "../../lib/gemini.js";
import { memberCanSummon, type Requester } from "../guild-config/access.js";
import { usageLimitService, type UsageLimitService } from "../usage-limit/service.js";
import { fetchMessagesSince, isMissingAccessError, type MessageFetchChannel } from "./fetch.js";
import { summaryRepo, type SummaryRepo } from "./repo.js";
import {
  summarize as summarizeMessages,
  SummaryAiUnavailableError,
  type StructuredSummary,
  type SummaryAiClient,
} from "./summarize.js";

const defaultSummaryHours = 24;

export type SummaryResult =
  | { status: "ok"; summary: StructuredSummary; messageCount: number; hours: number }
  | { status: "not_allowed" }
  | { status: "not_enabled" }
  | { status: "range_too_large"; maxHours: number }
  | { status: "usage_exhausted"; limit: number; used: number }
  | { status: "empty"; hours: number }
  | { status: "missing_content"; messageCount: number; hours: number }
  | { status: "missing_permissions" }
  | { status: "ai_unavailable" };

export type SummarizeInput = {
  guildId: string;
  channelId: string;
  channel: MessageFetchChannel;
  hours?: number;
  requester: Requester;
};

export interface SummaryService {
  summarize(input: SummarizeInput): Promise<SummaryResult>;
}

export function createSummaryService(
  repo: SummaryRepo = summaryRepo,
  ai: SummaryAiClient = gemini,
  usage: UsageLimitService = usageLimitService,
): SummaryService {
  return {
    async summarize(input) {
      const settings = await repo.getGuildSettings(input.guildId);

      if (!memberCanSummon(settings, input.requester)) {
        return { status: "not_allowed" };
      }

      const enabled = await repo.isChannelEnabled(input.guildId, input.channelId);

      if (!enabled) {
        return { status: "not_enabled" };
      }

      const hours = input.hours ?? Math.min(defaultSummaryHours, settings.summaryMaxHours);

      if (hours > settings.summaryMaxHours) {
        return { status: "range_too_large", maxHours: settings.summaryMaxHours };
      }

      const usageResult = await usage.consumeCommandUse(input.guildId, input.requester.userId);

      if (usageResult.status === "exhausted") {
        return {
          status: "usage_exhausted",
          limit: usageResult.limit,
          used: usageResult.used,
        };
      }

      const since = new Date(Date.now() - hours * 60 * 60 * 1000);

      let messages;
      try {
        messages = await fetchMessagesSince(input.channel, since);
      } catch (err) {
        if (isMissingAccessError(err)) {
          return { status: "missing_permissions" };
        }
        throw err;
      }

      if (messages.length === 0) {
        return { status: "empty", hours };
      }

      const messagesWithContent = messages.filter((message) => message.content.trim() !== "");

      if (messagesWithContent.length === 0) {
        return { status: "missing_content", messageCount: messages.length, hours };
      }

      let summary;
      try {
        summary = await summarizeMessages(
          messagesWithContent,
          {
            windowLabel: `from the last ${hours} hour(s)`,
            anonymize: settings.anonymize,
          },
          ai,
        );
      } catch (err) {
        if (err instanceof SummaryAiUnavailableError) {
          return { status: "ai_unavailable" };
        }
        throw err;
      }

      return {
        status: "ok",
        summary,
        messageCount: messagesWithContent.length,
        hours,
      };
    },
  };
}

export const summaryService = createSummaryService();
