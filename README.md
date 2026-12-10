# Arogya Voice — Source-Grounded Multilingual Healthcare & Scheme Navigator

> *"Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough."*

**Arogya Voice** is an evidence-disciplined, bilingual (**English & Telugu**) healthcare and public-scheme voice assistant. Every medical or scheme answer passes pre-answer Evidence Validation strictly grounded in reviewed WHO, PAHO, MoHFW, and National Health Authority (NHA) documents—refusing unsupported claims, abstaining from diagnosis or drug dosing, and escalating emergencies immediately to **108 / 112** or **Tele-MANAS (14416)** alongside the user's **Emergency Medical ID**.

---

## 🎯 Four Core Pillars

1. **Evidence Discipline (Refusal as a Strength):** Every inquiry passes a deterministic Evidence Gate (`Strong`, `Moderate`, `Weak`, `None`) combining subword cosine similarity, bilingual synonym expansion, and whole-word clinical entity verification. Weak evidence triggers refusal-first hedging; missing evidence triggers an immediate hard refusal with zero hallucination.
2. **Clinical Abstention:** Strictly refuses personal diagnoses, drug dosages, and prescriptions (`needs_professional`), generating concrete questions for a licensed clinician instead.
3. **Emergency Routing:** Immediately detects red-flag symptoms (chest pain, stroke signs, breathing distress, severe bleeding, pregnancy danger signs) and dispatches **108 / 112** emergency services, while routing self-harm or acute mental health crises to **Tele-MANAS (14416)**.
4. **Personal Emergency Medical ID:** Stores Blood Group, Allergies, Chronic Conditions, Emergency Contact, and ABHA ID (synced via Firebase when signed in, or saved locally in Guest mode) and surfaces them directly during Urgent Help dispatch and Symptom Triage.

---

## ✨ Key Application Workspaces & Features

- **Quick-Triage Header Popover:** Elevated quick-access button in the sticky header available on every screen with one-tap `108` / `112` / `14416` dialers, a 10-second red-flag screening checklist, and direct jumps into symptom domain checks.
- **Interactive Symptom Triage Guide:** Structured WHO/PAHO/NHA screening across domain, age group (including infants `< 3 months` and pregnant/postpartum), symptom duration, and user intent—enforcing clinical abstention and emergency escalation in English and Telugu.
- **Ask Arogya (Voice & Text RAG):** Live WebSpeech ASR + `/api/speech/transcribe` (`gemini-3.5-transcribe`), grounded Q&A synthesis (`gemini-4-hydrogen` or local Ollama), exact cited guideline excerpts, and adjustable playback (`0.75x`, `1.0x`, `1.25x`) via WebSpeech or Gemini TTS (`gemini-3.8-flash-lite-tts`).
- **Live Speech-to-Speech Translation:** Real-time bidirectional English ↔ Telugu audio stream over `/api/live-translate` WebSocket powered by `gemini-4-live-translate`, with optional Firebase transcript archiving.
- **Document & Report Analyzer:** Upload `.pdf`, `.docx`, `.xlsx`, `.pptx`, or medical report images via `/api/docs/analyze` (`gemini-4-hydrogen`) for plain-language structured summaries, extracted items, limitations, and questions to ask your doctor—without diagnosing or prescribing.
- **Approved Health Library:** Bilingual catalog of official WHO, PAHO, MoHFW, and NHA records with section breakdown, font scaling, and direct *"Ask Question About This Article"* handoff.
- **Urgent Help & Emergency Dispatch:** Instant dialers for **108** (National Ambulance), **112** (Emergency Response), **102** (Free Maternal/Infant Ambulance), **1075** (Health Helpline), **14555** (PM-JAY), and **14416** (Tele-MANAS Mental Health).
- **Saved History & Cloud Sync:** Guest session persistence backed by atomic disk snapshots + append-only WAL, plus optional Google Sign-In (`Firebase Auth`) and owner-isolated `Cloud Firestore` sync (`users` and `saved_records`).
- **Admin & Governance Portal (`ADMIN_TOKEN`):** Document ingestion with chunking and approval workflows, user feedback review queue, demo reset, and live 10-probe bilingual clinical safety benchmark (`/api/tools/eval/run`).

---

## 🚀 Quick Start & Run Commands

Dependencies are pinned with **`bun.lock`**. Use **Bun** for lockfile-reproducible installs, or **npm** (Node.js 20+):

### Using Bun (Recommended)
```bash
# 1. Install pinned dependencies
bun install --frozen-lockfile

# 2. Configure environment variables
cp .env.example .env

# 3. Start full-stack Express + Vite server on port 3000
GEMINI_API_KEY="YOUR_GEMINI_API_KEY" bun run dev

# 4. Production build & TypeScript check
bun run build
bun run lint
```

