import { NextResponse } from "next/server";
import { GEMINI_MODELS, getGeminiClient, hasGeminiApiKey } from "@/lib/gemini";

const MAX_SENTENCE_LENGTH = 300;

/**
 * Wraps raw 16-bit mono PCM bytes (e.g. audio/L16;rate=24000) in a standard
 * 44-byte RIFF/WAV header so HTML5 <audio> can play it directly in any browser.
 */
function pcmToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const sentence =
      typeof body?.sentence === "string" ? body.sentence.trim() : "";

    if (!sentence) {
      return NextResponse.json(
        { error: "Provide a sentence to speak." },
        { status: 400 }
      );
    }

    if (sentence.length > MAX_SENTENCE_LENGTH) {
      return NextResponse.json(
        { error: `Sentence must be ${MAX_SENTENCE_LENGTH} characters or fewer.` },
        { status: 400 }
      );
    }

    if (!hasGeminiApiKey()) {
      return NextResponse.json(
        { fallback: true, error: "GEMINI_API_KEY is not configured." },
        { status: 200 }
      );
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODELS.tts,
        contents: `Speak this Indonesian sentence clearly, warmly, and naturally: "${sentence}"`,
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Kore",
              },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (p) => p.inlineData && p.inlineData.data
      );

      if (!audioPart?.inlineData?.data) {
        throw new Error("No audio returned from Gemini TTS.");
      }

      const rawMime = audioPart.inlineData.mimeType || "audio/L16;rate=24000";
      let audioBuf: Buffer = Buffer.from(audioPart.inlineData.data, "base64");
      let outMime = rawMime;

      if (rawMime.toLowerCase().includes("l16") || rawMime.toLowerCase().includes("pcm")) {
        const rateMatch = rawMime.match(/rate=(\d+)/i);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        audioBuf = pcmToWav(audioBuf, sampleRate, 1);
        outMime = "audio/wav";
      }

      return NextResponse.json({
        audioDataUrl: `data:${outMime};base64,${audioBuf.toString("base64")}`,
        source: "gemini",
        model: GEMINI_MODELS.tts,
      });
    } catch (geminiErr) {
      const detail =
        geminiErr instanceof Error ? geminiErr.message : "Gemini TTS failed";
      return NextResponse.json({
        fallback: true,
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
