import { gemini } from "../../lib/gemini.js";
import type { FetchedSummaryMessage } from "./fetch.js";

const defaultModel = "gemini-2.5-flash";

export interface SummaryAiClient {
  models: {
    generateContent(params: { model: string; contents: string }): Promise<{ text?: string }>;
  };
}

export type SummarizeOptions = {
  windowLabel: string;
  capped: boolean;
};

export async function summarize(
  messages: FetchedSummaryMessage[],
  options: SummarizeOptions,
  ai: SummaryAiClient = gemini,
): Promise<string> {
  const prompt = buildPrompt(messages, options);
  const response = await ai.models.generateContent({
    model: defaultModel,
    contents: prompt,
  });
  const text = response.text?.trim();

  if (!text) {
    throw new Error("Gemini returned an empty summary");
  }

  return text;
}

function buildPrompt(messages: FetchedSummaryMessage[], options: SummarizeOptions): string {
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
    `Summarize this Discord channel conversation ${options.windowLabel}.`,
    "Return a concise plain-text summary for the requester.",
    "Focus on important updates, main topics, decisions, open questions, action items, and heated or notable conversations.",
    "Do not invent details. If there is little substance, say so briefly.",
    options.capped
      ? "Note: this sample hit the 500-message cap, so older messages in the range may be omitted."
      : "",
    "",
    "Messages:",
    lines.join("\n"),
  ]
    .filter((part) => part !== "")
    .join("\n");
}
