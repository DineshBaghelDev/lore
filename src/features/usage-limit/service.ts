import { usageLimitRepo, type UsageLimitConsumeResult, type UsageLimitRepo } from "./repo.js";

export type UsageLimitResult = UsageLimitConsumeResult;

export interface UsageLimitService {
  consumeCommandUse(guildId: string, userId: string): Promise<UsageLimitResult>;
}

export function createUsageLimitService(
  repo: UsageLimitRepo = usageLimitRepo,
): UsageLimitService {
  return {
    async consumeCommandUse(guildId, userId) {
      return repo.consumeCommandUse(guildId, userId);
    },
  };
}

export const usageLimitService = createUsageLimitService();
