import { memberCanSummon, type Requester } from "../guild-config/access.js";
import { fetchMessagesSince, isMissingAccessError, type MessageFetchChannel } from "../summary/fetch.js";
import { usageLimitService, type UsageLimitService } from "../usage-limit/service.js";
import {
  summarize as summarizeMessages,
  SummaryAiUnavailableError,
  type StructuredSummary,
  type SummaryAiClient,
} from "../summary/summarize.js";
import { catchupRepo, type CatchupRepo } from "./repo.js";

const firstCheckLookbackHours = 24;

export type CatchupResult =
  | {
      status: "ok";
      summary: StructuredSummary;
      messageCount: number;
      firstCheck: boolean;
    }
  | { status: "not_allowed" }
  | { status: "not_enabled" }
  | { status: "usage_exhausted"; limit: number; used: number }
  | { status: "empty"; firstCheck: boolean }
  | { status: "missing_content"; messageCount: number }
  | { status: "missing_permissions" }
  | { status: "ai_unavailable" };

export type CatchupInput = {
  guildId: string;
  channelId: string;
  userId: string;
  channel: MessageFetchChannel;
  requester: Requester;
};

export interface CatchupService {
  catchUp(input: CatchupInput): Promise<CatchupResult>;
}

export function createCatchupService(
  repo: CatchupRepo = catchupRepo,
  ai?: SummaryAiClient,
  usage: UsageLimitService = usageLimitService,
): CatchupService {
  return {
    async catchUp(input) {
      const settings = await repo.getGuildSettings(input.guildId);

      if (!memberCanSummon(settings, input.requester)) {
        return { status: "not_allowed" };
      }

      const enabled = await repo.isChannelEnabled(input.guildId, input.channelId);

      if (!enabled) {
        return { status: "not_enabled" };
      }

      const usageResult = await usage.consumeCommandUse(input.guildId, input.userId);

      if (usageResult.status === "exhausted") {
        return {
          status: "usage_exhausted",
          limit: usageResult.limit,
          used: usageResult.used,
        };
      }

      const requestStartedAt = new Date();
      const checkpoint = await repo.getCheckpoint(input.guildId, input.channelId, input.userId);
      const firstCheck = checkpoint === null;
      const since =
        checkpoint ??
        new Date(requestStartedAt.getTime() - firstCheckLookbackHours * 60 * 60 * 1000);

      let messages;
      try {
        messages = await fetchMessagesSince(input.channel, since);
      } catch (err) {
        if (isMissingAccessError(err)) {
          return { status: "missing_permissions" };
        }
        throw err;
      }

      if (messages.length === 0) {
        await repo.setCheckpoint(
          input.guildId,
          input.channelId,
          input.userId,
          requestStartedAt,
        );
        return { status: "empty", firstCheck };
      }

      const messagesWithContent = messages.filter((message) => message.content.trim() !== "");

      if (messagesWithContent.length === 0) {
        await repo.setCheckpoint(
          input.guildId,
          input.channelId,
          input.userId,
          requestStartedAt,
        );
        return { status: "missing_content", messageCount: messages.length };
      }

      let summary;
      try {
        summary = await summarizeMessages(
          messagesWithContent,
          {
            windowLabel: firstCheck
              ? `from the last ${firstCheckLookbackHours} hour(s)`
              : `since ${since.toISOString()}`,
            anonymize: settings.anonymize,
          },
          ai,
        );
      } catch (err) {
        if (err instanceof SummaryAiUnavailableError) {
          // Do not advance the checkpoint: leave the window so a retry can
          // still catch up the same messages.
          return { status: "ai_unavailable" };
        }
        throw err;
      }

      await repo.setCheckpoint(input.guildId, input.channelId, input.userId, requestStartedAt);

      return {
        status: "ok",
        summary,
        messageCount: messagesWithContent.length,
        firstCheck,
      };
    },
  };
}

export const catchupService = createCatchupService();
