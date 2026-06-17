import { GoogleGenAI } from "@google/genai";
import { config } from "./config.js";

/**
 * Shared Gemini client for summary generation.
 * Model selection and prompt construction live in feature services,
 * not here — this only owns the authenticated client.
 */
export const gemini = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
