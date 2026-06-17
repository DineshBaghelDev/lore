import { fetchMessagesSince, type MessageFetchChannel } from "../summary/fetch.js";
import {
  summarize as summarizeMessages,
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
  | { status: "not_enabled" }
  | { status: "empty"; firstCheck: boolean }
  | { status: "missing_content"; messageCount: number };

export type CatchupInput = {
  guildId: string;
  channelId: string;
  userId: string;
  channel: MessageFetchChannel;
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
      const fetched = await fetchMessagesSince(input.channel, since);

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

      const summary = await summarizeMessages(
        messagesWithContent,
        {
          windowLabel: firstCheck
            ? `from the last ${firstCheckLookbackHours} hour(s)`
            : `since ${since.toISOString()}`,
          capped: fetched.capped,
        },
        ai,
      );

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
