# API.md

> Stable contract summary. plan-feature adds entries when a new
> endpoint/contract is planned; build-slice updates them if the
> implementation deviates from plan. Keep one line per endpoint plus
> a short shape note - not full schemas.
>
> No HTTP API - this is a Discord bot. The "contract" is the set of
> slash commands and their typed service boundaries.

## Slash commands

Two base commands: `/lore` (user-facing summary commands) and `/lore-config`
(admin config, gated to Manage Server at the command level so Discord hides it
from non-admins). Subcommand groups can't nest under a third level, which is why
config lives in its own base rather than under `/lore`.

`/lore help` (guild-only, public)
  -> embed listing every command and what it does (lore summary, lore catch-up,
     lore help, lore-config groups). Posted publicly in-channel; only the error
     fallback is ephemeral. Static; no service or DB access.

`/lore-config channel enable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> enabled for summaries.` | error

`/lore-config channel disable [channel?: GuildText|Thread]` (perms: Manage Server, guild-only, ephemeral)
  -> `<#id> disabled.` | error

`/lore-config channel list` (perms: Manage Server, guild-only, ephemeral)
  -> enabled channel mentions, or `No channels enabled yet.`

`/lore-config access add-role [role: Role]` / `remove-role [role: Role]`
  (perms: Manage Server, guild-only, ephemeral)
  -> add/remove a role on the summon allow-list for /lore summary and /lore catch-up

`/lore-config access add-user [user: User]` / `remove-user [user: User]`
  (perms: Manage Server, guild-only, ephemeral)
  -> add/remove an individual member on the summon allow-list

`/lore-config access admins-only` (perms: Manage Server, guild-only, ephemeral)
  -> lock summaries to Manage Server members only (flag overrides the allow-list)

`/lore-config access clear` (perms: Manage Server, guild-only, ephemeral)
  -> clear all restrictions (allow-list + admins-only) so anyone may request summaries

`/lore-config access show` (perms: Manage Server, guild-only, ephemeral)
  -> current summon access: "locked down" (admins-only), the role/user allow-list, or
     "anyone". Empty list = anyone; Manage Server is always allowed.

`/lore-config privacy anonymize [enabled: bool]` (perms: Manage Server, guild-only, ephemeral)
  -> on = label authors "User N"; off = use server display names

`/lore-config privacy set-retention [days: integer 1-90]` (perms: Manage Server, guild-only, ephemeral)
  -> days before stale catch-up checkpoints are pruned

`/lore-config privacy delete-data [confirm: bool]` (perms: Manage Server, guild-only, ephemeral)
  -> deletes the guild row (cascades to channel_configs + user_checkpoints);
     refuses unless `confirm: True`. No message content was ever stored.

`/lore-config privacy show` (perms: Manage Server, guild-only, ephemeral)
  -> current anonymize + retention settings

`/lore-config summary set-limit [hours: integer 1-168]` (perms: Manage Server, guild-only, ephemeral)
  -> sets the server's maximum `/lore summary hours` window; default is 24h,
     highest allowed setting is 168h (7d)

`/lore-config summary show` (perms: Manage Server, guild-only, ephemeral)
  -> current maximum `/lore summary` lookback window

`/lore-config usage set-limit [uses: integer 0-1000]` (perms: Manage Server, guild-only, ephemeral)
  -> sets the combined per-user limit for `/lore summary` + `/lore catch-up`;
     default is 3 uses per user per guild. `0` disables the usage cap.

`/lore-config usage show` (perms: Manage Server, guild-only, ephemeral)
  -> current combined per-user summary/catch-up usage limit

