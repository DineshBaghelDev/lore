import { Type } from "@google/genai";
import { gemini } from "../../lib/gemini.js";
import type { FetchedSummaryMessage } from "./fetch.js";

const fallbackModels = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];

/**
 * Thrown when every model in the fallback chain fails (threw or returned no
 * usable text). Callers can branch on this to show a friendly "AI unavailable"
 * message rather than the generic failure text.
 */
export class SummaryAiUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SummaryAiUnavailableError";
  }
}

/**
 * Typed structured summary. Each category is a list of short bullet strings;
 * an empty array means nothing in the conversation fit that category. Authors
 * are referred to anonymously ("User N") unless the guild has turned the
 * anonymize toggle off, in which case server display names are used.
 */
export type StructuredSummary = {
  overview: string;
  updates: string[];
  topics: string[];
  decisions: string[];
  openQuestions: string[];
  actionItems: string[];
  heatedConversations: string[];
};

export interface SummaryAiClient {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config?: { responseMimeType?: string; responseSchema?: unknown };
    }): Promise<{ text?: string }>;
  };
}

export type SummarizeOptions = {
  windowLabel: string;
  capped: boolean;
  /** Anonymize authors as "User N". Defaults to true when omitted. */
  anonymize?: boolean;
};

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    overview: { type: Type.STRING },
    updates: { type: Type.ARRAY, items: { type: Type.STRING } },
    topics: { type: Type.ARRAY, items: { type: Type.STRING } },
    decisions: { type: Type.ARRAY, items: { type: Type.STRING } },
    openQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
    actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
    heatedConversations: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "overview",
    "updates",
    "topics",
    "decisions",
    "openQuestions",
    "actionItems",
    "heatedConversations",
  ],
  propertyOrdering: [
    "overview",
    "updates",
    "topics",
    "decisions",
    "openQuestions",
    "actionItems",
    "heatedConversations",
  ],
};

export async function summarize(
  messages: FetchedSummaryMessage[],
  options: SummarizeOptions,
  ai: SummaryAiClient = gemini,
): Promise<StructuredSummary> {
  const prompt = buildPrompt(messages, options);
  let lastError: unknown = new Error("Gemini returned an empty summary");

  for (const model of fallbackModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: "application/json", responseSchema },
      });
      const text = response.text?.trim();

      if (!text) {
        lastError = new Error("Gemini returned an empty summary");
        console.warn(`Gemini model ${model} returned an empty summary; trying next model`);
        continue;
      }

      return parseStructuredSummary(text);
    } catch (err) {
      lastError = err;
      console.warn(`Gemini model ${model} failed; trying next model`, err);
    }
  }

  throw new SummaryAiUnavailableError(
    "All Gemini models failed to produce a summary",
    { cause: lastError },
  );
}

function parseStructuredSummary(raw: string): StructuredSummary {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Gemini returned a summary that was not valid JSON");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Gemini returned a summary in an unexpected shape");
  }

  const record = parsed as Record<string, unknown>;

  return {
    overview: typeof record.overview === "string" ? record.overview.trim() : "",
    updates: toStringArray(record.updates),
    topics: toStringArray(record.topics),
    decisions: toStringArray(record.decisions),
    openQuestions: toStringArray(record.openQuestions),
    actionItems: toStringArray(record.actionItems),
    heatedConversations: toStringArray(record.heatedConversations),
  };
}

function anonymousLabel(labels: Map<string, string>, authorId: string): string {
  let label = labels.get(authorId);

  if (!label) {
    label = `User ${labels.size + 1}`;
    labels.set(authorId, label);
  }

  return label;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function buildPrompt(messages: FetchedSummaryMessage[], options: SummarizeOptions): string {
  const anonymize = options.anonymize !== false;
  const authorLabels = new Map<string, string>();
  const lines = messages
    .slice()
    .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
    .map((message) => {
      const label = anonymize ? anonymousLabel(authorLabels, message.authorId) : message.authorName;

      return `[${new Date(message.createdTimestamp).toISOString()}] ${label}: ${message.content}`;
    });

  return [
    `Summarize this Discord channel conversation ${options.windowLabel} for the requester.`,
    "Populate each field of the structured summary:",
    "- overview: one short sentence on the overall gist; if there is little substance, say so here.",
    "- updates: important updates or announcements.",
    "- topics: the main topics discussed.",
    "- decisions: decisions that were made.",
    "- openQuestions: questions raised but left unresolved.",
    "- actionItems: concrete tasks or follow-ups, naming the owner when clear.",
    "- heatedConversations: heated, contentious, or otherwise notable exchanges.",
    "Use short, specific bullet strings. Leave an array empty when nothing fits. Do not invent details.",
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
