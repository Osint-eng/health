# Arogya Voice

> *"Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough."*

Arogya Voice is a voice-first, bilingual (English & Telugu) healthcare education and public scheme navigator strictly grounded in reviewed World Health Organization (WHO), Pan American Health Organization (PAHO), and National Health Authority (NHA) documents.

---

## Quick Start

Requires **Node.js 20+** and **npm**.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (GEMINI_API_KEY, SESSION_SECRET, ADMIN_TOKEN)
cp .env.example .env

# 3. Start full-stack dev server (Express + Vite on port 3000)
npm run dev

# 4. Run safety & retrieval tests, typecheck, and production build
npm test
npm run lint
npm run build
```

The application serves locally at **http://localhost:3000**.

---

## Architecture

### Directory Layout
- `src/` — React 19 + Tailwind CSS SPA (`pages/`, `components/`, `locales/`, `services/`, `data/`)
- `server.ts` — Express API server, session/admin auth, Gemini/Ollama transport, and local disk persistence
- `server/retrieval/` — Bilingual English/Telugu query expansion (`synonyms.ts`), 1024-dim subword vectorizer (`vectorizer.ts`), and hybrid cosine + lexical ranker (`retriever.ts`)
- `server/safety/` — Mental health & acute red-flag triage (`triageDetectors.ts`), 4-tier Evidence Gate (`evidenceGate.ts`), numeric/unit grounding guard (`groundingGuard.ts`), deterministic safety responses (`safetyResponses.ts`), and pipeline orchestration (`answerPipeline.ts`)
- `tests/` — Vitest unit and pipeline suites (`tests/retrieval/*`, `tests/safety/*`)

### Request Safety & Evidence Pipeline

```
[User Question]
       │
       ├──> [Gateway 1A: Mental Health Crisis] ──> Tele-MANAS (14416 / 1800-891-4416) & 112 (LLM bypassed)
       ├──> [Gateway 1B: Acute Red Flags]       ──> Ambulance / Emergency (108 / 112) (LLM bypassed)
       ├──> [Gateway 2: Clinical Abstention]    ──> Refuses diagnosis, prescriptions & dosing (`needs_professional`)
       └──> [Gateway 3: Evidence Gate]          ──> Hybrid Retrieval + Concept Coverage Check
                   │
                   ├──> None     ──> Hard Refusal (0 citations, LLM bypassed)
                   ├──> Weak     ──> Refusal-First Mode (explicit missing-gap hedge, max 1 citation)
                   ├──> Moderate ──> Bounded Educational Guidance + explicit scope limitations
                   └──> Strong   ──> Grounded Answer + Post-Generation Numeric Grounding Guard
```

### Persistence & Speech
- **Storage:** Atomic temp-file + `fsync` + `rename` snapshots (`data/arogya_store.json`) paired with an append-only message WAL (`data/messages_wal.ndjson`), `100 KB` JSON payload limit, and `1,000`-character message cap.
- **Hearing & Speaking:** Browser Web Speech API by default for low-latency ASR/TTS, with optional server-side Gemini transcription (`/api/speech/transcribe`) and Gemini TTS WAV synthesis (`/api/speech/synthesize`).

---

## Indexed Official Datasets

| Topic | Publisher | Scope |
| :--- | :--- | :--- |
| **Dengue & Malaria** | WHO Global Health Observatory | Fever patterns, Aedes/Anopheles prevention, severe dengue warning signs |
| **Child Growth Standards** | WHO | Percentiles, z-scores (-2 to +2 screening range), stunting & wasting indicators |
| **Fever & Common Symptoms** | PAHO IRIS / WHO | Safe supportive hydration, infant/neurologic red flags requiring urgent care |
| **Ayushman Bharat PM-JAY & ABHA** | National Health Authority (NHA) | ₹5 lakh cashless eligibility, Golden Card documents, 14-digit ABHA ID |
| **Type 2 Diabetes, Hypertension & Maternal Care** | WHO | Lifestyle management, salt limits, warning signs, exclusive breastfeeding |

---

## Clinical Safety Boundaries

| What Arogya Voice DOES | What Arogya Voice NEVER Does |
| :--- | :--- |
| Quotes and cites reviewed WHO, PAHO, and NHA passages | **Never diagnoses** diseases or interprets personal lab reports |
| Explains official PM-JAY/ABHA eligibility and documents | **Never prescribes** medicines or calculates personal drug dosages |
| Routes red-flag emergencies & crises to `108` / `112` / `14416` | **Never declares** a patient "healthy" or "out of danger" |
| Surfaces user-entered Emergency Medical ID during urgent triage | **Never replaces** licensed clinicians or emergency medical care |

---

## Limitations & Scope
- **Not a medical device:** Provided strictly for public health education and scheme navigation; cannot replace clinical examination or triage professionals.
- **Narrow curated corpus:** Covers 7 reviewed documents in the built-in library (plus admin-ingested documents). Out-of-domain clinical topics are intentionally refused (`no_approved_source_found`).
- **Rule-based triage gates:** Crisis, red-flag, and diagnosis/dosing gateways use curated English and Telugu pattern rules; unusual phrasing or transliterated code-mixing (e.g., Tenglish) may fall through to retrieval/refusal rather than urgent routing.
- **Single-node local storage:** Session preferences, conversations, and catalog state persist in local disk files (`data/`) rather than a distributed database.
- **Browser speech variability:** Default Web Speech recognition and Telugu voice synthesis availability depend on the visitor's OS and browser; server-side Gemini features require `GEMINI_API_KEY`.

---

## License & Attribution

Licensed under the **MIT License** (`LICENSE`).  
Health education content is derived from open-access public health publications by the **World Health Organization (WHO)**, the **Pan American Health Organization (PAHO IRIS)**, and the **National Health Authority (NHA India)**.
