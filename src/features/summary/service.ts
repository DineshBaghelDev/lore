import { gemini } from "../../lib/gemini.js";
import { memberCanSummon, type Requester } from "../guild-config/access.js";
import { fetchMessagesSince, isMissingAccessError, type MessageFetchChannel } from "./fetch.js";
import { summaryRepo, type SummaryRepo } from "./repo.js";
import {
  summarize as summarizeMessages,
  SummaryAiUnavailableError,
  type StructuredSummary,
  type SummaryAiClient,
} from "./summarize.js";

export type SummaryResult =
  | { status: "ok"; summary: StructuredSummary; messageCount: number; capped: boolean }
  | { status: "not_allowed" }
  | { status: "not_enabled" }
  | { status: "empty" }
  | { status: "missing_content"; messageCount: number }
  | { status: "missing_permissions" }
  | { status: "ai_unavailable" };

export type SummarizeInput = {
  guildId: string;
  channelId: string;
  channel: MessageFetchChannel;
  hours: number;
  requester: Requester;
};

export interface SummaryService {
  summarize(input: SummarizeInput): Promise<SummaryResult>;
}

export function createSummaryService(
  repo: SummaryRepo = summaryRepo,
  ai: SummaryAiClient = gemini,
): SummaryService {
  return {
    async summarize(input) {
      const settings = await repo.getGuildSettings(input.guildId);

      if (!memberCanSummon(settings.summonRoleId, input.requester)) {
        return { status: "not_allowed" };
      }

      const enabled = await repo.isChannelEnabled(input.guildId, input.channelId);

      if (!enabled) {
        return { status: "not_enabled" };
      }

      const since = new Date(Date.now() - input.hours * 60 * 60 * 1000);

      let fetched;
      try {
        fetched = await fetchMessagesSince(input.channel, since);
      } catch (err) {
        if (isMissingAccessError(err)) {
          return { status: "missing_permissions" };
        }
        throw err;
      }

      if (fetched.messages.length === 0) {
        return { status: "empty" };
      }

      const messagesWithContent = fetched.messages.filter((message) => message.content.trim() !== "");

      if (messagesWithContent.length === 0) {
        return { status: "missing_content", messageCount: fetched.messages.length };
      }

      let summary;
      try {
        summary = await summarizeMessages(
          messagesWithContent,
          {
            windowLabel: `from the last ${input.hours} hour(s)`,
            capped: fetched.capped,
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
        capped: fetched.capped,
      };
    },
  };
}

export const summaryService = createSummaryService();
