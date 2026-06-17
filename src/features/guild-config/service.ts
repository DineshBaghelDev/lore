import {
  guildConfigRepo,
  type GuildConfigRepo,
  type GuildConfigValues,
  type SummonPrincipals,
} from "./repo.js";

export interface GuildConfigService {
  enableChannel(guildId: string, channelId: string): Promise<void>;
  disableChannel(guildId: string, channelId: string): Promise<void>;
  listEnabledChannels(guildId: string): Promise<string[]>;
  addSummonRole(guildId: string, roleId: string): Promise<void>;
  removeSummonRole(guildId: string, roleId: string): Promise<void>;
  addSummonUser(guildId: string, userId: string): Promise<void>;
  removeSummonUser(guildId: string, userId: string): Promise<void>;
  clearSummonAccess(guildId: string): Promise<void>;
  getSummonPrincipals(guildId: string): Promise<SummonPrincipals>;
  setAnonymize(guildId: string, enabled: boolean): Promise<void>;
  setRetentionDays(guildId: string, days: number): Promise<void>;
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
      // ensureGuild first: summon_principals has an FK to guilds.
      await repo.ensureGuild(guildId);
      await repo.addSummonPrincipal(guildId, "role", roleId);
    },

    async removeSummonRole(guildId, roleId) {
      await repo.removeSummonPrincipal(guildId, "role", roleId);
    },

    async addSummonUser(guildId, userId) {
      await repo.ensureGuild(guildId);
      await repo.addSummonPrincipal(guildId, "user", userId);
    },

    async removeSummonUser(guildId, userId) {
      await repo.removeSummonPrincipal(guildId, "user", userId);
    },

    async clearSummonAccess(guildId) {
      await repo.clearSummonPrincipals(guildId);
    },

    async getSummonPrincipals(guildId) {
      return repo.getSummonPrincipals(guildId);
    },

    async setAnonymize(guildId, enabled) {
      await repo.setAnonymize(guildId, enabled);
    },

    async setRetentionDays(guildId, days) {
      await repo.setRetentionDays(guildId, days);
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
