# API.md

> Stable contract summary. plan-feature adds entries when a new
> endpoint/contract is planned; build-slice updates them if the
> implementation deviates from plan. Keep one line per endpoint plus
> a short shape note - not full schemas.
>
> No HTTP API - this is a Discord bot. The "contract" is the set of
> slash commands and their typed service boundaries.

## Slash commands

`/help` (guild-only, ephemeral)
  -> embed listing every command and what it does (summary, what-did-i-miss,
     config groups, help). Static; no service or DB access.

`/config channel enable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> enabled for summaries.` | error

`/config channel disable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> disabled.` | error

`/config channel list` (perms: Manage Server, guild-only, ephemeral)
  -> enabled channel mentions, or `No channels enabled yet.`

`/config access set-role [role: Role]` (perms: Manage Server, guild-only, ephemeral)
  -> restricts /summary and /what-did-i-miss to that role (Manage Server always allowed)

`/config access clear` (perms: Manage Server, guild-only, ephemeral)
  -> anyone may request summaries again

`/config access show` (perms: Manage Server, guild-only, ephemeral)
  -> current summon access (role mention or "anyone")

`/config privacy anonymize [enabled: bool]` (perms: Manage Server, guild-only, ephemeral)
  -> on = label authors "User N"; off = use server display names

`/config privacy set-retention [days: integer 1-90]` (perms: Manage Server, guild-only, ephemeral)
  -> days before stale catch-up checkpoints are pruned

`/config privacy delete-data [confirm: bool]` (perms: Manage Server, guild-only, ephemeral)
  -> deletes the guild row (cascades to channel_configs + user_checkpoints);
     refuses unless `confirm: True`. No message content was ever stored.

`/config privacy show` (perms: Manage Server, guild-only, ephemeral)
  -> current anonymize + retention settings

`/summary [hours?: integer 1-168] [visible?: bool]` (guild-only, default last 24h)
  -> structured-summary embed of the current channel's last N hours (overview +
     fields for updates, topics, decisions, open questions, action items, heated
     convos; empty categories omitted; cap/trim noted in the embed footer)
   | `No messages to summarize in the last Nh.` (empty)
   | Message Content intent hint when fetched messages have no readable content
   | not-enabled hint (channel not in allow-list)
   | not-allowed hint (caller lacks the configured summon role)
   | missing-permissions hint (bot can't read channel history) | ephemeral error
  - `visible` controls the whole deferred response: with `visible: True`
    (default) the reply is deferred and delivered publicly in-channel (loading
    state, summary, and any post-defer notice); with `visible: False` it is
    ephemeral and only the caller sees it. Pre-defer usage errors (not in a
    guild, unsupported channel) are always ephemeral.
  - Fetches message content live (newest-first, stop at boundary or 500-msg cap);
    bot/webhook messages are excluded. Content is transient, never persisted.

`/what-did-i-miss [visible?: bool]` (guild-only)
  -> structured-summary embed of the current channel since the caller's last check
   | first-check note + last-24h summary when no prior checkpoint exists
   | `You're all caught up - nothing new since your last check.` (empty)
   | Message Content intent hint | not-enabled hint | not-allowed hint
   | missing-permissions hint | ephemeral error
  - Same ephemeral/`visible` delivery rules as `/summary`.
  - Per-user checkpoint keyed (guild, channel, user). Reuses the live fetch path
    (newest-first, 500-msg cap, bots excluded; content transient). Advances the
    caller's checkpoint to request-start time on success (ok/empty/missing_content),
    never on error or when access/permission checks fail.

## Service boundaries

`guild-config/service.ts`
  - `enableChannel(guildId, channelId): Promise<void>`
  - `disableChannel(guildId, channelId): Promise<void>`
  - `listEnabledChannels(guildId): Promise<string[]>` - channel IDs
  - `setSummonRole(guildId, roleId | null)`, `setAnonymize(guildId, enabled)`,
    `setRetentionDays(guildId, days)`, `deleteGuildData(guildId)`,
    `getGuildConfig(guildId): Promise<{ summonRoleId; anonymize; retentionDays }>`

`guild-config/access.ts` (shared summon gate)
  - `memberCanSummon(summonRoleId, requester): boolean` - allow if no role configured,
    requester has Manage Server, or requester holds the role.
  - `getRequester(interaction): { roleIds; hasManageGuild }` - extract gate inputs.
  - `GuildSettings` = `{ summonRoleId: string | null; anonymize: boolean }`.

`privacy/prune.ts`
  - `pruneStaleCheckpoints(repo?, now?): Promise<number>` - per guild, delete
    `user_checkpoints` older than `retention_days`. Run at startup + every 6h by
    the worker; failures are logged, never crash.

`summary/service.ts`
  - `summarize({ guildId, channelId, channel, hours, requester }): Promise<SummaryResult>`
    where `SummaryResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; capped }`
    | `{ status: "not_allowed" }` | `{ status: "not_enabled" }` | `{ status: "empty" }`
    | `{ status: "missing_content"; messageCount }` | `{ status: "missing_permissions" }`
    | `{ status: "ai_unavailable" }`.
    Reads guild settings first (access gate + anonymize); `ai_unavailable` is returned
    when every Gemini model fails (`SummaryAiUnavailableError`); other real errors throw
    (caught in command).
  - Prompt/Gemini call shared via `summary/summarize.ts` ->
    `summarize(messages, { windowLabel, capped }): Promise<StructuredSummary>`.
    Uses Gemini JSON mode (`responseMimeType: "application/json"` + `responseSchema`);
    parses/validates the response. Tries models in order (`gemini-2.5-flash` ->
    `gemini-2.5-flash-lite`), falling through on a thrown error or empty/malformed
    response; throws `SummaryAiUnavailableError` when all models fail.
  - `summarize(messages, { windowLabel, capped, anonymize? })` - `anonymize` defaults
    true ("User N"); false uses each message's `authorName` (server display name).
  - `StructuredSummary` = `{ overview: string; updates: string[]; topics: string[];
    decisions: string[]; openQuestions: string[]; actionItems: string[];
    heatedConversations: string[] }`. Authors anonymized as "User N" unless the
    guild's anonymize toggle is off.
  - `summary/render.ts` -> `renderSummary(summary, { capped, firstCheck? }): EmbedBuilder[]`.
    Omits empty categories and spills overflow into additional embeds (continuing a
    category as "<Label> (cont.)") instead of dropping content, up to Discord's 10-embed
    max; only that hard limit triggers trimming. Footers a note on the first embed when
    output was trimmed or the 500-msg cap was hit.

`catchup/service.ts`
  - `catchUp({ guildId, channelId, userId, channel, requester }): Promise<CatchupResult>`
    where `CatchupResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; capped; firstCheck }`
    | `{ status: "not_allowed" }` | `{ status: "not_enabled" }` | `{ status: "empty"; firstCheck }`
    | `{ status: "missing_content"; messageCount }` | `{ status: "missing_permissions" }`
    | `{ status: "ai_unavailable" }`. On `ai_unavailable` the checkpoint is NOT advanced,
    so the user can retry the same window. Real errors throw (caught in command).
    Reuses `summary/summarize.ts` and `summary/render.ts`.
  - `catchup/repo.ts`: `getCheckpoint(guildId, channelId, userId): Promise<Date|null>`,
    `setCheckpoint(guildId, channelId, userId, at: Date): Promise<void>`,
    `isChannelEnabled(guildId, channelId): Promise<boolean>`,
    `getGuildSettings(guildId): Promise<GuildSettings>`.
