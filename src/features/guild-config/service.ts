import { guildConfigRepo, type GuildConfigRepo } from "./repo.js";

export interface GuildConfigService {
  enableChannel(guildId: string, channelId: string): Promise<void>;
  disableChannel(guildId: string, channelId: string): Promise<void>;
  listEnabledChannels(guildId: string): Promise<string[]>;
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
  };
}

export const guildConfigService = createGuildConfigService();
