import { Client, GatewayIntentBits } from "discord.js";

/**
 * Shared Discord gateway client.
 *
 * MessageContent is a privileged intent and must be enabled in the
 * Discord Developer Portal (Bot > Privileged Gateway Intents). Even with
 * hybrid ingestion (fetch-on-demand), reading message text requires it.
 */
export function createDiscordClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
}
