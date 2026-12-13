import { NextResponse } from "next/server";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";
import { BISINDO_WORDS } from "@/lib/words";

const MAX_WORD_LENGTH = 60;
const MIN_SIMILARITY = 0.52;

// In-memory cache of the 32 BISINDO word embeddings for fast suggestions
let cachedWordVectors: number[][] | null = null;

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const word = typeof body?.word === "string" ? body.word.trim() : "";

    if (!word) {
      return NextResponse.json(
        { error: "Provide an unmatched word to suggest a closest sign." },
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
      return NextResponse.json({ gloss: null, score: 0, source: "fallback" });
    }

    try {
      const ai = getGeminiClient();

      // Embed the 32 BISINDO words once and cache on server
      if (!cachedWordVectors) {
        const vectors: number[][] = [];
        const batchSize = 8;
        for (let i = 0; i < BISINDO_WORDS.length; i += batchSize) {
          const slice = BISINDO_WORDS.slice(i, i + batchSize);
          const results = await Promise.all(
            slice.map((w) =>
              ai.models.embedContent({
                model: GEMINI_MODELS.embedding,
                contents: w,
              })
            )
          );
          for (const res of results) {
            const vals = res.embeddings?.[0]?.values;
            if (!vals || vals.length === 0) {
              throw new Error("Missing embedding vector for BISINDO word.");
            }
            vectors.push(vals);
          }
        }
        cachedWordVectors = vectors;
      }

      if (!cachedWordVectors) {
        throw new Error("Could not build 32-word embedding index.");
      }

      const queryRes = await ai.models.embedContent({
        model: GEMINI_MODELS.embedding,
        contents: word,
      });
      const queryVec = queryRes.embeddings?.[0]?.values;
      if (!queryVec || queryVec.length === 0) {
        throw new Error("Empty embedding returned for query word.");
      }

      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < cachedWordVectors.length; i += 1) {
        const sim = cosineSimilarity(queryVec, cachedWordVectors[i]);
        if (sim > bestScore) {
          bestScore = sim;
          bestIdx = i;
        }
      }

      if (bestIdx === -1 || bestScore < MIN_SIMILARITY) {
        return NextResponse.json({
          gloss: null,
          score: Number(Math.max(0, bestScore).toFixed(3)),
          source: "gemini",
          model: GEMINI_MODELS.embedding,
        });
      }

      return NextResponse.json({
        gloss: BISINDO_WORDS[bestIdx],
        score: Number(bestScore.toFixed(3)),
        source: "gemini",
        model: GEMINI_MODELS.embedding,
      });
    } catch (geminiErr) {
      const detail =
        geminiErr instanceof Error ? geminiErr.message : "Embedding failed";
      return NextResponse.json({
        gloss: null,
        score: 0,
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
