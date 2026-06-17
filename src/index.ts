import "dotenv/config";
import { Events } from "discord.js";
import { config } from "./lib/config.js";
import { createDiscordClient } from "./lib/discord.js";

/**
 * Bot entry point: gateway login + interaction router.
 *
 * Feature commands will register themselves here as slices land
 * (src/features/<name>/command.ts). For now this is a minimal,
 * runnable skeleton that logs in and confirms it's online.
 */
const client = createDiscordClient();

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // Slice handlers will be dispatched here by command name.
  // Catch-all so an unrouted command never crashes the worker.
  try {
    await interaction.reply({
      content: "This command isn't wired up yet.",
      ephemeral: true,
    });
  } catch (err) {
    console.error("Failed to handle interaction:", err);
  }
});

void client.login(config.DISCORD_TOKEN);
