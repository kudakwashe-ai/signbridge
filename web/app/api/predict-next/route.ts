import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";
import { BISINDO_WORDS, BISINDO_WORD_SET } from "@/lib/words";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawWords = body?.words;

    if (!Array.isArray(rawWords) || rawWords.length === 0 || rawWords.length > 20) {
      return NextResponse.json(
        { error: "Provide 1 to 20 signed words." },
        { status: 400 }
      );
    }

    const words = rawWords
      .filter((w): w is string => typeof w === "string")
      .map((w) => w.trim())
      .filter(Boolean);

    if (!hasGeminiApiKey()) {
      return NextResponse.json({
        nextWords: [],
        predictedSentence: "",
        source: "fallback",
      });
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.text,
        contents: `A Deaf BISINDO signer has signed these words so far: ${words.join(", ")}.
1. Predict the 3 most likely NEXT BISINDO words they might sign next, chosen STRICTLY from the 32-word list.
2. Predict one short natural Indonesian sentence they are likely trying to say.

Allowed 32 words: ${BISINDO_WORDS.join(", ")}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nextWords: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                  enum: [...BISINDO_WORDS],
                },
                description: "Top 3 predicted next BISINDO words from the 32-word list.",
              },
              predictedSentence: {
                type: Type.STRING,
                description: "Short natural Indonesian sentence prediction.",
              },
            },
            required: ["nextWords", "predictedSentence"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}") as {
        nextWords?: string[];
        predictedSentence?: string;
      };

      const safeNext = (parsed.nextWords ?? [])
        .filter((w) => BISINDO_WORD_SET.has(w))
        .slice(0, 3);

      return NextResponse.json({
        nextWords: safeNext,
        predictedSentence: parsed.predictedSentence?.trim() || "",
        source: "gemini",
        model: GEMINI_MODELS.text,
      });
    } catch (err) {
      return NextResponse.json({
        nextWords: [],
        predictedSentence: "",
        source: "fallback",
        geminiError: err instanceof Error ? err.message : "Prediction failed",
      });
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
