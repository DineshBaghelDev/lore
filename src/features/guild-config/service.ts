import { guildConfigRepo, type GuildConfigRepo, type GuildConfigValues } from "./repo.js";

export interface GuildConfigService {
  enableChannel(guildId: string, channelId: string): Promise<void>;
  disableChannel(guildId: string, channelId: string): Promise<void>;
  listEnabledChannels(guildId: string): Promise<string[]>;
  setSummonRole(guildId: string, roleId: string | null): Promise<void>;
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

    async setSummonRole(guildId, roleId) {
      await repo.setSummonRole(guildId, roleId);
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
