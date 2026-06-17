import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";

/**
 * Supabase client (service role — server-side only, bypasses RLS).
 * Stores metadata only: guild/channel config, user checkpoints, cached
 * summaries under retention. Never persist raw message content here.
 */
export const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});
