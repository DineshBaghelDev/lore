# API.md

> Stable contract summary. plan-feature adds entries when a new
> endpoint/contract is planned; build-slice updates them if the
> implementation deviates from plan. Keep one line per endpoint plus
> a short shape note — not full schemas.
>
> No HTTP API — this is a Discord bot. The "contract" is the set of
> slash commands and their typed service boundaries.

## Slash commands

/config channel enable  [channel?: GuildText|Thread]   (perms: Manage Server, guild-only, ephemeral)
  → "✅ <#id> enabled for summaries." | error
/config channel disable [channel?: GuildText|Thread]   (perms: Manage Server, guild-only, ephemeral)
  → "🚫 <#id> disabled." | error
/config channel list                                    (perms: Manage Server, guild-only, ephemeral)
  → enabled channel mentions, or "No channels enabled yet."

## Service boundaries

guild-config/service.ts
  enableChannel(guildId, channelId): Promise<void>
  disableChannel(guildId, channelId): Promise<void>
  listEnabledChannels(guildId): Promise<string[]>   // channel IDs
