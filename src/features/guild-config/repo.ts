import { db } from "../../lib/db.js";
import type { GuildSettings } from "./access.js";

export type GuildConfigValues = {
  anonymize: boolean;
  retentionDays: number;
  summaryMaxHours: number;
  commandUseLimit: number;
};

export type SummonPrincipalType = "role" | "user";

export type SummonPrincipals = {
  roleIds: string[];
  userIds: string[];
};

export type SummonAccess = SummonPrincipals & {
  adminsOnly: boolean;
};

export interface GuildConfigRepo {
  ensureGuild(guildId: string): Promise<void>;
  setChannelEnabled(guildId: string, channelId: string, enabled: boolean): Promise<void>;
  getEnabledChannels(guildId: string): Promise<string[]>;
  addSummonPrincipal(guildId: string, type: SummonPrincipalType, id: string): Promise<void>;
  removeSummonPrincipal(guildId: string, type: SummonPrincipalType, id: string): Promise<void>;
  clearSummonPrincipals(guildId: string): Promise<void>;
  setAdminsOnly(guildId: string, enabled: boolean): Promise<void>;
  getSummonAccess(guildId: string): Promise<SummonAccess>;
  setAnonymize(guildId: string, enabled: boolean): Promise<void>;
  setRetentionDays(guildId: string, days: number): Promise<void>;
  setSummaryMaxHours(guildId: string, hours: number): Promise<void>;
  setCommandUseLimit(guildId: string, uses: number): Promise<void>;
  getGuildConfig(guildId: string): Promise<GuildConfigValues>;
  deleteGuildData(guildId: string): Promise<void>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

/**
 * Read the gate inputs for a guild: the summon allow-list (split into role and
 * user ids) plus the anonymize flag. Shared by the summary and catch-up repos
 * so both honor the same access rules with one source of truth.
 */
export async function loadGuildSettings(guildId: string): Promise<GuildSettings> {
  const { data, error } = await db
    .from("guilds")
    .select("anonymize, summon_admins_only, summary_max_hours")
    .eq("id", guildId)
    .maybeSingle();

  failOnError(error, "Failed to read guild settings");

  const principals = await loadSummonPrincipals(guildId);

  return {
    adminsOnly: data?.summon_admins_only ?? false,
    summonRoleIds: principals.roleIds,
    summonUserIds: principals.userIds,
    anonymize: data?.anonymize ?? true,
    summaryMaxHours: data?.summary_max_hours ?? 24,
  };
}

async function loadSummonPrincipals(guildId: string): Promise<SummonPrincipals> {
  const { data, error } = await db
    .from("summon_principals")
    .select("principal_type, principal_id")
    .eq("guild_id", guildId);

  failOnError(error, "Failed to read summon allow-list");

  const roleIds: string[] = [];
  const userIds: string[] = [];

  for (const row of data ?? []) {
    if (row.principal_type === "role") {
      roleIds.push(row.principal_id);
    } else if (row.principal_type === "user") {
      userIds.push(row.principal_id);
    }
  }

  return { roleIds, userIds };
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

  async addSummonPrincipal(guildId, type, id) {
    // Idempotent: re-adding an existing principal is a no-op.
    const { error } = await db.from("summon_principals").upsert(
      { guild_id: guildId, principal_type: type, principal_id: id },
      { onConflict: "guild_id,principal_type,principal_id", ignoreDuplicates: true },
    );

    failOnError(error, "Failed to add summon principal");
  },

  async removeSummonPrincipal(guildId, type, id) {
    const { error } = await db
      .from("summon_principals")
      .delete()
      .eq("guild_id", guildId)
      .eq("principal_type", type)
      .eq("principal_id", id);

    failOnError(error, "Failed to remove summon principal");
  },

  async clearSummonPrincipals(guildId) {
    const { error } = await db.from("summon_principals").delete().eq("guild_id", guildId);

    failOnError(error, "Failed to clear summon allow-list");
  },

  async setAdminsOnly(guildId, enabled) {
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, summon_admins_only: enabled }, { onConflict: "id" });

    failOnError(error, "Failed to update admins-only setting");
  },

  async getSummonAccess(guildId) {
    const settings = await loadGuildSettings(guildId);
    return {
      adminsOnly: settings.adminsOnly,
      roleIds: settings.summonRoleIds,
      userIds: settings.summonUserIds,
    };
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

  async setSummaryMaxHours(guildId, hours) {
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, summary_max_hours: hours }, { onConflict: "id" });

    failOnError(error, "Failed to update summary limit setting");
  },

  async setCommandUseLimit(guildId, uses) {
    const { error } = await db
      .from("guilds")
      .upsert({ id: guildId, command_use_limit: uses }, { onConflict: "id" });

    failOnError(error, "Failed to update usage limit setting");
  },

  async getGuildConfig(guildId) {
    const { data, error } = await db
      .from("guilds")
      .select("anonymize, retention_days, summary_max_hours, command_use_limit")
      .eq("id", guildId)
      .maybeSingle();

    failOnError(error, "Failed to read guild config");

    return {
      anonymize: data?.anonymize ?? true,
      retentionDays: data?.retention_days ?? 7,
      summaryMaxHours: data?.summary_max_hours ?? 24,
      commandUseLimit: data?.command_use_limit ?? 3,
    };
  },

  async deleteGuildData(guildId) {
    // Cascades to channel_configs, user_checkpoints, summon_principals, and
    // user_command_uses via their FKs.
    const { error } = await db.from("guilds").delete().eq("id", guildId);

    failOnError(error, "Failed to delete guild data");
  },
};
