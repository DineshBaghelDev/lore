import { EmbedBuilder } from "discord.js";
import type { StructuredSummary } from "./summarize.js";

// Discord allows up to 10 embeds per message; each embed caps a field value at
// 1024, a description at 4096, and the whole embed at 6000 chars. We keep clear
// safety margins so a single embed never reaches those ceilings even when full.
const maxEmbeds = 10;
const maxFieldLength = 1000;
const maxOverviewLength = 4000;
const perEmbedBudget = 5500;
const continuedSuffix = " (cont.)";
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
): EmbedBuilder[] {
  const overview = truncate(summary.overview.trim() || emptyOverview, maxOverviewLength);

  const firstEmbed = new EmbedBuilder().setTitle("Channel summary").setDescription(overview);
  const embeds: EmbedBuilder[] = [firstEmbed];

  // Track the running character total of the current embed so we never cross
  // Discord's 6000-char ceiling; the first embed starts with title + overview.
  let current = firstEmbed;
  let currentUsed = "Channel summary".length + overview.length;

  const openNewEmbed = (): boolean => {
    if (embeds.length >= maxEmbeds) {
      return false;
    }
    current = new EmbedBuilder();
    embeds.push(current);
    currentUsed = 0;
    return true;
  };

  let trimmed = false;

  // Pull each category's bullets into the current embed; when a field fills up,
  // continue the rest of that same category in a relabeled "(cont.)" field — in
  // the same embed while it has budget, otherwise a fresh one — rather than
  // dropping any content.
  for (const field of categoryFields) {
    const items = summary[field.key];

    if (items.length === 0) {
      continue;
    }

    let index = 0;
    let continued = false;

    while (index < items.length) {
      if (trimmed) {
        break;
      }

      const label = continued ? `${field.label}${continuedSuffix}` : field.label;
      const lines: string[] = [];
      let valueLength = 0;

      // Greedily pack bullets into the current embed's field, respecting both
      // the per-field cap and the per-embed budget (field name + value).
      while (index < items.length) {
        const bullet = truncate(`• ${items[index]}`, maxFieldLength);
        const addition = lines.length === 0 ? bullet.length : bullet.length + 1; // newline join
        const fieldFits = valueLength + addition <= maxFieldLength;
        const embedFits =
          currentUsed + label.length + valueLength + addition <= perEmbedBudget;

        if (lines.length > 0 && (!fieldFits || !embedFits)) {
          break;
        }

        // A single bullet that can't fit even in a fresh embed's empty field is
        // genuinely unrenderable; truncate already bounded it to maxFieldLength,
        // so this only triggers if the embed budget alone is exhausted.
        if (lines.length === 0 && !embedFits) {
          break;
        }

        lines.push(bullet);
        valueLength += addition;
        index += 1;
      }

      if (lines.length === 0) {
        // The current embed had no room for even one bullet — open a new one.
        if (!openNewEmbed()) {
          trimmed = true;
          break;
        }
        continue;
      }

      const value = lines.join("\n");
      current.addFields({ name: label, value });
      currentUsed += label.length + value.length;
      continued = true;

      // Any remaining bullets continue on the next iteration as a relabeled
      // "(cont.)" field, packing into this same embed while its budget allows and
      // only spilling to a fresh embed (via the no-room path above) once full.
    }

    if (trimmed) {
      break;
    }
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
    firstEmbed.setFooter({ text: footerParts.join(" ") });
  }

  return embeds;
}

function truncate(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max - ellipsis.length).trimEnd()}${ellipsis}`;
}
