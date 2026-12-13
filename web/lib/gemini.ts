import { GoogleGenAI } from "@google/genai";

/**
 * Central configuration for all Gemini model IDs used in SignBridge.
 * Keep ALL model IDs in this file only.
 */
export const GEMINI_MODELS = {
  /** Signed words -> natural Indonesian sentence; Indonesian sentence -> 32-word glosses */
  text: "gemini-3.8-flash",
  /** Live speech-to-text captions in the browser (via short-lived token from /api/token) */
  transcribeLive: "gemini-transcribe-live-1",
  /** Speak the signer's Indonesian sentence aloud */
  tts: "gemini-3.8-flash-lite-tts",
  /** Suggest closest sign for a word not in the 32-word list (speaker must confirm) */
  embedding: "gemini-embedding-2",
  /** Optional English-to-Indonesian live translation toggle */
  liveTranslate: "gemini-4-live-translate",
  /** Picture card for a word with no sign clip */
  picture: "gemini-nano-banana-2.1",
} as const;

export function hasGeminiApiKey(): boolean {
  return Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0
  );
}

/**
 * Server-only Gemini client. NEVER import or call this from browser components.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in .env.local");
  }
  return new GoogleGenAI({ apiKey });
}
