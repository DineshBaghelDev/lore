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
  -> plain-text summary of the current channel's last N hours
   | `No messages to summarize in the last Nh.` (empty)
   | Message Content intent hint when fetched messages have no readable content
   | not-enabled hint (channel not in allow-list) | ephemeral error
  - Fetches message content live (newest-first, stop at boundary or 500-msg cap);
    bot/webhook messages are excluded. Content is transient, never persisted.
    Structured/embed output deferred to a later slice.

## Service boundaries

`guild-config/service.ts`
  - `enableChannel(guildId, channelId): Promise<void>`
  - `disableChannel(guildId, channelId): Promise<void>`
  - `listEnabledChannels(guildId): Promise<string[]>` - channel IDs

`summary/service.ts`
  - `summarize({ guildId, channelId, channel, hours }): Promise<SummaryResult>`
    where `SummaryResult` = `{ status: "ok"; text; messageCount; capped }`
    | `{ status: "not_enabled" }` | `{ status: "empty" }`
    | `{ status: "missing_content"; messageCount }`. Real errors throw (caught in command).
