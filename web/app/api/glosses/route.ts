import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";
import {
  BISINDO_WORDS,
  BISINDO_WORD_SET,
  localMapTextToGlosses,
} from "@/lib/words";

const MAX_TEXT_LENGTH = 300;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const translateFromEnglish = Boolean(body?.translateFromEnglish);

    if (!text) {
      return NextResponse.json(
        { error: "Provide spoken caption text." },
        { status: 400 }
      );
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { error: `Text must be ${MAX_TEXT_LENGTH} characters or fewer.` },
        { status: 400 }
      );
    }

    if (!hasGeminiApiKey()) {
      return NextResponse.json({
        ...localMapTextToGlosses(text),
        translatedText: text,
        source: "fallback",
      });
    }

    try {
      const ai = getGeminiClient();
      const prompt = translateFromEnglish
        ? `First translate this English sentence into natural, polite Indonesian ("translatedText").
Then map the Indonesian meaning to a sequence of BISINDO sign glosses using ONLY words from the allowed 32-word list.
Never invent a sign. Any meaningful words that do not have an exact match in the 32-word list must be placed in "unmatched" so they are shown as text.

Allowed 32 words: ${BISINDO_WORDS.join(", ")}

English sentence: "${text}"`
        : `Map the following Indonesian sentence to a sequence of BISINDO sign glosses using ONLY words from the allowed 32-word list.
Keep "translatedText" equal to the original Indonesian sentence.
Never invent a sign. Any meaningful words that do not have an exact match in the 32-word list must be placed in "unmatched" so they are shown as text.

Allowed 32 words: ${BISINDO_WORDS.join(", ")}

Spoken sentence: "${text}"`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.text,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedText: {
                type: Type.STRING,
                description: "Natural Indonesian sentence.",
              },
              words: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                  enum: [...BISINDO_WORDS],
                },
                description:
                  "Ordered BISINDO glosses strictly from the 32-word list.",
              },
              unmatched: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "Meaningful words from the sentence that have no sign in the 32-word list.",
              },
            },
            required: ["translatedText", "words", "unmatched"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}") as {
        translatedText?: string;
        words?: string[];
        unmatched?: string[];
      };

      const safeWords = (parsed.words ?? []).filter((w) =>
        BISINDO_WORD_SET.has(w)
      );
      const safeUnmatched = (parsed.unmatched ?? [])
        .filter((w): w is string => typeof w === "string" && w.trim().length > 0)
        .map((w) => w.trim());

      return NextResponse.json({
        translatedText: parsed.translatedText?.trim() || text,
        words: safeWords,
        unmatched: safeUnmatched,
        source: "gemini",
        model: GEMINI_MODELS.text,
      });
    } catch (geminiErr) {
      const detail =
        geminiErr instanceof Error ? geminiErr.message : "Gemini request failed";
      const fallback = localMapTextToGlosses(text);
      return NextResponse.json({
        ...fallback,
        translatedText: text,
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
