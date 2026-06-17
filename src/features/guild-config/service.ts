import {
  guildConfigRepo,
  type GuildConfigRepo,
  type GuildConfigValues,
  type SummonAccess,
} from "./repo.js";

export interface GuildConfigService {
  enableChannel(guildId: string, channelId: string): Promise<void>;
  disableChannel(guildId: string, channelId: string): Promise<void>;
  listEnabledChannels(guildId: string): Promise<string[]>;
  addSummonRole(guildId: string, roleId: string): Promise<void>;
  removeSummonRole(guildId: string, roleId: string): Promise<void>;
  addSummonUser(guildId: string, userId: string): Promise<void>;
  removeSummonUser(guildId: string, userId: string): Promise<void>;
  lockToAdmins(guildId: string): Promise<void>;
  clearSummonAccess(guildId: string): Promise<void>;
  getSummonAccess(guildId: string): Promise<SummonAccess>;
  setAnonymize(guildId: string, enabled: boolean): Promise<void>;
  setRetentionDays(guildId: string, days: number): Promise<void>;
  setSummaryMaxHours(guildId: string, hours: number): Promise<void>;
  setCommandUseLimit(guildId: string, uses: number): Promise<void>;
  getGuildConfig(guildId: string): Promise<GuildConfigValues>;
  deleteGuildData(guildId: string): Promise<void>;
}

export function createGuildConfigService(repo: GuildConfigRepo = guildConfigRepo): GuildConfigService {
  return {
    async enableChannel(guildId, channelId) {
      await repo.ensureGuild(guildId);
      await repo.setChannelEnabled(guildId, channelId, true);
    },

    async disableChannel(guildId, channelId) {
      await repo.ensureGuild(guildId);
      await repo.setChannelEnabled(guildId, channelId, false);
    },

    async listEnabledChannels(guildId) {
      await repo.ensureGuild(guildId);
      return repo.getEnabledChannels(guildId);
    },

    async addSummonRole(guildId, roleId) {
      // setAdminsOnly(false) creates the guild row (satisfying the FK from
      // summon_principals) and leaves lockdown: granting a role implies the
      // server no longer wants admins-only mode.
      await repo.setAdminsOnly(guildId, false);
      await repo.addSummonPrincipal(guildId, "role", roleId);
    },

    async removeSummonRole(guildId, roleId) {
      await repo.removeSummonPrincipal(guildId, "role", roleId);
    },

    async addSummonUser(guildId, userId) {
      await repo.setAdminsOnly(guildId, false);
      await repo.addSummonPrincipal(guildId, "user", userId);
    },

    async removeSummonUser(guildId, userId) {
      await repo.removeSummonPrincipal(guildId, "user", userId);
    },

    async lockToAdmins(guildId) {
      // The flag takes precedence over the allow-list, which is left intact.
      await repo.setAdminsOnly(guildId, true);
    },

    async clearSummonAccess(guildId) {
      await repo.clearSummonPrincipals(guildId);
      await repo.setAdminsOnly(guildId, false);
    },

    async getSummonAccess(guildId) {
      return repo.getSummonAccess(guildId);
    },

    async setAnonymize(guildId, enabled) {
      await repo.setAnonymize(guildId, enabled);
    },

    async setRetentionDays(guildId, days) {
      await repo.setRetentionDays(guildId, days);
    },

    async setSummaryMaxHours(guildId, hours) {
      await repo.setSummaryMaxHours(guildId, hours);
    },

    async setCommandUseLimit(guildId, uses) {
      await repo.setCommandUseLimit(guildId, uses);
    },

    async getGuildConfig(guildId) {
      return repo.getGuildConfig(guildId);
    },

    async deleteGuildData(guildId) {
      await repo.deleteGuildData(guildId);
    },
  };
}

export const guildConfigService = createGuildConfigService();