### Using npm (Node.js 20+)
```bash
npm install
cp .env.example .env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY" npm run dev
```

The application serves both the API and frontend on **http://localhost:3000**.

### Environment Variables (`.env.example`)
| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Enables Gemini synthesis, live speech-to-speech translation, speech transcription/TTS, and document analysis. |
| `ADMIN_TOKEN` | Secures Admin portal document approvals, reviewer queue actions, demo reset, and evaluation benchmark runs. |
| `SESSION_SECRET` | Optional HMAC secret for signing visitor/admin session tokens in production. |

---

## 🛠️ Tech Stack Overview

| Layer | Technology & Model | Implementation Details |
| :--- | :--- | :--- |
| **Frontend** | **React 19 + TypeScript + Tailwind CSS v4 + Vite** | Modular bilingual SPA (`en` / `te`) with responsive sidebar/bottom navigation and accessible modals. |
| **Backend Server** | **Express + `ws` + `tsx`** (`server.ts`) | Serves REST `/api/*` endpoints, `/api/live-translate` WebSocket bridge, and Vite middleware on port `3000`. |
| **LLM & Multimodal** | **Google `@google/genai`** | `gemini-4-hydrogen` (bounded RAG & document analysis; configurable `gemini-3.1-flash-lite` or local Ollama), `gemini-4-live-translate` (real-time voice translation), `gemini-3.5-transcribe` (ASR), `gemini-3.8-flash-lite-tts` (TTS). |
| **Retrieval Engine** | **Hybrid Subword + Bilingual Synonym Index** | Sub-20ms in-memory cosine similarity with ~115-entry English/Telugu medical synonym expansion and whole-word entity verification. |
| **Cloud Persistence** | **Firebase Auth + Cloud Firestore** | Google Sign-In (`signInWithPopup`) synced to `users/{uid}` and `saved_records/{recordId}` with hardened ESLint-validated security rules (`firestore.rules`). |
| **Local Session Store** | **Atomic Snapshot + WAL** | Crash-safe temp-file + `fsync` + `rename` snapshots (`data/arogya_store.json`) and append-only `data/messages_wal.ndjson` with session isolation (`X-Session-Token`). |

---

## 📚 Indexed Official Sources

Arogya Voice answers strictly from reviewed, official publications:

| Topic | Source Publisher | Scope Covered |
| :--- | :--- | :--- |
| **Emergency & Crisis Dispatch** | **MoHFW India** | `108` / `112` acute emergency dispatch & **Tele-MANAS (`14416`)** 24/7 mental health helpline |
| **Mosquito-Borne Diseases** | **WHO Global Health Observatory (GHO)** | Dengue & Malaria prevention, daytime *Aedes* vs nocturnal *Anopheles*, severe dengue plasma-leakage red flags |
| **Child Health & Growth** | **WHO Child Growth Standards** | Z-score and percentile screening interpretation (not standalone diagnosis), stunting & wasting thresholds |
| **Acute Fever & Common Symptoms** | **PAHO (IRIS) & WHO** | Fever red flags (infants `< 3 months`, stiff neck, seizures, petechial rash), safe hydration, and self-diagnosis boundaries |
| **Maternal & Infant Feeding** | **WHO Guidelines** | Exclusive breastfeeding during the first 6 months and maternal care boundaries |
| **Type 2 Diabetes & Hypertension** | **WHO Guidelines** | Nutrition/activity guidance, recognizing hypoglycemia warning signs, BP `140/90 mmHg` threshold, `<5g/day` salt limit |
| **Public Health Coverage** | **NHA India & WHO UHC** | Ayushman Bharat **PM-JAY** ₹5 lakh cashless coverage, SECC 2011 eligibility, Golden Card documents, **ABHA** 14-digit ID |

---

## ⚖️ Safety & Clinical Boundaries

| ✅ What Arogya Voice DOES | ❌ What Arogya Voice NEVER Does |
| :--- | :--- |
| Quotes verified excerpts with chapter/page citations and evidence strength badges (`Strong`, `Moderate`, `Weak`, `None`). | **Never diagnoses** illnesses or confirms a patient is "out of danger." |
| Screens red-flag warning signs and dispatches **108 / 112 / 14416** alongside the Emergency Medical ID. | **Never prescribes** medicines, recommends self-treatment, or calculates drug dosages. |
| Translates spoken consultations between English & Telugu and summarizes uploaded reports with clear caveats. | **Never guesses** when approved evidence is missing—returns an explicit refusal instead. |

---

## 📄 Attribution

Content is derived from official open-access publications by the **World Health Organization (WHO)**, **Pan American Health Organization (PAHO IRIS)**, **Ministry of Health & Family Welfare (MoHFW)**, and the **National Health Authority (NHA India)**.
