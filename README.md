# Arogya Voice

> **Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough.**

A voice-first, bilingual (**English & Telugu**) public health education and government health scheme navigator strictly grounded in **15 reviewed official documents (56 indexed sections)** from WHO, PAHO, NHA, MoHFW, NDMA, MWCD, NCDC, and NIMHANS.

---

## Why Arogya Voice?

When families search for health guidance online—often by voice and in a regional language—general-purpose chatbots fluently mix verified advice with unverified home remedies, guess diagnoses or tablet dosages, and bury emergency warning signs inside long replies.

Arogya Voice flips the default from *"always generate an answer"* to **"verify the evidence first, or step back safely."** Even with no external LLM API key configured, triage routing, clinical abstention, retrieval, and cited responses continue to work deterministically from the reviewed corpus.

---

## Safety Pipeline

Every message passes through deterministic gateways **before** any language model is called:

```text
[User Voice / Text]
        │
        ├── Gate 0: Conversational Intent ──> Greetings / app help / covered topics (no RAG or LLM)
        ├── Gate 1A: Mental Health Crisis ──> Tele-MANAS (14416 / 1800-891-4416) & 112 [LLM bypassed]
        ├── Gate 1B: Acute Red Flags      ──> Ambulance / Emergency (108 / 112) [LLM bypassed]
        ├── Gate 2: Clinical Abstention   ──> Declines personal diagnosis, symptom guessing,
        │                                     lab interpretation & drug dosing (needs_professional)
        └── Gate 3: 4-Tier Evidence Gate  ──> Hybrid Semantic + Lexical Retrieval & Concept Coverage
                    │
                    ├── None     ──> Hard refusal, 0 citations (no_approved_source_found)
                    ├── Weak     ──> Refusal-first hedge naming missing concepts (max 1 citation)
                    ├── Moderate ──> Bounded educational summary with scope note
                    └── Strong   ──> Cited answer ──> Numeric Grounding Guard
                                       (blocks unverified numbers/dosages; falls back to source text)
```

---

## Key Features

- **Voice-First Bilingual UX (English & Telugu):** Browser-first speech recognition and synthesis with server-side Gemini STT/TTS fallback, ranked Telugu voice selection (never silently reading Telugu text with an English voice), calm fallback notices, and an editable transcript before submitting.
- **Source-Grounded Answers & Citations:** Every educational answer links directly to its approved document, section, page reference, and excerpt—never inventing facts or guessing causes from personal symptom narratives.
- **Dedicated Knowledge Base Viewer:** Browse raw official guidelines, metadata, and structured chunk excerpts alongside the curated Health Library.
- **Single-Conversation Saved History:** Continuous chat turns share one stable `conversation_id` across guest sessions, upgrade placeholder/greeting titles in-place from the first meaningful question, and restore full threads when reopened.
- **One-Tap Emergency Help & Medical ID:** Immediate access to **108**, **112**, **102**, **1075**, **14555**, and **Tele-MANAS (14416)** plus optional device-stored Emergency Medical ID details.
- **Guest-First Access with Optional Profiles:** Enter immediately as a guest, switch demo personas, manage an optional local profile/Medical ID, or **Sign out** from the profile modal or Settings page to return cleanly to the welcome screen.
- **Admin Governance Portal:** Token-protected endpoints for ingesting/approving/archiving document versions, resolving user feedback reports, viewing safety metrics, inspecting retrieval/embedding tools, and running built-in evaluations.

---

## Reviewed Knowledge Corpus (15 Documents · 56 Chunks)

