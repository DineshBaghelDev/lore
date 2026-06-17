import type { Collection, FetchMessagesOptions, Snowflake } from "discord.js";

export const summaryFetchLimit = 500;
const pageSize = 100;

export type FetchableMessage = {
  id: Snowflake;
  content: string;
  createdTimestamp: number;
  author: {
    id: Snowflake;
    bot: boolean;
  };
};

export type MessageFetchChannel = {
  messages: {
    fetch(options?: FetchMessagesOptions): Promise<Collection<Snowflake, FetchableMessage>>;
  };
};

export type FetchedSummaryMessage = {
  id: Snowflake;
  authorId: Snowflake;
  content: string;
  createdTimestamp: number;
};

export type FetchMessagesSinceResult = {
  messages: FetchedSummaryMessage[];
  capped: boolean;
};

export async function fetchMessagesSince(
  channel: MessageFetchChannel,
  since: Date,
  limit = summaryFetchLimit,
): Promise<FetchMessagesSinceResult> {
  const messages: FetchedSummaryMessage[] = [];
  const sinceTimestamp = since.getTime();
  let before: Snowflake | undefined;
  let reachedBoundary = false;

  while (messages.length < limit && !reachedBoundary) {
    const remaining = limit - messages.length;
    const batch = await channel.messages.fetch({
      limit: Math.min(pageSize, remaining),
      before,
      cache: false,
    });

    if (batch.size === 0) {
      break;
    }

    let oldestId: Snowflake | undefined;

    for (const message of batch.values()) {
      oldestId = message.id;

      if (message.createdTimestamp < sinceTimestamp) {
        reachedBoundary = true;
        break;
      }

      if (!message.author.bot) {
        messages.push({
          id: message.id,
          authorId: message.author.id,
          content: message.content,
          createdTimestamp: message.createdTimestamp,
        });
      }

      if (messages.length >= limit) {
        break;
      }
    }

    if (!oldestId || before === oldestId) {
      break;
    }

    before = oldestId;
  }

  return {
    messages,
    capped: messages.length >= limit && !reachedBoundary,
  };
}
