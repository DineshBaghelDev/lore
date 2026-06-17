import { db } from "../../lib/db.js";

export type GuildConfigValues = {
  summonRoleId: string | null;
  anonymize: boolean;
  retentionDays: number;
};

export interface GuildConfigRepo {
  ensureGuild(guildId: string): Promise<void>;
  setChannelEnabled(guildId: string, channelId: string, enabled: boolean): Promise<void>;
  getEnabledChannels(guildId: string): Promise<string[]>;
  setSummonRole(guildId: string, roleId: string | null): Promise<void>;
  setAnonymize(guildId: string, enabled: boolean): Promise<void>;
  setRetentionDays(guildId: string, days: number): Promise<void>;
  getGuildConfig(guildId: string): Promise<GuildConfigValues>;
  deleteGuildData(guildId: string): Promise<void>;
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

  async setSummonRole(guildId, roleId) {
    // Upsert only the relevant column: on insert other guild settings take
    // their defaults; on conflict the rest are preserved.
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, summon_role_id: roleId }, { onConflict: "id" });

    failOnError(error, "Failed to update summon role");
  },

  async setAnonymize(guildId, enabled) {
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, anonymize: enabled }, { onConflict: "id" });

    failOnError(error, "Failed to update anonymize setting");
  },

  async setRetentionDays(guildId, days) {
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, retention_days: days }, { onConflict: "id" });

    failOnError(error, "Failed to update retention setting");
  },

  async getGuildConfig(guildId) {
    const { data, error } = await db
      .from("guilds")
      .select("summon_role_id, anonymize, retention_days")
      .eq("id", guildId)
      .maybeSingle();

    failOnError(error, "Failed to read guild config");

    return {
      summonRoleId: data?.summon_role_id ?? null,
      anonymize: data?.anonymize ?? true,
      retentionDays: data?.retention_days ?? 7,
    };
  },

  async deleteGuildData(guildId) {
    // Cascades to channel_configs and user_checkpoints via their FKs.
    const { error } = await db.from("guilds").delete().eq("id", guildId);

    failOnError(error, "Failed to delete guild data");
  },
};
