import { NextResponse } from "next/server";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";

const MAX_WORD_LENGTH = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const word = typeof body?.word === "string" ? body.word.trim() : "";

    if (!word) {
      return NextResponse.json(
        { error: "Provide a word to generate a picture card." },
        { status: 400 }
      );
    }

    if (word.length > MAX_WORD_LENGTH) {
      return NextResponse.json(
        { error: `Word must be ${MAX_WORD_LENGTH} characters or fewer.` },
        { status: 400 }
      );
    }

    if (!hasGeminiApiKey()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured." },
        { status: 503 }
      );
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.picture,
        contents: `Create a clean, simple, high-contrast flat communication picture card icon illustrating the concept "${word}" (Indonesian/English). Use a friendly modern vector style on a solid clean white background with NO text, NO letters, and NO watermarks, so a Deaf person can understand the meaning instantly.`,
        config: {
          responseModalities: ["IMAGE"],
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((p) => p.inlineData?.data);

      if (!imagePart?.inlineData?.data) {
        throw new Error("No image returned from Gemini.");
      }

      const mimeType = imagePart.inlineData.mimeType || "image/png";
      return NextResponse.json({
        word,
        imageDataUrl: `data:${mimeType};base64,${imagePart.inlineData.data}`,
        source: "gemini",
        model: GEMINI_MODELS.picture,
      });
    } catch (geminiErr) {
      const detail =
        geminiErr instanceof Error ? geminiErr.message : "Image generation failed";
      return NextResponse.json(
        { error: "Could not generate picture card.", geminiError: detail },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
