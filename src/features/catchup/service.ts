import { memberCanSummon, type Requester } from "../guild-config/access.js";
import { fetchMessagesSince, isMissingAccessError, type MessageFetchChannel } from "../summary/fetch.js";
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
      capped: boolean;
      firstCheck: boolean;
    }
  | { status: "not_allowed" }
  | { status: "not_enabled" }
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
): CatchupService {
  return {
    async catchUp(input) {
      const settings = await repo.getGuildSettings(input.guildId);

      if (!memberCanSummon(settings.summonRoleId, input.requester)) {
        return { status: "not_allowed" };
      }

      const enabled = await repo.isChannelEnabled(input.guildId, input.channelId);

      if (!enabled) {
        return { status: "not_enabled" };
      }

      const requestStartedAt = new Date();
      const checkpoint = await repo.getCheckpoint(input.guildId, input.channelId, input.userId);
      const firstCheck = checkpoint === null;
      const since =
        checkpoint ??
        new Date(requestStartedAt.getTime() - firstCheckLookbackHours * 60 * 60 * 1000);

      let fetched;
      try {
        fetched = await fetchMessagesSince(input.channel, since);
      } catch (err) {
        if (isMissingAccessError(err)) {
          return { status: "missing_permissions" };
        }
        throw err;
      }

      if (fetched.messages.length === 0) {
        await repo.setCheckpoint(
          input.guildId,
          input.channelId,
          input.userId,
          requestStartedAt,
        );
        return { status: "empty", firstCheck };
      }

      const messagesWithContent = fetched.messages.filter((message) => message.content.trim() !== "");

      if (messagesWithContent.length === 0) {
        await repo.setCheckpoint(
          input.guildId,
          input.channelId,
          input.userId,
          requestStartedAt,
        );
        return { status: "missing_content", messageCount: fetched.messages.length };
      }

      let summary;
      try {
        summary = await summarizeMessages(
          messagesWithContent,
          {
            windowLabel: firstCheck
              ? `from the last ${firstCheckLookbackHours} hour(s)`
              : `since ${since.toISOString()}`,
            capped: fetched.capped,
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
        capped: fetched.capped,
        firstCheck,
      };
    },
  };
}

export const catchupService = createCatchupService();
