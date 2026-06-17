import { gemini } from "../../lib/gemini.js";
import { fetchMessagesSince, type MessageFetchChannel } from "./fetch.js";
import { summaryRepo, type SummaryRepo } from "./repo.js";
import {
  summarize as summarizeMessages,
  type StructuredSummary,
  type SummaryAiClient,
} from "./summarize.js";

export type SummaryResult =
  | { status: "ok"; summary: StructuredSummary; messageCount: number; capped: boolean }
  | { status: "not_enabled" }
  | { status: "empty" }
  | { status: "missing_content"; messageCount: number };

export type SummarizeInput = {
  guildId: string;
  channelId: string;
  channel: MessageFetchChannel;
  hours: number;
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
      const enabled = await repo.isChannelEnabled(input.guildId, input.channelId);

      if (!enabled) {
        return { status: "not_enabled" };
      }

      const since = new Date(Date.now() - input.hours * 60 * 60 * 1000);
      const fetched = await fetchMessagesSince(input.channel, since);

      if (fetched.messages.length === 0) {
        return { status: "empty" };
      }

      const messagesWithContent = fetched.messages.filter((message) => message.content.trim() !== "");

      if (messagesWithContent.length === 0) {
        return { status: "missing_content", messageCount: fetched.messages.length };
      }

      const summary = await summarizeMessages(
        messagesWithContent,
        {
          windowLabel: `from the last ${input.hours} hour(s)`,
          capped: fetched.capped,
        },
        ai,
      );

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