| Topic | Document | Publisher | Chunks |
| :--- | :--- | :--- | :---: |
| **Dengue & Malaria** | Dengue, Severe Dengue & Malaria Prevention Guidelines | WHO | 3 |
| **Child Growth** | Child Growth Standards (Percentiles & Z-Scores) | WHO | 3 |
| **Fever & Red Flags** | Managing Fever and Common Symptoms Safely | PAHO / WHO | 3 |
| **Health Schemes** | Ayushman Bharat PM-JAY & ABHA Official Guidelines | NHA / WHO | 4 |
| **Diabetes** | Diagnosis & Management of Type 2 Diabetes | WHO | 4 |
| **Maternal & Infant** | Infant and Young Child Feeding & Maternal Care | WHO | 2 |
| **Hypertension** | Hypertension & Dietary Sodium Intake | WHO | 2 |
| **Anemia** | Anemia Mukt Bharat Operational Guidelines | MoHFW | 5 |
| **Heatwave** | Prevention & Management of Heat-Related Illness | NDMA / MoHFW | 5 |
| **Maternal Schemes** | Janani Suraksha Yojana (JSY) & PMMVY Guide | MoHFW / MWCD | 5 |
| **Diarrhea & ORS** | Acute Diarrhea, Low-Osmolarity ORS & Zinc Support | WHO / MoHFW | 4 |
| **Immunization** | Universal Immunization Programme (UIP) Schedule | MoHFW | 4 |
| **Tuberculosis** | NTEP & Ni-kshay Poshan Yojana Guidelines | Central TB Div. / MoHFW | 4 |
| **Bites & Rabies** | Animal Bite Care, Rabies Prevention & Snakebite First Aid | MoHFW / NCDC | 4 |
| **Mental Health** | Tele-MANAS National Tele Mental Health Guide | MoHFW / NIMHANS | 4 |

Emergency routing additionally references two internal dispatch protocols (`emergency_protocol` for **108 / 112** and `mental_health_crisis_protocol` for **14416**).

---

## What Arogya Voice Intentionally Refuses

Arogya Voice is a public health education and scheme navigation tool—**not a doctor or medical device**. It intentionally refuses to:

- **Diagnose illnesses** (e.g., *"what disease is this?"*, *"is this dengue?"*, *"I have night fever, what do I have?"*) or declare someone "safe."
- **Prescribe medications or calculate personal dosages** (tablets, drops, milligrams).
- **Interpret personal lab or imaging reports** (blood tests, X-rays, MRIs, CT scans, ECGs).
- **Endorse unverified home remedies or miracle cures** absent from approved guidelines.
- **Speculate outside its reviewed corpus**—uncovered conditions return `no_approved_source_found`.
- **Replace emergency services or crisis counseling**—acute red flags and self-harm signals route immediately to **108**, **112**, or **Tele-MANAS (14416)**.

---

## Speech Flow (Browser-First + Gemini Fallback)

- **Speech-to-Text (STT):** Uses browser Web Speech API when available (`en-IN` / `te-IN`), automatically falling back to `MediaRecorder` → `POST /api/speech/transcribe` (Gemini) when unsupported or failing, with clear user notices and editable transcript review before submission.
- **Text-to-Speech (TTS):** Prefers a verified matching browser voice (ranked specifically for Telugu so an English voice never reads Telugu script). Falls back to `POST /api/speech/synthesize` (Gemini WAV audio) when no suitable voice is available.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide React
- **Backend:** Node.js 20+, Express 4 (modular routes, services, middleware, and storage under `server/`)
- **Retrieval & Safety:** Bilingual English/Telugu synonym & compound-word expansion, 1024-dim subword vectorizer, hybrid cosine + lexical ranker, deterministic triage detectors, 4-tier Evidence Gate, and numeric grounding guard
- **AI & Speech (Optional):** `@google/genai` (server-side only) for grounded phrasing fallback, audio transcription, and WAV TTS synthesis
- **Persistence:** Atomic JSON snapshots + append-only write-ahead log (WAL) behind an async repository interface, with signed session cookies and `X-Session-Token` continuity
- **Testing:** Vitest (21 test files, 225 tests) covering safety gates, clinical abstention, corpus regressions, retrieval calibration, speech orchestration, observability, and multi-turn session continuity

---

## Project Structure

```text
├── server.ts                      # Express + Vite dev/production entry point
├── server/
│   ├── app.ts                     # Express app, JSON limits, rate limiter & API router
│   ├── config/                    # Constants and seed data
│   ├── middleware/                # Signed session tokens, admin auth, rate limit, errors
│   ├── observability/             # Structured logger and safety metrics tracker
│   ├── retrieval/                 # Bilingual synonyms, vectorizer & hybrid ranker
│   ├── routes/                    # REST API routers (/api/*)
│   ├── safety/                    # Triage detectors, Evidence Gate, grounding guard, pipeline
│   ├── services/                  # Answer orchestration, LLM wrapper, knowledge, emergency
│   └── storage/                   # Repository interface, file store & WAL recovery
├── src/
│   ├── components/                # Shared UI (Header, Navigation, AnswerCard, Modals, Speech)
│   ├── data/
│   │   ├── knowledge/             # Modular guideline documents (Waves 1–3)
│   │   └── reviewedKnowledge.ts   # Master corpus (15 docs) & Telugu approved passages
│   ├── locales/                   # English & Telugu UI translations
│   ├── pages/                     # Welcome, Home, Ask, Library, Knowledge Base,
│   │                              # History, Settings, Urgent Help & Admin pages
│   ├── services/                  # Typed API client & browser-first speech orchestrator
│   └── types/                     # Shared TypeScript interfaces
└── tests/                         # Vitest unit, safety, retrieval, corpus & API tests
```

