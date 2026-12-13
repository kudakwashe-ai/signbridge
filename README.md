# SignBridge — Two-Way BISINDO Communication Platform

A real-time two-way communication platform connecting **Deaf BISINDO (Indonesian Sign Language) signers** and **hearing speakers** (including cross-language English ↔ Indonesian support).

> **Important limitation:** This MVP supports **32 isolated BISINDO words** (one sign at a time, not continuous sign language). It is **not a replacement for a certified interpreter**, especially for medical or legal decisions.

---

## Architecture

1. **Custom Trained BISINDO Sign Recognition (`bisindo.onnx` / `bisindo.pt`):**
   - 2-layer Bidirectional GRU trained on **WL-BISINDO** (1,600 videos, 32 words, 5 signers, Banten variety) using 266 MediaPipe Hand + Upper-Body landmark features over 32 frames.
   - **Measured Unseen-Signer Accuracy (`colab/scores.json`):**
     - **Mean Top-1:** `85.3%`
     - **Mean Top-3:** `91.5%`
   - Real-time computer vision server in `ml/server.py` (FastAPI + OpenCV + MediaPipe Tasks + ONNX Runtime) and browser engine in `web/lib/bisindoEngine.ts`.

2. **Google Gemini APIs (`web/lib/gemini.ts`):**
   - `gemini-3.8-flash` — Converts signed BISINDO words into natural Indonesian sentences (`/api/sentence`), maps Indonesian or English (`EN → ID`) speech/text strictly to the 32-word schema without inventing signs (`/api/glosses`), and predicts likely next words (`/api/predict-next`).
   - `gemini-3.8-flash-lite-tts` — Speaks the signer's Indonesian sentence aloud (`/api/speak`).
   - `gemini-embedding-2` — Suggests the closest existing sign for out-of-vocabulary words with explicit speaker confirmation (`/api/suggest`).
   - `gemini-nano-banana-2.1` — Visual picture cards for words with no sign clip (`/api/picture`).

3. **Multi-User Calling & Sync (`web/prisma/schema.prisma`):**
   - Distinct user accounts (`Deaf / Signer` and `Hearing`), live online People Directory, direct calling with incoming call ringing, Zoom-style invite links, and real-time two-way synced conversation with an animated Sign Avatar.

---

## Quick Start

### 1. Web App (`signbridge/web`)
```bash
cd web
cp .env.local.example .env.local
# Add your GEMINI_API_KEY in .env.local (never commit .env.local)
npm install
npx prisma db push
npm run dev
```
Open `http://localhost:3000`.

### 2. Python CV Sign Server (`signbridge/ml`)
```bash
cd ml
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8000
```

---

## Privacy & Attribution

- **Privacy:** Camera frames stay local and are never saved. In Live mode, microphone audio and text are sent to Google (Gemini API).
- **Dataset Attribution:** Trained on **WL-BISINDO** licensed under **CC BY-NC 4.0** (non-commercial only). Credit: **Kindy, Leonali, and Lucky** (`https://github.com/AceKinnn/WL-BISINDO`).
