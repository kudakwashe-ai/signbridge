import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";
import { localWordsToSentence } from "@/lib/words";

const MAX_WORDS = 20;
const MAX_WORD_LENGTH = 40;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawWords = body?.words;

    if (!Array.isArray(rawWords) || rawWords.length === 0) {
      return NextResponse.json(
        { error: "Provide a non-empty array of signed words." },
        { status: 400 }
      );
    }

    if (rawWords.length > MAX_WORDS) {
      return NextResponse.json(
        { error: `Maximum ${MAX_WORDS} words per sentence.` },
        { status: 400 }
      );
    }

    const words = rawWords
      .filter((w): w is string => typeof w === "string")
      .map((w) => w.trim())
      .filter((w) => w.length > 0 && w.length <= MAX_WORD_LENGTH);

    if (words.length === 0) {
      return NextResponse.json(
        { error: "No valid words provided." },
        { status: 400 }
      );
    }

    if (!hasGeminiApiKey()) {
      return NextResponse.json({
        sentence: localWordsToSentence(words),
        source: "fallback",
      });
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.text,
        contents: `You are helping a Deaf BISINDO signer communicate with a hearing Indonesian speaker.
Convert these isolated BISINDO sign glosses into one short, natural, polite Indonesian sentence.
Preserve the exact meaning without adding new facts or guessing unstated details.

Signed words: ${words.join(", ")}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sentence: {
                type: Type.STRING,
                description: "A single natural, polite Indonesian sentence.",
              },
            },
            required: ["sentence"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}") as { sentence?: string };
      const sentence = parsed.sentence?.trim();
      if (!sentence) {
        throw new Error("Empty sentence returned from Gemini.");
      }

      return NextResponse.json({
        sentence,
        source: "gemini",
        model: GEMINI_MODELS.text,
      });
    } catch (geminiErr) {
      const detail =
        geminiErr instanceof Error ? geminiErr.message : "Gemini request failed";
      // Fallback: show plain words and let the user retry
      return NextResponse.json({
        sentence: localWordsToSentence(words),
        source: "fallback",
        geminiError: detail,
      });
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
