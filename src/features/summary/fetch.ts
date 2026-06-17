import { DiscordAPIError, RESTJSONErrorCodes } from "discord.js";
import type { Collection, FetchMessagesOptions, Snowflake } from "discord.js";

const pageSize = 100;

export type FetchableMessage = {
  id: Snowflake;
  content: string;
  createdTimestamp: number;
  author: {
    id: Snowflake;
    bot: boolean;
    displayName?: string;
    username?: string;
  };
  member?: { displayName?: string } | null;
};

export type MessageFetchChannel = {
  messages: {
    fetch(options?: FetchMessagesOptions): Promise<Collection<Snowflake, FetchableMessage>>;
  };
};

export type FetchedSummaryMessage = {
  id: Snowflake;
  authorId: Snowflake;
  authorName: string;
  content: string;
  createdTimestamp: number;
};

/**
 * Fetch every non-bot message in the channel newer than `since`, paging
 * backwards through Discord 100 at a time (the API's per-call max) until the
 * time boundary is reached or there is no older history. The full window is
 * returned — no message-count cap — so summaries never silently omit older
 * messages in range.
 */
export async function fetchMessagesSince(
  channel: MessageFetchChannel,
  since: Date,
): Promise<FetchedSummaryMessage[]> {
  const messages: FetchedSummaryMessage[] = [];
  const sinceTimestamp = since.getTime();
  let before: Snowflake | undefined;
  let reachedBoundary = false;

  while (!reachedBoundary) {
    const batch = await channel.messages.fetch({
      limit: pageSize,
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
          authorName: resolveAuthorName(message),
          content: message.content,
          createdTimestamp: message.createdTimestamp,
        });
      }
    }

    if (!oldestId || before === oldestId) {
      break;
    }

    before = oldestId;
  }

  return messages;
}

/** Best available display name for a message author (server nick > global > username > id). */
function resolveAuthorName(message: FetchableMessage): string {
  return (
    message.member?.displayName ??
    message.author.displayName ??
    message.author.username ??
    message.author.id
  );
}

/**
 * True when Discord rejected a fetch because the bot lacks access to the
 * channel (View Channel / Read Message History), so callers can surface an
 * actionable hint instead of a generic failure.
 */
export function isMissingAccessError(error: unknown): boolean {
  return (
    error instanceof DiscordAPIError &&
    (error.code === RESTJSONErrorCodes.MissingAccess ||
      error.code === RESTJSONErrorCodes.MissingPermissions)
  );
}
