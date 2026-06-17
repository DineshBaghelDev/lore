import { db } from "../../lib/db.js";
import type { GuildSettings } from "../guild-config/access.js";

export interface SummaryRepo {
  isChannelEnabled(guildId: string, channelId: string): Promise<boolean>;
  getGuildSettings(guildId: string): Promise<GuildSettings>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

export const summaryRepo: SummaryRepo = {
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
