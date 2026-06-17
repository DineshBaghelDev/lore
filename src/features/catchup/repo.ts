import { db } from "../../lib/db.js";
import type { GuildSettings } from "../guild-config/access.js";

export interface CatchupRepo {
  getCheckpoint(guildId: string, channelId: string, userId: string): Promise<Date | null>;
  setCheckpoint(guildId: string, channelId: string, userId: string, at: Date): Promise<void>;
  isChannelEnabled(guildId: string, channelId: string): Promise<boolean>;
  getGuildSettings(guildId: string): Promise<GuildSettings>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

export const catchupRepo: CatchupRepo = {
  async getCheckpoint(guildId, channelId, userId) {
    const { data, error } = await db
      .from("user_checkpoints")
      .select("last_checked_at")
      .eq("guild_id", guildId)
      .eq("channel_id", channelId)
      .eq("user_id", userId)
      .maybeSingle();

    failOnError(error, "Failed to read user checkpoint");

    return data?.last_checked_at ? new Date(data.last_checked_at) : null;
  },

  async setCheckpoint(guildId, channelId, userId, at) {
    const now = new Date().toISOString();
    const { error } = await db.from("user_checkpoints").upsert(
      {
        guild_id: guildId,
        channel_id: channelId,
        user_id: userId,
        last_checked_at: at.toISOString(),
        updated_at: now,
      },
      { onConflict: "guild_id,channel_id,user_id" },
    );

    failOnError(error, "Failed to update user checkpoint");
  },

  async isChannelEnabled(guildId, channelId) {
    const { data, error } = await db
      .from("channel_configs")
      .select("enabled")
      .eq("guild_id", guildId)
      .eq("channel_id", channelId)
      .maybeSingle();

    failOnError(error, "Failed to read channel summary config");

    return data?.enabled === true;
  },

  async getGuildSettings(guildId) {
    const { data, error } = await db
      .from("guilds")
      .select("summon_role_id, anonymize")
      .eq("id", guildId)
      .maybeSingle();

    failOnError(error, "Failed to read guild settings");

    return {
      summonRoleId: data?.summon_role_id ?? null,
      anonymize: data?.anonymize ?? true,
    };
  },
};
