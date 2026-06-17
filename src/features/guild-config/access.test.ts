import { describe, expect, it } from "vitest";
import { memberCanSummon } from "./access.js";

describe("memberCanSummon", () => {
  it("allows everyone when no role is configured", () => {
    expect(memberCanSummon(null, { roleIds: [], hasManageGuild: false })).toBe(true);
  });

  it("allows members holding the configured role", () => {
    expect(memberCanSummon("r1", { roleIds: ["r1", "r2"], hasManageGuild: false })).toBe(true);
  });

  it("allows Manage Server members regardless of role", () => {
    expect(memberCanSummon("r1", { roleIds: [], hasManageGuild: true })).toBe(true);
  });

  it("denies members without the role or Manage Server", () => {
    expect(memberCanSummon("r1", { roleIds: ["r2"], hasManageGuild: false })).toBe(false);
  });
});
