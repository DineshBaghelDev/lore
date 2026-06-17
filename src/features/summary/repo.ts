import { db } from "../../lib/db.js";

export interface SummaryRepo {
  isChannelEnabled(guildId: string, channelId: string): Promise<boolean>;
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
};
