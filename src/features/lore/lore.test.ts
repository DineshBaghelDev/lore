import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { handleSummaryCommand, handleCatchupCommand, handleHelpCommand } = vi.hoisted(() => ({
  handleSummaryCommand: vi.fn(async () => undefined),
  handleCatchupCommand: vi.fn(async () => undefined),
  handleHelpCommand: vi.fn(async () => undefined),
}));

vi.mock("../summary/command.js", () => ({
  handleSummaryCommand,
  buildSummarySubcommand: (sub: SlashCommandSubcommandBuilder) =>
    sub.setName("summary").setDescription("summary"),
}));
vi.mock("../catchup/command.js", () => ({
  handleCatchupCommand,
  buildCatchupSubcommand: (sub: SlashCommandSubcommandBuilder) =>
    sub.setName("catch-up").setDescription("catch up"),
}));
vi.mock("../help/command.js", () => ({
  handleHelpCommand,
  buildHelpSubcommand: (sub: SlashCommandSubcommandBuilder) =>
    sub.setName("help").setDescription("help"),
}));

const { handleLoreCommand, loreCommand } = await import("./command.js");

function interactionFor(subcommand: string): ChatInputCommandInteraction {
  return {
    options: { getSubcommand: () => subcommand },
  } as unknown as ChatInputCommandInteraction;
}

describe("handleLoreCommand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes each subcommand to its feature handler", async () => {
    await handleLoreCommand(interactionFor("summary"));
    expect(handleSummaryCommand).toHaveBeenCalledTimes(1);
    expect(handleCatchupCommand).not.toHaveBeenCalled();
    expect(handleHelpCommand).not.toHaveBeenCalled();

    await handleLoreCommand(interactionFor("catch-up"));
    expect(handleCatchupCommand).toHaveBeenCalledTimes(1);

    await handleLoreCommand(interactionFor("help"));
    expect(handleHelpCommand).toHaveBeenCalledTimes(1);
  });

  it("registers the three subcommands under the /lore base", () => {
    const json = loreCommand.toJSON();

    expect(json.name).toBe("lore");
    expect(json.options?.map((option) => option.name)).toEqual(["summary", "catch-up", "help"]);
  });
});
