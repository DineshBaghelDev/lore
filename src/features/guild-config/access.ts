import { PermissionFlagsBits, type ChatInputCommandInteraction } from "discord.js";

/**
 * Guild-level settings that gate summary requests, read at summary time.
 * Shared by the summary and catch-up slices so both honor the same access
 * and anonymization rules.
 */
export type GuildSettings = {
  summonRoleId: string | null;
  anonymize: boolean;
};

/** The invoking member, reduced to what the summon gate needs. */
export type Requester = {
  roleIds: string[];
  hasManageGuild: boolean;
};

/**
 * Decide whether a member may request summaries. No configured role means
 * everyone may summon; otherwise the member needs that role or Manage Server.
 */
export function memberCanSummon(summonRoleId: string | null, requester: Requester): boolean {
  if (summonRoleId === null) {
    return true;
  }

  if (requester.hasManageGuild) {
    return true;
  }

  return requester.roleIds.includes(summonRoleId);
}

/** Extract the summon-gate inputs from a slash-command interaction. */
export function getRequester(interaction: ChatInputCommandInteraction): Requester {
  return {
    roleIds: getMemberRoleIds(interaction),
    hasManageGuild: interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false,
  };
}

function getMemberRoleIds(interaction: ChatInputCommandInteraction): string[] {
  const roles = interaction.member?.roles;

  if (!roles) {
    return [];
  }

  // APIInteractionGuildMember exposes a plain string[]; the cached GuildMember
  // exposes a role manager keyed by role id.
  if (Array.isArray(roles)) {
    return roles;
  }

  return [...roles.cache.keys()];
}
