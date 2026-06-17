import { describe, expect, it } from "vitest";
import { memberCanSummon, type Requester } from "./access.js";

const requester = (overrides: Partial<Requester> = {}): Requester => ({
  userId: "u1",
  roleIds: [],
  hasManageGuild: false,
  ...overrides,
});

const empty = { adminsOnly: false, summonRoleIds: [], summonUserIds: [] };

describe("memberCanSummon", () => {
  it("allows everyone when the allow-list is empty", () => {
    expect(memberCanSummon(empty, requester())).toBe(true);
  });

  it("allows members holding an allowed role", () => {
    expect(
      memberCanSummon(
        { adminsOnly: false, summonRoleIds: ["r1"], summonUserIds: [] },
        requester({ roleIds: ["r1", "r2"] }),
      ),
    ).toBe(true);
  });

  it("allows members listed by user id", () => {
    expect(
      memberCanSummon(
        { adminsOnly: false, summonRoleIds: ["r1"], summonUserIds: ["u9"] },
        requester({ userId: "u9" }),
      ),
    ).toBe(true);
  });

  it("allows Manage Server members regardless of the allow-list", () => {
    expect(
      memberCanSummon(
        { adminsOnly: false, summonRoleIds: ["r1"], summonUserIds: [] },
        requester({ hasManageGuild: true }),
      ),
    ).toBe(true);
  });

  it("denies members not listed by role or user without Manage Server", () => {
    expect(
      memberCanSummon(
        { adminsOnly: false, summonRoleIds: ["r1"], summonUserIds: ["u9"] },
        requester({ userId: "u1", roleIds: ["r2"] }),
      ),
    ).toBe(false);
  });

  it("allows only Manage Server members in admins-only mode", () => {
    const lockedDown = { adminsOnly: true, summonRoleIds: ["r1"], summonUserIds: ["u9"] };
    expect(memberCanSummon(lockedDown, requester({ hasManageGuild: true }))).toBe(true);
    // Listed role/user no longer pass while locked down.
    expect(memberCanSummon(lockedDown, requester({ userId: "u9", roleIds: ["r1"] }))).toBe(false);
  });
});
