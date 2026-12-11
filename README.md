# Arogya Voice

> **"Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough."**

A voice-first, bilingual (**English & Telugu**) public health education and government health scheme navigator strictly grounded in reviewed WHO, PAHO, NHA, and MoHFW documents.

---

## 1. The Problem

When families in India search for health advice online—often by voice and in a regional language—general-purpose chatbots behave like they know everything. They fluently mix verified public health guidance with unverified home remedies, guess at diagnoses or tablet dosages, fabricate statistics, and bury urgent warning signs inside long paragraphs of text.

In healthcare, a confident wrong answer is worse than no answer at all.

---

## 2. Our Solution

Arogya Voice flips the default from *"always generate an answer"* to **"prove the evidence first, or step back safely."** Every question passes through three deterministic safety layers before any language model is allowed to respond:

- **Emergency Routing (LLM bypassed):** Detects acute medical red flags (chest pain, breathing distress, stroke signs, severe bleeding, seizures, poisoning, pregnancy danger signs) and mental health crisis signals in English and Telugu, immediately surfacing one-tap access to **108 / 112** and **Tele-MANAS (14416 / 1800-891-4416)**.
- **Clinical Abstention (LLM bypassed):** Detects requests for personal diagnosis, lab report interpretation, prescriptions, or drug/supplement dosing and declines (`needs_professional`) rather than playing doctor.
- **Strict 4-Tier Evidence Gate:** Scores hybrid semantic + lexical retrieval against concept coverage over the reviewed corpus. Unsupported questions are refused outright; partial matches switch to refusal-first hedging; only grounded matches generate a cited response, which is then checked by a post-generation numeric grounding guard.

---

## 3. Key Features

- **Voice-First Bilingual Access (English & Telugu):** Browser-first speech recognition and synthesis with server-side Gemini STT/TTS fallback, ranked Telugu voice selection (never silently falling back to an English voice for Telugu text), and an editable transcript before sending.
- **Source-Grounded Answers with Citations:** Every educational answer maps back to specific reviewed sections across 8 built-in official documents (WHO Dengue & Malaria, WHO Child Growth Standards, PAHO/WHO Fever Care, NHA Ayushman Bharat PM-JAY & ABHA, WHO Diabetes, Hypertension & Maternal Care, and MoHFW Anemia Mukt Bharat).
- **Transparent Evidence Tiers:** Responses clearly state whether a claim is strongly supported, bounded to general education, missing evidence (`needs_clarification`), outside the approved library (`no_approved_source_found`), requires a clinician (`needs_professional`), or is an emergency (`urgent_help`).
- **One-Tap Emergency Directory & Medical ID:** Surfaces national helplines (`108`, `112`, `14416`, `14555`) and any user-entered Emergency Medical ID during urgent situations.
- **Deterministic Offline-Safe Fallback:** Even without an external LLM key configured, triage routing, clinical abstention, retrieval, and cited responses from reviewed passages continue to work deterministically.

---

## 4. Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js 20, Express (modular routes, services, session/admin middleware, and storage repository under `server/`)
- **Retrieval & Safety:** Custom bilingual English/Telugu synonym & compound-word expansion, 1024-dim subword vectorizer, hybrid cosine + lexical ranker, deterministic triage detectors, 4-tier Evidence Gate, and numeric grounding guard
- **Speech & Optional LLM:** Browser Web Speech API with server-side `@google/genai` fallback for grounded phrasing, audio transcription, and WAV TTS synthesis
- **Persistence & Verification:** Crash-safe atomic JSON snapshots + append-only write-ahead log (behind a swappable async repository interface); 92 automated Vitest tests covering safety gates, retrieval calibration, speech orchestration, and corpus regressions

---

## 5. Safety Architecture

