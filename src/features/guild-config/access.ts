import { PermissionFlagsBits, type ChatInputCommandInteraction } from "discord.js";

/**
 * Guild-level settings that gate summary requests, read at summary time.
 * Shared by the summary and catch-up slices so both honor the same access
 * and anonymization rules.
 */
export type GuildSettings = {
  adminsOnly: boolean;
  summonRoleIds: string[];
  summonUserIds: string[];
  anonymize: boolean;
  summaryMaxHours: number;
};

/** The invoking member, reduced to what the summon gate needs. */
export type Requester = {
  userId: string;
  roleIds: string[];
  hasManageGuild: boolean;
};

/**
 * Decide whether a member may request summaries. In admins-only mode only Manage
 * Server members may summon. Otherwise an empty allow-list (no roles and no users
 * configured) means everyone may summon; with a non-empty list the member must be
 * listed by user id, hold a listed role, or have Manage Server.
 */
export function memberCanSummon(
  settings: Pick<GuildSettings, "adminsOnly" | "summonRoleIds" | "summonUserIds">,
  requester: Requester,
): boolean {
  const { adminsOnly, summonRoleIds, summonUserIds } = settings;

  if (adminsOnly) {
    return requester.hasManageGuild;
  }

  if (summonRoleIds.length === 0 && summonUserIds.length === 0) {
    return true;
  }

  if (requester.hasManageGuild) {
    return true;
  }

  if (summonUserIds.includes(requester.userId)) {
    return true;
  }

  return requester.roleIds.some((roleId) => summonRoleIds.includes(roleId));
}

/** Extract the summon-gate inputs from a slash-command interaction. */
export function getRequester(interaction: ChatInputCommandInteraction): Requester {
  return {
    userId: interaction.user.id,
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
