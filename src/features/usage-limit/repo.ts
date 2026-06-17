import { db } from "../../lib/db.js";

export type UsageLimitConsumeResult =
  | { status: "allowed"; limit: number; used: number }
  | { status: "unlimited" }
  | { status: "exhausted"; limit: number; used: number };

type ConsumeRow = {
  status: string;
  command_use_limit: number;
  used_count: number;
};

export interface UsageLimitRepo {
  consumeCommandUse(guildId: string, userId: string): Promise<UsageLimitConsumeResult>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

function normalizeRow(data: ConsumeRow[] | ConsumeRow | null): ConsumeRow {
  const row = Array.isArray(data) ? data[0] : data;

  if (!row) {
    throw new Error("Failed to consume command use: no result returned");
  }

  return row;
}

export const usageLimitRepo: UsageLimitRepo = {
  async consumeCommandUse(guildId, userId) {
    const { data, error } = await db.rpc("consume_user_command_use", {
      p_guild_id: guildId,
      p_user_id: userId,
    });

    failOnError(error, "Failed to consume command use");

    const row = normalizeRow(data as ConsumeRow[] | ConsumeRow | null);

    if (row.status === "unlimited") {
      return { status: "unlimited" };
    }

    if (row.status === "allowed") {
      return {
        status: "allowed",
        limit: row.command_use_limit,
        used: row.used_count,
      };
    }

    if (row.status === "exhausted") {
      return {
        status: "exhausted",
        limit: row.command_use_limit,
        used: row.used_count,
      };
    }

    throw new Error(`Failed to consume command use: unexpected status ${row.status}`);
  },
};
