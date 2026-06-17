import { EmbedBuilder } from "discord.js";
import type { StructuredSummary } from "./summarize.js";

// Conservative caps keep the embed well under Discord's per-field (1024) and
// per-embed (6000) limits even when every category is full, so rendering never
// throws: overview (<=800) + 6 fields (<=700 each) + title + footer < 6000.
const maxItemsPerCategory = 8;
const maxFieldLength = 700;
const maxOverviewLength = 800;
const ellipsis = "…";

const emptyOverview = "Not much substantive activity to report.";

type CategoryKey = Exclude<keyof StructuredSummary, "overview">;

const categoryFields: { key: CategoryKey; label: string }[] = [
  { key: "updates", label: "Updates" },
  { key: "topics", label: "Topics" },
  { key: "decisions", label: "Decisions" },
  { key: "openQuestions", label: "Open Questions" },
  { key: "actionItems", label: "Action Items" },
  { key: "heatedConversations", label: "Heated / Notable" },
];

export type RenderSummaryNotes = {
  capped: boolean;
  firstCheck?: boolean;
};

export function renderSummary(
  summary: StructuredSummary,
  notes: RenderSummaryNotes,
): EmbedBuilder {
  let trimmed = false;

  const embed = new EmbedBuilder()
    .setTitle("Channel summary")
    .setDescription(truncate(summary.overview.trim() || emptyOverview, maxOverviewLength));

  for (const field of categoryFields) {
    const items = summary[field.key];

    if (items.length === 0) {
      continue;
    }

    const shown = items.slice(0, maxItemsPerCategory);

    if (shown.length < items.length) {
      trimmed = true;
    }

    const bullets = shown.map((item) => `• ${item}`).join("\n");
    const value = truncate(bullets, maxFieldLength);

    if (value.length < bullets.length) {
      trimmed = true;
    }

    embed.addFields({ name: field.label, value });
  }

  const footerParts: string[] = [];

  if (notes.firstCheck) {
    footerParts.push(
      "First check here — summarized the last 24h; future catch-ups start from now.",
    );
  }

  if (notes.capped) {
    footerParts.push("Hit the 500-message cap; older messages may be omitted.");
  }

  if (trimmed) {
    footerParts.push("Some items were trimmed to fit.");
  }

  if (footerParts.length > 0) {
    embed.setFooter({ text: footerParts.join(" ") });
  }

  return embed;
}

function truncate(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max - ellipsis.length).trimEnd()}${ellipsis}`;
}
