# API.md

> Stable contract summary. plan-feature adds entries when a new
> endpoint/contract is planned; build-slice updates them if the
> implementation deviates from plan. Keep one line per endpoint plus
> a short shape note - not full schemas.
>
> No HTTP API - this is a Discord bot. The "contract" is the set of
> slash commands and their typed service boundaries.

## Slash commands

`/config channel enable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> enabled for summaries.` | error

`/config channel disable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> disabled.` | error

`/config channel list` (perms: Manage Server, guild-only, ephemeral)
  -> enabled channel mentions, or `No channels enabled yet.`

`/summary [hours?: integer 1-168]` (guild-only, ephemeral, default last 24h)
  -> structured-summary embed of the current channel's last N hours (overview +
     fields for updates, topics, decisions, open questions, action items, heated
     convos; empty categories omitted; cap/trim noted in the embed footer)
   | `No messages to summarize in the last Nh.` (empty)
   | Message Content intent hint when fetched messages have no readable content
   | not-enabled hint (channel not in allow-list) | ephemeral error
  - Fetches message content live (newest-first, stop at boundary or 500-msg cap);
    bot/webhook messages are excluded. Content is transient, never persisted.

`/what-did-i-miss` (guild-only, ephemeral, no options)
  -> structured-summary embed of the current channel since the caller's last check
   | first-check note + last-24h summary when no prior checkpoint exists
   | `You're all caught up - nothing new since your last check.` (empty)
   | Message Content intent hint | not-enabled hint | ephemeral error
  - Per-user checkpoint keyed (guild, channel, user). Reuses the live fetch path
    (newest-first, 500-msg cap, bots excluded; content transient). Advances the
    caller's checkpoint to request-start time on success (ok/empty/missing_content),
    never on error.

## Service boundaries

`guild-config/service.ts`
  - `enableChannel(guildId, channelId): Promise<void>`
  - `disableChannel(guildId, channelId): Promise<void>`
  - `listEnabledChannels(guildId): Promise<string[]>` - channel IDs

`summary/service.ts`
  - `summarize({ guildId, channelId, channel, hours }): Promise<SummaryResult>`
    where `SummaryResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; capped }`
    | `{ status: "not_enabled" }` | `{ status: "empty" }`
    | `{ status: "missing_content"; messageCount }`. Real errors throw (caught in command).
  - Prompt/Gemini call shared via `summary/summarize.ts` ->
    `summarize(messages, { windowLabel, capped }): Promise<StructuredSummary>`.
    Uses Gemini JSON mode (`responseMimeType: "application/json"` + `responseSchema`);
    parses/validates the response, throws on empty/malformed.
  - `StructuredSummary` = `{ overview: string; updates: string[]; topics: string[];
    decisions: string[]; openQuestions: string[]; actionItems: string[];
    heatedConversations: string[] }`. Authors stay anonymized as "User N" (prompt-side).
  - `summary/render.ts` -> `renderSummary(summary, { capped, firstCheck? }): EmbedBuilder`.
    Omits empty categories, caps items per category, truncates to Discord field/embed
    limits, and footers a note when output was trimmed or the 500-msg cap was hit.

`catchup/service.ts`
  - `catchUp({ guildId, channelId, userId, channel }): Promise<CatchupResult>`
    where `CatchupResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; capped; firstCheck }`
    | `{ status: "not_enabled" }` | `{ status: "empty"; firstCheck }`
    | `{ status: "missing_content"; messageCount }`. Real errors throw (caught in command).
    Reuses `summary/summarize.ts` and `summary/render.ts`.
  - `catchup/repo.ts`: `getCheckpoint(guildId, channelId, userId): Promise<Date|null>`,
    `setCheckpoint(guildId, channelId, userId, at: Date): Promise<void>`,
    `isChannelEnabled(guildId, channelId): Promise<boolean>`.
