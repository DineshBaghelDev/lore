import { gemini } from "../../lib/gemini.js";
import {
  fetchMessagesSince,
  type FetchedSummaryMessage,
  type MessageFetchChannel,
} from "./fetch.js";
import { summaryRepo, type SummaryRepo } from "./repo.js";

const defaultModel = "gemini-2.5-flash";

export type SummaryResult =
  | { status: "ok"; text: string; messageCount: number; capped: boolean }
  | { status: "not_enabled" }
  | { status: "empty" }
  | { status: "missing_content"; messageCount: number };

export type SummarizeInput = {
  guildId: string;
  channelId: string;
  channel: MessageFetchChannel;
  hours: number;
};

export interface SummaryAiClient {
  models: {
    generateContent(params: { model: string; contents: string }): Promise<{ text?: string }>;
  };
}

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

      const prompt = buildPrompt(messagesWithContent, input.hours, fetched.capped);
      const response = await ai.models.generateContent({
        model: defaultModel,
        contents: prompt,
      });
      const text = response.text?.trim();

      if (!text) {
        throw new Error("Gemini returned an empty summary");
      }

      return {
        status: "ok",
        text,
        messageCount: messagesWithContent.length,
        capped: fetched.capped,
      };
    },
  };
}

function buildPrompt(
  messages: FetchedSummaryMessage[],
  hours: number,
  capped: boolean,
): string {
  const authorLabels = new Map<string, string>();
  const lines = messages
    .slice()
    .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
    .map((message) => {
      let label = authorLabels.get(message.authorId);

      if (!label) {
        label = `User ${authorLabels.size + 1}`;
        authorLabels.set(message.authorId, label);
      }

      return `[${new Date(message.createdTimestamp).toISOString()}] ${label}: ${message.content}`;
    });

  return [
    `Summarize this Discord channel conversation from the last ${hours} hour(s).`,
    "Return a concise plain-text summary for the requester.",
    "Focus on important updates, main topics, decisions, open questions, action items, and heated or notable conversations.",
    "Do not invent details. If there is little substance, say so briefly.",
    capped ? "Note: this sample hit the 500-message cap, so older messages in the range may be omitted." : "",
    "",
    "Messages:",
    lines.join("\n"),
  ]
    .filter((part) => part !== "")
    .join("\n");
}

export const summaryService = createSummaryService();
