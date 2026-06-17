import "dotenv/config";
import { Events, MessageFlags, type ChatInputCommandInteraction } from "discord.js";
import { handleCatchupCommand } from "./features/catchup/command.js";
import { handleGuildConfigCommand } from "./features/guild-config/command.js";
import { handleHelpCommand } from "./features/help/command.js";
import { pruneStaleCheckpoints } from "./features/privacy/prune.js";
import { handleSummaryCommand } from "./features/summary/command.js";
import { config } from "./lib/config.js";
import { createDiscordClient } from "./lib/discord.js";

const pruneIntervalMs = 6 * 60 * 60 * 1000;

/**
 * Bot entry point: gateway login + interaction router.
 *
 * Feature commands will register themselves here as slices land
 * (src/features/<name>/command.ts). For now this is a minimal,
 * runnable skeleton that logs in and confirms it's online.
 */
const client = createDiscordClient();
type CommandHandler = (interaction: ChatInputCommandInteraction) => Promise<void>;

const commandHandlers = new Map<string, CommandHandler>([
  ["config", handleGuildConfigCommand],
  ["summary", handleSummaryCommand],
  ["what-did-i-miss", handleCatchupCommand],
  ["help", handleHelpCommand],
]);

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  void runPrune();
  setInterval(() => void runPrune(), pruneIntervalMs);
});

async function runPrune(): Promise<void> {
  try {
    const removed = await pruneStaleCheckpoints();
    if (removed > 0) {
      console.log(`Pruned ${removed} stale checkpoint(s) past retention.`);
    }
  } catch (err) {
    console.error("Checkpoint prune failed:", err);
  }
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const handler = commandHandlers.get(interaction.commandName);

  try {
    if (handler) {
      await handler(interaction);
      return;
    }

    await interaction.reply({
      content: "This command isn't wired up yet.",
      flags: MessageFlags.Ephemeral,
    });
  } catch (err) {
    console.error("Failed to handle interaction:", err);
  }
});

void client.login(config.DISCORD_TOKEN);
