import "dotenv/config";
import { REST, Routes } from "discord.js";
import { guildConfigCommand } from "./features/guild-config/command.js";
import { loreCommand } from "./features/lore/command.js";
import { config } from "./lib/config.js";

/**
 * One-off script to register slash commands with Discord.
 *
 * Run with `npm run register`. As feature slices add commands, collect
 * their builders here. With DISCORD_DEV_GUILD_ID set, commands register
 * to that guild instantly (good for dev); without it, they register
 * globally (can take up to ~1h to propagate).
 */
const commands: unknown[] = [
  loreCommand.toJSON(),
  guildConfigCommand.toJSON(),
];

const rest = new REST().setToken(config.DISCORD_TOKEN);

async function main(): Promise<void> {
  const route = config.DISCORD_DEV_GUILD_ID
    ? Routes.applicationGuildCommands(config.DISCORD_APP_ID, config.DISCORD_DEV_GUILD_ID)
    : Routes.applicationCommands(config.DISCORD_APP_ID);

  await rest.put(route, { body: commands });
  console.log(
    `Registered ${commands.length} command(s) ${
      config.DISCORD_DEV_GUILD_ID ? "to dev guild" : "globally"
    }.`,
  );
}

main().catch((err) => {
  console.error("Command registration failed:", err);
  process.exit(1);
});
