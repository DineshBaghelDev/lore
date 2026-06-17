import { z } from "zod";

/**
 * Loads and validates environment variables once at startup.
 * Fail fast: a missing/invalid var crashes here, not deep in a handler.
 * Never log the parsed values — reference names only.
 */
const schema = z.object({
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_APP_ID: z.string().min(1),
  DISCORD_DEV_GUILD_ID: z.string().optional(),
  GEMINI_API_KEY: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_KEY: z.string().min(1),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Invalid or missing environment variables: ${missing}`);
}

export const config = parsed.data;
export type Config = z.infer<typeof schema>;