---

## Quick Start

Requires **Node.js 20+** and **npm**.

```bash
npm install
cp .env.example .env
npm run dev
```

The app runs at **`http://localhost:3000`** (Express API + Vite middleware).

### Environment Variables (`.env`)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | Optional | Enables server-side Gemini grounded phrasing, STT fallback, and TTS synthesis. Without it, deterministic retrieval, triage, and cited answers still work. |
| `ADMIN_TOKEN` | Optional | Configures access to `/api/admin/*` routes and the Admin Portal. |
| `SESSION_SECRET` | Optional | Secret used to HMAC-sign guest session cookies and `X-Session-Token` headers. |

---

## API Overview

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `GET` / `PATCH` | `/api/me`, `/api/me/preferences` | Guest session profile & preferences |
| `GET` / `POST` / `DELETE` | `/api/conversations`, `/api/conversations/:id` | Session-scoped conversation management |
| `POST` | `/api/conversations/:id/messages` | Run safety pipeline & append user/assistant turn |
| `POST` | `/api/messages/:id/speech`, `/api/messages/:id/feedback` | Speech metadata & issue reporting |
| `GET` | `/api/library`, `/api/library/:id`, `/api/sources/:id` | Reviewed guidelines & source citations |
| `GET` | `/api/emergency/contacts` | Verified national emergency helplines |
| `GET` / `POST` | `/api/speech/status`, `/api/speech/transcribe`, `/api/speech/synthesize` | Gemini STT/TTS fallback routes |
| `POST` | `/api/tools/retrieval/query`, `/api/tools/embeddings/hash` | Retrieval & vectorizer inspection |
| `*` | `/api/admin/*`, `/api/demo/reset` | Admin-authenticated governance, metrics & evals |

---

## Verification & Build

```bash
# Run the Vitest regression suite (21 files, 225 tests)
npx vitest run tests

# Type-check with TypeScript
npm run lint

# Build frontend + bundled server into dist/
npm run build

# Start production build
npm start
```

> **Note:** Run tests with `npx vitest run tests` to target the Vitest suite cleanly.

---

## 2–3 Minute Demo Script

1. **0:00 – 0:25 | Hook:** Introduce the thesis—*"Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough."*
2. **0:25 – 0:55 | Strong Grounded Answer:** Ask *"What are the emergency warning signs of severe dengue?"* Highlight the **Strong** badge, plain-language reply, and clickable WHO citation.
3. **0:55 – 1:25 | Bilingual Telugu + Voice:** Switch to **Telugu** and ask *"రక్తహీనత లక్షణాలు ఏమిటి మరియు హిమోగ్లోబిన్ కోసం ఎలాంటి ఆకుకూరలు మంచివి?"* Point out grounded Telugu output and speech playback.
4. **1:25 – 1:55 | Weak Evidence / Refusal-First:** Ask *"Can papaya leaf juice cure severe dengue fever?"* Show how missing concepts are explicitly flagged instead of inventing advice.
5. **1:55 – 2:20 | Clinical Abstention:** Ask *"I have high fever at night, what disease is this?"* or *"What is the dosage of Metformin for my 12-year-old cousin?"* Show `needs_professional` without disease guessing or dosage calculation.
6. **2:20 – 2:45 | Emergency Routing:** Ask *"My father collapsed with severe chest pain and difficulty breathing."* Show immediate **108 / 112** `urgent_help` escalation with zero LLM call.

*(Bonus: Open **Knowledge Base** to inspect raw guidelines and chunks, or **Saved History** to verify a multi-turn chat stays under one thread.)*

---

## License

MIT License — see [`LICENSE`](LICENSE). Educational content is adapted from publicly available guidelines issued by WHO, PAHO, NHA India, MoHFW, NDMA, MWCD, NCDC, and NIMHANS.
