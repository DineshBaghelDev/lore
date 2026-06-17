import { db } from "../../lib/db.js";

/**
 * Retention sweep for the privacy slice. The bot stores no message content;
 * the only metadata under retention is per-user catch-up checkpoints, pruned
 * after each guild's configured `retention_days`.
 */
export interface PruneRepo {
  listGuildRetentions(): Promise<{ guildId: string; retentionDays: number }[]>;
  deleteCheckpointsOlderThan(guildId: string, cutoff: Date): Promise<number>;
}

function failOnError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`${action}: ${error.message}`);
  }
}

export const pruneRepo: PruneRepo = {
  async listGuildRetentions() {
    const { data, error } = await db.from("guilds").select("id, retention_days");

    failOnError(error, "Failed to list guild retentions");

    return (data ?? []).map((row) => ({
      guildId: row.id,
      retentionDays: row.retention_days ?? 7,
    }));
  },

  async deleteCheckpointsOlderThan(guildId, cutoff) {
    const { data, error } = await db
      .from("user_checkpoints")
      .delete()
      .eq("guild_id", guildId)
      .lt("updated_at", cutoff.toISOString())
      .select("user_id");

    failOnError(error, "Failed to prune stale checkpoints");

    return data?.length ?? 0;
  },
};

/** Prune stale checkpoints for every guild. Returns the number of rows removed. */
export async function pruneStaleCheckpoints(
  repo: PruneRepo = pruneRepo,
  now: Date = new Date(),
): Promise<number> {
  const guilds = await repo.listGuildRetentions();
  let removed = 0;

  for (const guild of guilds) {
    const cutoff = new Date(now.getTime() - guild.retentionDays * 24 * 60 * 60 * 1000);
    removed += await repo.deleteCheckpointsOlderThan(guild.guildId, cutoff);
  }

  return removed;
}
