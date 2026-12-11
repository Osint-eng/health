import { StackComponent } from '../types';

export const HACKATHON_INFO = {
  name: 'Code for Humanity — Healthcare Track',
  badgeText: 'Evidence-First Architecture',
  description:
    'Voice-first, source-grounded multilingual healthcare and official scheme navigator built with deterministic safety gates.',
  rulesLink: 'https://code-for-humanity.devpost.com/',
};

export const STACK_COMPONENTS: StackComponent[] = [
  {
    part: 'Hearing (ASR)',
    use: 'Live EN & TE Speech Recognition + Audio Upload Transcription',
    provider: 'WebSpeech ASR + Gemini 3.5 Transcribe',
    link: 'https://aistudio.google.com',
    role: 'Streams real-time English and Telugu transcripts in the browser with server-side Gemini transcription fallback for uploaded audio.',
    status: 'active',
  },
  {
    part: 'Speaking (TTS)',
    use: 'Sentence-Chunked Spoken Output (0.75x / 1.0x / 1.25x)',
    provider: 'WebSpeech + Gemini 3.8 Flash Lite TTS',
    link: 'https://aistudio.google.com',
    role: 'Delivers clear spoken health guidance in English and Telugu using native SpeechSynthesis or optional server-side WAV synthesis.',
    status: 'active',
  },
  {
    part: 'Brain (Free Cloud API)',
    use: 'Bounded Source-Only Clinical Synthesis & Grounding Guard',
    provider: 'Gemini 4 Hydrogen (@google/genai)',
    link: 'https://aistudio.google.com',
    role: 'Synthesizes concise plain-language answers strictly from retrieved WHO, PAHO, and NHA chunks with post-check number/unit verification.',
    status: 'active',
  },
  {
    part: 'Brain (Local Alternative)',
    use: 'Offline / Self-Hosted Inference Option',
    provider: 'Local Ollama (/api/chat)',
    link: 'https://ollama.com',
    role: 'Switchable local model adapter for privacy-sensitive or offline clinic deployments.',
    status: 'ready',
  },
  {
    part: 'Retrieval Store',
    use: 'Sub-20ms Hybrid Dense + Whole-Word Lexical Index',
    provider: 'In-Memory Hybrid Vector + Lexical Store',
    link: 'https://aistudio.google.com',
    role: 'Retrieves approved WHO, PAHO, and PM-JAY chunks with cosine similarity and clinical entity checks.',
    status: 'active',
  },
  {
    part: 'Multilingual Embeddings',
    use: '1024-Dim Subword Hashing + 115-Entry EN/TE Synonym Map',
    provider: 'Subword Hash 1024 + Bilingual Expansion',
    link: 'https://aistudio.google.com',
    role: 'Maps English and Telugu queries into unified semantic vectors without external vector DB latency.',
    status: 'active',
  },
  {
    part: 'Glue Code & Streaming',
    use: 'Safety Gateways, Session WAL & REST API',
    provider: 'Express + TypeScript + Atomic Disk Store',
    link: 'https://expressjs.com',
    role: 'Enforces emergency triage, prescription abstention, evidence strength gating, and crash-safe WAL persistence.',
    status: 'active',
  },
  {
    part: 'Evaluation & Free GPU',
    use: '10-Probe Bilingual Clinical & Safety Benchmark',
    provider: '/api/tools/eval/run Benchmark Suite',
    link: 'https://aistudio.google.com',
    role: 'Continuously verifies retrieval precision, source attribution, refusal discipline, and emergency routing.',
    status: 'integrated',
  },
  {
    part: 'Hackathon Track',
    use: 'Public Health & Underserved Language Access',
    provider: 'Code for Humanity (Devpost)',
    link: 'https://code-for-humanity.devpost.com/',
    role: 'Designed for rural patients, ASHA workers, and families needing trustworthy guidance in Telugu and English.',
    status: 'integrated',
  },
];