`/lore summary [hours?: integer 1-168] [visible?: bool]` (guild-only, default last 24h)
  -> structured-summary embed of the current channel's last N hours (overview +
     fields for updates, topics, decisions, open questions, action items, heated
     convos; empty categories omitted; long summaries paginate across multiple
     in-channel messages — content is never trimmed to fit)
   | `No messages to summarize in the last Nh.` (empty)
   | Message Content intent hint when fetched messages have no readable content
   | not-enabled hint (channel not in allow-list)
   | not-allowed hint (caller lacks the configured summon role)
   | range-too-large hint (requested hours exceed the server's configured summary limit)
   | usage-limit hint (caller has used their combined summary/catch-up quota)
   | missing-permissions hint (bot can't read channel history) | ephemeral error
  - `visible` controls the whole deferred response: with `visible: True`
    (default) the reply is deferred and delivered publicly in-channel (loading
    state, summary, and any post-defer notice); with `visible: False` it is
    ephemeral and only the caller sees it. Pre-defer usage errors (not in a
    guild, unsupported channel) are always ephemeral.
  - Fetches message content live (newest-first, paging back to the time boundary —
    the full window, no message-count cap); bot/webhook messages are excluded.
    Content is transient, never persisted.
  - Requested hours must be at or below the guild's configured summary limit
    (`summary_max_hours`, default 24, max 168). If no `hours` option is supplied,
    the effective window is the lower of 24 and that configured limit.
  - Counts as one accepted usage against the caller's combined guild quota shared
    with `/lore catch-up`, after access/channel/range checks and before message fetch.

`/lore catch-up [visible?: bool]` (guild-only)
  -> structured-summary embed of the current channel since the caller's last check
   | first-check note + last-24h summary when no prior checkpoint exists
   | `You're all caught up - nothing new since your last check.` (empty)
   | Message Content intent hint | not-enabled hint | not-allowed hint
   | usage-limit hint (caller has used their combined summary/catch-up quota)
   | missing-permissions hint | ephemeral error
  - Same ephemeral/`visible` delivery rules as `/lore summary`.
  - Per-user checkpoint keyed (guild, channel, user). Reuses the live fetch path
    (newest-first, full window with no message-count cap, bots excluded; content
    transient). Advances the
    caller's checkpoint to request-start time on success (ok/empty/missing_content),
    never on error or when access/permission checks fail.
  - Counts as one accepted usage against the caller's combined guild quota shared
    with `/lore summary`, after access/channel checks and before checkpoint read/message fetch.

## Service boundaries

`guild-config/service.ts`
  - `enableChannel(guildId, channelId): Promise<void>`
  - `disableChannel(guildId, channelId): Promise<void>`
  - `listEnabledChannels(guildId): Promise<string[]>` - channel IDs
  - `addSummonRole(guildId, roleId)`, `removeSummonRole(guildId, roleId)`,
    `addSummonUser(guildId, userId)`, `removeSummonUser(guildId, userId)` - manage the
    summon allow-list (each add ensures the guild row + leaves admins-only mode).
  - `lockToAdmins(guildId)` - admins-only lockdown; `clearSummonAccess(guildId)` -
    clear allow-list + admins-only (back to everyone).
  - `getSummonAccess(guildId): Promise<{ adminsOnly; roleIds; userIds }>`
  - `setAnonymize(guildId, enabled)`, `setRetentionDays(guildId, days)`,
    `setSummaryMaxHours(guildId, hours)`,
    `setCommandUseLimit(guildId, uses)`,
    `deleteGuildData(guildId)`,
    `getGuildConfig(guildId): Promise<{ anonymize; retentionDays; summaryMaxHours; commandUseLimit }>`

`guild-config/repo.ts`
  - `loadGuildSettings(guildId): Promise<GuildSettings>` - shared reader returning the
    summon allow-list (role/user ids), anonymize, and summaryMaxHours. Used by
    summary & catch-up repos.

`guild-config/access.ts` (shared summon gate)
  - `memberCanSummon(settings, requester): boolean` - admins-only mode allows only Manage
    Server; otherwise allow if the allow-list is empty, requester has Manage Server,
    requester's id is listed, or requester holds a listed role.
  - `getRequester(interaction): { userId; roleIds; hasManageGuild }` - extract gate inputs.
  - `GuildSettings` = `{ adminsOnly: boolean; summonRoleIds: string[]; summonUserIds: string[]; anonymize: boolean; summaryMaxHours: number }`.

`privacy/prune.ts`
  - `pruneStaleCheckpoints(repo?, now?): Promise<number>` - per guild, delete
    `user_checkpoints` older than `retention_days`. Run at startup + every 6h by
    the worker; failures are logged, never crash.

`usage-limit/service.ts`
  - `consumeCommandUse(guildId, userId): Promise<UsageLimitResult>` where
    `UsageLimitResult` = `{ status: "allowed"; limit: number; used: number }`
    | `{ status: "unlimited" }`
    | `{ status: "exhausted"; limit: number; used: number }`.
    Uses an atomic DB function so concurrent summary/catch-up requests cannot
    overspend the configured limit. `command_use_limit = 0` means unlimited and
    does not increment the counter.

`summary/service.ts`
  - `summarize({ guildId, channelId, channel, hours, requester }): Promise<SummaryResult>`
    where `SummaryResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; hours }`
    | `{ status: "not_allowed" }` | `{ status: "not_enabled" }` | `{ status: "empty"; hours }`
    | `{ status: "range_too_large"; maxHours: number }`
    | `{ status: "usage_exhausted"; limit: number; used: number }`
    | `{ status: "missing_content"; messageCount; hours }` | `{ status: "missing_permissions" }`
    | `{ status: "ai_unavailable" }`.
    Reads guild settings first (access gate + anonymize); `ai_unavailable` is returned
    when every Gemini model fails (`SummaryAiUnavailableError`); other real errors throw
    (caught in command).
  - Prompt/Gemini call shared via `summary/summarize.ts` ->
    `summarize(messages, { windowLabel, anonymize? }): Promise<StructuredSummary>`.
    Uses Gemini JSON mode (`responseMimeType: "application/json"` + `responseSchema`);
    parses/validates the response. Tries models in order (`gemini-2.5-flash` ->
    `gemini-2.5-flash-lite`), falling through on a thrown error or empty/malformed
    response; throws `SummaryAiUnavailableError` when all models fail.
  - `anonymize` defaults true ("User N"); false uses each message's `authorName`
    (server display name).
  - `StructuredSummary` = `{ overview: string; updates: string[]; topics: string[];
    decisions: string[]; openQuestions: string[]; actionItems: string[];
    heatedConversations: string[] }`. Authors anonymized as "User N" unless the
    guild's anonymize toggle is off.
  - `summary/render.ts` -> `renderSummary(summary, { firstCheck? }): EmbedBuilder[][]`.
    Returns one or more message pages (outer array), each a list of embeds (inner array).
    Omits empty categories and spills overflow into additional embeds (continuing a
    category as "<Label> (cont.)"); when a page reaches Discord's per-message limits
    (≤10 embeds, ≤~5800 combined chars) it opens a new page instead of dropping content.
    First page's first embed footers the first-check note; every page is footered
    "Page X of Y" when there is more than one page.

`catchup/service.ts`
  - `catchUp({ guildId, channelId, userId, channel, requester }): Promise<CatchupResult>`
    where `CatchupResult` = `{ status: "ok"; summary: StructuredSummary; messageCount; firstCheck }`
    | `{ status: "not_allowed" }` | `{ status: "not_enabled" }` | `{ status: "empty"; firstCheck }`
    | `{ status: "usage_exhausted"; limit: number; used: number }`
    | `{ status: "missing_content"; messageCount }` | `{ status: "missing_permissions" }`
    | `{ status: "ai_unavailable" }`. On `ai_unavailable` the checkpoint is NOT advanced,
    so the user can retry the same window. Real errors throw (caught in command).
    Reuses `summary/summarize.ts` and `summary/render.ts`.
  - `catchup/repo.ts`: `getCheckpoint(guildId, channelId, userId): Promise<Date|null>`,
    `setCheckpoint(guildId, channelId, userId, at: Date): Promise<void>`,
    `isChannelEnabled(guildId, channelId): Promise<boolean>`,
    `getGuildSettings(guildId): Promise<GuildSettings>`.
