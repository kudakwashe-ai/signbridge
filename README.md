# SignBridge

**Two-way real-time communication between Deaf, hard-of-hearing, and non-speaking (mute / speech-impaired) BISINDO signers and hearing/speaking users—powered by a custom-trained BISINDO vision model and Google Gemini.**

> **Honest Scope & Safety Notice:** This MVP supports **32 isolated BISINDO words** (one sign at a time, not continuous sign language). It is **not a replacement for a certified BISINDO interpreter**, especially for medical or legal decisions. **SignBridge never invents a sign**—any word without a sign in the 32-word vocabulary is clearly displayed as text.

---

## App Previews

### 1. Live Two-Way Conversation (Signer View & Hearing Speaker View)
| Deaf / Non-Speaking Signer View (Sign Avatar + Open Sign Camera) | Hearing / Speaking User View (Large Text + Voice & Chat) |
| :---: | :---: |
| ![Live Conversation - Signer View](docs/screenshots/06-live-call-signer.jpg) | ![Live Conversation - Speaker View](docs/screenshots/07-live-call-speaker.jpg) |

### 2. Multi-User Sign Up, People Directory & Instant Call Ringing
| Sign Up & Role Selection | People Directory & Direct Calling | Incoming Call Ringing |
| :---: | :---: | :---: |
| ![SignBridge Sign Up](docs/screenshots/01-signup.png) | ![People on SignBridge](docs/screenshots/02-people-directory.jpg) | ![Incoming Call Modal](docs/screenshots/03-incoming-call.jpg) |

### 3. Direct Chat Rooms (High-Contrast Light & Dark Mode)
| Light Mode Direct Chat | Dark Mode Direct Chat |
| :---: | :---: |
| ![Direct Chat Light Mode](docs/screenshots/05-direct-chat-light.jpg) | ![Direct Chat Dark Mode](docs/screenshots/04-direct-chat-dark.png) |

---

## The Problem

Most hearing and speaking people—including classmates, university staff, and front-desk personnel—cannot sign, and certified BISINDO interpreters are rarely available on demand. People who are **Deaf, hard-of-hearing, or non-speaking (mute / speech-impaired)** face daily barriers in two-way communication. Existing tools are usually one-way (either sign-to-text *or* speech-to-captions), leaving users unable to have a natural back-and-forth conversation across campuses, languages, and regions.

## What SignBridge Does

SignBridge is a **multi-user two-way video & chat communication platform** where **Deaf, hard-of-hearing, and non-speaking (mute) BISINDO signers** and hearing speakers (including English-speaking international peers) create distinct accounts, see who is online, call each other with live ringing, and converse smoothly in real time:

1. **Deaf Signer → Hearing Speaker (Live Computer Vision + Gemini Language & Voice)**
   - The Deaf signer opens their camera and raises their hands—no button needed.
   - A local Python Computer Vision server (**OpenCV + MediaPipe Tasks + custom `bisindo.onnx`**) tracks both hands and upper body in real time, draws a live hand skeleton, automatically detects sign start/end, and returns the **Top 3 BISINDO word matches**.
   - **Google Gemini (`gemini-3.8-flash`)** turns the signed words into a natural, polite Indonesian sentence (and predicts the 3 most likely next words as the signer signs).
   - **Google Gemini TTS (`gemini-3.8-flash-lite-tts`)** reads the sentence aloud to the hearing person while displaying it in extra-large text and the synced side chat.

2. **Hearing Speaker → Deaf Signer (Speech/Text + Translation + Animated Sign Avatar)**
   - The hearing person holds the mic button to speak (or types) in **Indonesian** or **English (`EN → ID` toggle)**.
   - **Google Gemini (`gemini-3.8-flash`)** translates English to Indonesian if enabled and maps the sentence using a **strict JSON `responseSchema` enum** locked to the 32 BISINDO words.
   - Out-of-vocabulary words are never faked—they are shown as text, with optional **semantic closest-sign suggestions (`gemini-embedding-2`)** requiring explicit speaker confirmation and a **visual picture card route (`gemini-nano-banana-2.1`)**.
   - The Deaf person's **animated Male/Female Sign Avatar** immediately performs the gestures in sequence with the **full caption always visible**.

3. **Connected Multi-User Platform (Prisma + SQLite)**
   - Distinct `@username` Sign Up / Log In (`Deaf / Signer` and `Hearing` roles) with scrypt-hashed passwords.
   - Live **People Directory** with online presence dots, 1-click **Call** with instant ringing (`Accept` / `Decline`), and Zoom-style **Invite Links** (`/?room=SB-XXXX`).
   - Real-time cross-browser / cross-device conversation sync.

---

## System Architecture

```mermaid
flowchart LR
    subgraph CV["1. Local Python CV Server (:8000)"]
        WS["WebSocket /live\nStart/End Hand Detector"] --> MP["MediaPipe Tasks\nHands + Upper Body\n(266 features/frame)"]
        MP --> ONNX["Custom Trained BiGRU\nbisindo.onnx\n32 frames → Top 3 words"]
    end

    subgraph WEB["2. Next.js Web App + Prisma SQLite (:3000)"]
        UI["Browser UI\nLive Call · Sign Avatar · Side Chat\nPeople Directory · Accessibility"]
        DB["Prisma + SQLite\nUsers · Rooms · Participants · Messages"]
        API["Next.js Server API Routes\n(GEMINI_API_KEY in .env.local only)"]
    end

    subgraph GEMINI["3. Google Gemini APIs"]
        G1["gemini-3.8-flash\nSentence · 32-Word Schema\nEN→ID Translate · Next-Word"]
        G2["gemini-3.8-flash-lite-tts\nIndonesian Voice Audio"]
        G3["gemini-embedding-2\nClosest-Sign Suggestion"]
        G4["gemini-nano-banana-2.1\nPicture Card (No-Sign Words)"]
    end

    UI -- "640x480 un-mirrored JPEG\n(1 frame at a time)" --> WS
    ONNX -- "{state, landmarks, top 3}" --> UI
    UI <--> DB
    UI -- "HTTPS" --> API
    API --> G1
    API --> G2
    API --> G3
    API --> G4
```

