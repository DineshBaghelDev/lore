import { describe, expect, it, vi } from "vitest";
import { pruneStaleCheckpoints, type PruneRepo } from "./prune.js";

// The real pruneRepo pulls in the Supabase client (and env validation); the
// tests inject a stub repo, so stub the db module to keep imports side-effect free.
vi.mock("../../lib/db.js", () => ({ db: {} }));

describe("pruneStaleCheckpoints", () => {
  it("prunes each guild's checkpoints using its own retention window", async () => {
    const now = new Date("2026-06-17T12:00:00.000Z");
    const deleteCheckpointsOlderThan = vi.fn(async () => 2);
    const repo: PruneRepo = {
      listGuildRetentions: vi.fn(async () => [
        { guildId: "g1", retentionDays: 7 },
        { guildId: "g2", retentionDays: 30 },
      ]),
      deleteCheckpointsOlderThan,
    };

    await expect(pruneStaleCheckpoints(repo, now)).resolves.toBe(4);

    expect(deleteCheckpointsOlderThan).toHaveBeenNthCalledWith(
      1,
      "g1",
      new Date("2026-06-10T12:00:00.000Z"),
    );
    expect(deleteCheckpointsOlderThan).toHaveBeenNthCalledWith(
      2,
      "g2",
      new Date("2026-05-18T12:00:00.000Z"),
    );
  });

  it("returns zero when there are no guilds", async () => {
    const repo: PruneRepo = {
      listGuildRetentions: vi.fn(async () => []),
      deleteCheckpointsOlderThan: vi.fn(async () => 0),
    };

    await expect(pruneStaleCheckpoints(repo)).resolves.toBe(0);
    expect(repo.deleteCheckpointsOlderThan).not.toHaveBeenCalled();
  });
});
