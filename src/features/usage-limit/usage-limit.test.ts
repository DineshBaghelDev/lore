import { describe, expect, it, vi } from "vitest";
import { createUsageLimitService } from "./service.js";
import type { UsageLimitRepo } from "./repo.js";

vi.mock("../../lib/db.js", () => ({ db: {} }));

describe("usage limit service", () => {
  it("delegates command-use consumption to the repo", async () => {
    const repo: UsageLimitRepo = {
      consumeCommandUse: vi.fn(async () => ({ status: "allowed" as const, limit: 3, used: 1 })),
    };
    const service = createUsageLimitService(repo);

    await expect(service.consumeCommandUse("guild-1", "user-9")).resolves.toEqual({
      status: "allowed",
      limit: 3,
      used: 1,
    });
    expect(repo.consumeCommandUse).toHaveBeenCalledWith("guild-1", "user-9");
  });
});