---

## Google Gemini APIs Used (`web/lib/gemini.ts`)

All Gemini model IDs are centralized in `web/lib/gemini.ts` and called strictly from server-side Next.js API routes (never exposing `GEMINI_API_KEY` to the browser).

| # | Model ID | Purpose | API Route | Status |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `gemini-3.8-flash` | Signed BISINDO words → natural Indonesian sentence | `POST /api/sentence` | Live & verified |
| 2 | `gemini-3.8-flash` | Indonesian or English (`EN → ID`) → strict 32-word JSON schema | `POST /api/glosses` | Live & verified |
| 3 | `gemini-3.8-flash` | Live next-word & sentence prediction while signing | `POST /api/predict-next` | Live & verified |
| 4 | `gemini-3.8-flash-lite-tts` | Speak the signer's Indonesian sentence as playable WAV audio | `POST /api/speak` | Live & verified (with browser TTS fallback) |
| 5 | `gemini-embedding-2` | Semantic closest-sign suggestion for unmatched words (speaker confirms) | `POST /api/suggest` | Live & verified |
| 6 | `gemini-nano-banana-2.1` | Visual picture card for a word with no sign clip | `POST /api/picture` | Wired (requires billing/quota above Free Tier `limit: 0`) |

---

## Custom BISINDO Model & Unseen-Signer Accuracy

Rather than sending raw webcam video to an LLM, we trained a **2-layer Bidirectional GRU** (`colab/bisindo (1).py`) on **WL-BISINDO** (1,600 videos, 32 words, 5 signers, Banten variety) using 266 normalized hand-shape, hand-placement, and upper-body features per frame, exported to `bisindo.onnx` (`1.49 MB`).

**Measured Leave-One-Signer-Out Accuracy (`colab/scores.json` — unseen signers only, never training accuracy):**

| Held-Out Unseen Signer | Clips | Top-1 Accuracy | Top-3 Accuracy |
| :---: | :---: | :---: | :---: |
| Signer 0 | 120 | 86.7% | 95.8% |
| Signer 1 | 420 | 98.3% | 99.8% |
| Signer 2 | 420 | 96.4% | **100.0%** |
| Signer 3 | 320 | 60.6% | 69.4% |
| Signer 4 | 320 | 84.4% | 92.5% |
| **Mean (5 Unseen Signers)** | **1,600** | **85.3%** | **91.5%** |

### Supported 32 BISINDO Words
`air`, `belajar`, `cari`, `hari`, `ingat`, `lagi`, `maaf`, `makan`, `motor`, `saya`, `terima kasih`, `tuli`, `apa`, `siapa`, `kapan`, `di mana`, `mengapa`, `bagaimana`, `merah`, `kuning`, `hijau`, `hitam`, `dengar`, `berangkat`, `datang`, `teman`, `keluarga`, `rumah`, `pagi`, `siang`, `sore`, `malam`

---

## Quick Start (Local Demo)

### 1. Start the Python BISINDO CV Server (`ml/`)
```bash
cd ml
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8000
```
Verify at `http://localhost:8000/health` → `{"ok": true, "model": "bisindo.onnx", "words": 32}`.

### 2. Start the Next.js Web App (`web/`)
```bash
cd web
cp .env.local.example .env.local
# Add your GEMINI_API_KEY in .env.local (never commit .env.local)
npm install
npx prisma db push
npm run dev
```
Open `http://localhost:3000`.

### 3. Demo with Two Users (2 Tabs or 2 Browsers)
1. **Browser 1:** Sign up as a **Deaf / Signer** (e.g. `@budi`).
2. **Browser 2:** Sign up as a **Hearing** speaker (e.g. `@sarah`).
3. Click **Call People** → click **Call** next to the other user → click **Accept** on the incoming call modal.
4. **Hearing side:** Hold **Hold to Speak Audio** or type a message (toggle `EN → ID` for English) → watch the Deaf user's **Sign Avatar** animate the gestures live.
5. **Deaf side:** Click **Open Sign Camera**, raise your hands (green skeleton = signing), make a BISINDO sign, lower your hands → Gemini auto-translates your signs into an Indonesian sentence → click **Send** to send large text & Gemini voice to the Hearing side.

---

## Deploying to Google Cloud Run

A production `web/Dockerfile` and `web/.dockerignore` are included:

```bash
cd web
gcloud run deploy signbridge \
  --source . \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --max-instances=1 \
  --memory 1Gi \
  --set-env-vars "GEMINI_API_KEY=YOUR_KEY,DATABASE_URL=file:./dev.db"
```

---

## Privacy & Dataset Attribution

- **Privacy:** Camera frames go only to your local sign server and are **never saved**. In Live mode, microphone audio and text are sent to Google (Gemini API).
- **Dataset Attribution:** Trained on **WL-BISINDO** (1,600 videos, 32 words, 5 signers, Banten variety), licensed under **CC BY-NC 4.0** (non-commercial only). Credit: **Kindy, Leonali, and Lucky** (`https://github.com/AceKinnn/WL-BISINDO`).
