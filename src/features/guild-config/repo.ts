import { db } from "../../lib/db.js";

export interface GuildConfigRepo {
  ensureGuild(guildId: string): Promise<void>;
  setChannelEnabled(guildId: string, channelId: string, enabled: boolean): Promise<void>;
  getEnabledChannels(guildId: string): Promise<string[]>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

export const guildConfigRepo: GuildConfigRepo = {
  async ensureGuild(guildId) {
    const { error } = await db.from("guilds").upsert(
      { id: guildId },
      { onConflict: "id", ignoreDuplicates: true },
    );

    failOnError(error, "Failed to ensure guild config");
  },

  async setChannelEnabled(guildId, channelId, enabled) {
    const { error } = await db.from("channel_configs").upsert(
      {
        guild_id: guildId,
        channel_id: channelId,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "guild_id,channel_id" },
    );

    failOnError(error, "Failed to update channel config");
  },

  async getEnabledChannels(guildId) {
    const { data, error } = await db
      .from("channel_configs")
      .select("channel_id")
      .eq("guild_id", guildId)
      .eq("enabled", true)
      .order("channel_id", { ascending: true });

    failOnError(error, "Failed to list enabled channels");

    return (data ?? []).map((row) => row.channel_id);
  },
};