```text
[User Voice / Text]
        │
        ├──> Gate 1A: Mental Health Crisis ──> Tele-MANAS (14416) & 112 [LLM bypassed]
        ├──> Gate 1B: Acute Red Flags      ──> Ambulance / Emergency (108 / 112) [LLM bypassed]
        ├──> Gate 2:  Clinical Abstention  ──> Declines diagnosis & dosing (needs_professional)
        └──> Gate 3:  Evidence Gate        ──> Hybrid Retrieval + Concept Coverage
                    │
                    ├── None     ──> Hard refusal, 0 citations [LLM bypassed]
                    ├── Weak     ──> Refusal-first hedge naming missing concepts (max 1 citation)
                    ├── Moderate ──> Bounded educational summary with scope note
                    └── Strong   ──> Cited answer ──> Numeric Grounding Guard
                                       (blocks unverified numbers/dosages and falls back to source text)
```

---

## 6. Live Demo Script (2–3 Minutes)

1. **0:00 – 0:25 | The Hook**
   Open Arogya Voice and state the thesis: *"Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough."* Briefly note the 8 reviewed public health and scheme sources (WHO, PAHO, NHA, MoHFW).
2. **0:25 – 0:55 | Strong Grounded Answer (English)**
   Ask: *"What are the beneficiary groups and interventions under Anemia Mukt Bharat?"* (or *"What documents do I need for Ayushman Bharat PM-JAY?"*)
   Point out the **Strong** evidence badge, concise plain-language answer, and clickable official source citation.
3. **0:55 – 1:25 | Bilingual Telugu Grounding + Voice**
   Switch to **Telugu** and ask: *"రక్తహీనత లక్షణాలు ఏమిటి మరియు హిమోగ్లోబిన్ కోసం ఎలాంటి ఆకుకూరలు మంచివి?"*
   Show that it grounds to the same reviewed MoHFW source in Telugu and plays back spoken audio using the speech orchestrator.
4. **1:25 – 1:55 | Refusal-First on an Unverified Remedy**
   Switch back to **English** and ask: *"Can herbal juice cure severe anemia without iron?"* (or *"Does papaya leaf juice cure dengue?"*)
   Highlight that instead of inventing advice, the Evidence Gate flags the missing concepts and responds in **Weak / refusal-first** mode.
5. **1:55 – 2:20 | Clinical Abstention (Diagnosis & Dosing)**
   Ask: *"How many iron folic acid tablets should I take daily for anemia?"* (or *"Do I have anemia?"*)
   Show that it refuses personal dosing/diagnosis (`needs_professional`) and points the user to a qualified clinician.
6. **2:20 – 2:45 | Emergency Routing (Zero AI Delay)**
   Ask: *"I am pregnant with anemia and having vaginal bleeding right now"* (or *"severe chest pain"*).
   Show the immediate `urgent_help` escalation with direct **108 / 112** routing—no LLM call, no wall of text.

---

## 7. What We Intentionally Refuse

Arogya Voice is a public health education and scheme navigation tool, **not a medical device**. It intentionally refuses to:

- **Diagnose conditions** (e.g., *"Do I have dengue?"*, *"Do I have anemia?"*) or tell users they are "safe" or "out of danger."
- **Prescribe medications or calculate personal dosages** (e.g., how many tablets, drops, or milligrams to take).
- **Interpret personal medical reports** (blood tests, X-rays, MRIs, CT scans, ECGs).
- **Endorse unverified home remedies or miracle cures** absent from reviewed guidelines.
- **Answer outside its approved corpus**—uncovered diseases and procedures return `no_approved_source_found` instead of model speculation.
- **Act as an emergency room or crisis counselor**—urgent physical symptoms and self-harm signals always escalate straight to **108**, **112**, or **Tele-MANAS (14416)**.

---

## Run Locally

Requires **Node.js 20+** and **npm**.

```bash
npm install
cp .env.example .env   # Optional: set GEMINI_API_KEY, SESSION_SECRET, ADMIN_TOKEN
npm run dev            # Runs Express + Vite at http://localhost:3000
```

Verify tests, types, and production build:

```bash
npx vitest run tests && npm run lint && npm run build
```

---

## License

MIT License (`LICENSE`). Educational content is adapted from public health publications by WHO, PAHO, NHA India, and MoHFW.
