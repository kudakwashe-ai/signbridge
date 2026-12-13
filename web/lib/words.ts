export const BISINDO_WORDS = [
  "air",
  "belajar",
  "cari",
  "hari",
  "ingat",
  "lagi",
  "maaf",
  "makan",
  "motor",
  "saya",
  "terima kasih",
  "tuli",
  "apa",
  "siapa",
  "kapan",
  "di mana",
  "mengapa",
  "bagaimana",
  "merah",
  "kuning",
  "hijau",
  "hitam",
  "dengar",
  "berangkat",
  "datang",
  "teman",
  "keluarga",
  "rumah",
  "pagi",
  "siang",
  "sore",
  "malam",
] as const;

export type BisindoWord = (typeof BISINDO_WORDS)[number];

export interface WordGuess {
  word: BisindoWord | string;
  score: number;
}

export type SignerServerMessage =
  | { state: "idle" }
  | { state: "signing" }
  | { state: "result"; guesses: WordGuess[] };

export const BISINDO_WORD_SET = new Set<string>(BISINDO_WORDS);

export const DEMO_SIGN_PRESETS: { label: string; guesses: WordGuess[] }[] = [
  {
    label: "saya",
    guesses: [
      { word: "saya", score: 0.89 },
      { word: "teman", score: 0.07 },
      { word: "keluarga", score: 0.04 },
    ],
  },
  {
    label: "maaf",
    guesses: [
      { word: "maaf", score: 0.82 },
      { word: "terima kasih", score: 0.11 },
      { word: "ingat", score: 0.07 },
    ],
  },
  {
    label: "cari",
    guesses: [
      { word: "cari", score: 0.78 },
      { word: "di mana", score: 0.14 },
      { word: "apa", score: 0.08 },
    ],
  },
  {
    label: "rumah",
    guesses: [
      { word: "rumah", score: 0.85 },
      { word: "keluarga", score: 0.09 },
      { word: "datang", score: 0.06 },
    ],
  },
  {
    label: "terima kasih",
    guesses: [
      { word: "terima kasih", score: 0.91 },
      { word: "maaf", score: 0.06 },
      { word: "pagi", score: 0.03 },
    ],
  },
  {
    label: "air",
    guesses: [
      { word: "air", score: 0.86 },
      { word: "makan", score: 0.09 },
      { word: "lagi", score: 0.05 },
    ],
  },
];

export const DEMO_SPOKEN_SAMPLES = [
  "Maaf, rumah teman saya di mana?",
  "Selamat pagi, saya cari makan dan air.",
  "Terima kasih, kapan keluarga datang?",
  "Saya berangkat naik motor merah sore ini.",
];

/**
 * Maps an Indonesian sentence to exact matches from the 32-word list.
 * Used as a local fallback / demo mapper. Never invents a sign.
 */
export function localMapTextToGlosses(text: string): {
  words: BisindoWord[];
  unmatched: string[];
} {
  const cleaned = text
    .toLowerCase()
    .replace(/[.,!?;:"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return { words: [], unmatched: [] };
  }

  const matched: BisindoWord[] = [];
  const unmatched: string[] = [];

  // Match multi-word glosses first ("terima kasih", "di mana")
  const tokens = cleaned.split(" ");
  let i = 0;
  while (i < tokens.length) {
    const twoWord = i + 1 < tokens.length ? `${tokens[i]} ${tokens[i + 1]}` : "";
    if (twoWord && BISINDO_WORD_SET.has(twoWord)) {
      matched.push(twoWord as BisindoWord);
      i += 2;
      continue;
    }

    const oneWord = tokens[i];
    if (BISINDO_WORD_SET.has(oneWord)) {
      matched.push(oneWord as BisindoWord);
    } else if (oneWord.length > 1) {
      unmatched.push(oneWord);
    }
    i += 1;
  }

  return { words: matched, unmatched };
}

/**
 * Simple deterministic sentence builder for Demo / fallback mode
 * when Gemini is not yet connected.
 */
export function localWordsToSentence(words: string[]): string {
  if (words.length === 0) return "";
  const joined = words.join(" ");
  return joined.charAt(0).toUpperCase() + joined.slice(1) + ".";
}

/**
 * Returns the expected public video path for a BISINDO word.
 */
export function getSignVideoPath(word: string): string {
  return `/signs/${encodeURIComponent(word)}.mp4`;
}
