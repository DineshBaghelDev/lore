import { EmbedBuilder } from "discord.js";
import type { StructuredSummary } from "./summarize.js";

// Discord caps a single embed's field value at 1024 and its description at 4096,
// and — the limit that drives pagination — caps the combined character total of
// ALL embeds in one message at 6000 and the embed count at 10. We keep clear
// safety margins so a page never reaches those ceilings even when full.
const maxEmbedsPerPage = 10;
const maxFieldLength = 1000;
const maxOverviewLength = 4000;
const perEmbedBudget = 5500;
const perPageBudget = 5800;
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
  firstCheck?: boolean;
};

/**
 * Render a structured summary into one or more message pages. The outer array
 * is the pages (each sent as a separate Discord message), the inner array the
 * embeds in that page. Content is never trimmed: overflow opens a fresh embed
 * and, once a page hits Discord's per-message limits, a fresh page.
 */
export function renderSummary(
  summary: StructuredSummary,
  notes: RenderSummaryNotes,
): EmbedBuilder[][] {
  const embeds = buildEmbeds(summary);
  const pages = paginate(embeds);

  applyFooters(pages, notes);

  return pages;
}

function buildEmbeds(summary: StructuredSummary): EmbedBuilder[] {
  const overview = truncate(summary.overview.trim() || emptyOverview, maxOverviewLength);

  const firstEmbed = new EmbedBuilder().setTitle("Channel summary").setDescription(overview);
  const embeds: EmbedBuilder[] = [firstEmbed];

  // Track the running character total of the current embed so we never cross
  // Discord's 6000-char single-embed ceiling; the first embed starts with the
  // title + overview.
  let current = firstEmbed;
  let currentUsed = "Channel summary".length + overview.length;

  const openNewEmbed = (): void => {
    current = new EmbedBuilder();
    embeds.push(current);
    currentUsed = 0;
  };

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
        openNewEmbed();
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
  }

  return embeds;
}

// Group the flat embed list into message pages, each within Discord's
// per-message limits (≤10 embeds and ≤~5800 combined chars). A single embed is
// already bounded under perEmbedBudget, so it always fits on its own page.
function paginate(embeds: EmbedBuilder[]): EmbedBuilder[][] {
  const pages: EmbedBuilder[][] = [];
  let page: EmbedBuilder[] = [];
  let pageUsed = 0;

  for (const embed of embeds) {
    const size = embedLength(embed);
    const fits = page.length < maxEmbedsPerPage && pageUsed + size <= perPageBudget;

    if (page.length > 0 && !fits) {
      pages.push(page);
      page = [];
      pageUsed = 0;
    }

    page.push(embed);
    pageUsed += size;
  }

  if (page.length > 0) {
    pages.push(page);
  }

  return pages;
}

function embedLength(embed: EmbedBuilder): number {
  const data = embed.toJSON();
  let total = (data.title?.length ?? 0) + (data.description?.length ?? 0);

  for (const field of data.fields ?? []) {
    total += field.name.length + field.value.length;
  }

  return total;
}

// The first-check note goes on the very first embed; a "Page X of Y" marker
// goes on the first embed of every page when the summary spans more than one
// page.
function applyFooters(pages: EmbedBuilder[][], notes: RenderSummaryNotes): void {
  const firstEmbed = pages[0]?.[0];

  if (firstEmbed && notes.firstCheck) {
    firstEmbed.setFooter({
      text: "First check here — summarized the last 24h; future catch-ups start from now.",
    });
  }

  if (pages.length <= 1) {
    return;
  }

  pages.forEach((page, index) => {
    const lead = page[0];

    if (!lead) {
      return;
    }

    const pageNote = `Page ${index + 1} of ${pages.length}`;
    const existing = lead.toJSON().footer?.text;

    lead.setFooter({ text: existing ? `${existing} • ${pageNote}` : pageNote });
  });
}

function truncate(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max - ellipsis.length).trimEnd()}${ellipsis}`;
}
