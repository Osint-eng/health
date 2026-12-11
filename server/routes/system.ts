import { Router, type Request, type Response } from 'express';
import { HACKATHON_INFO, STACK_COMPONENTS } from '../../src/data/stackArchitecture.ts';
import { DEFAULT_GEMINI_MODEL } from '../config/constants.ts';
import { storage } from '../storage/fileRepository.ts';

export const systemRouter = Router();

// GET /api/system/stack (Hackathon & Architectural Pipeline Component Links)
systemRouter.get('/system/stack', async (_req: Request, res: Response) => {
  const toolConfig = await storage.getToolConfig();
  res.json({
    hackathon: HACKATHON_INFO,
    components: STACK_COMPONENTS,
    pipeline_flow: [
      {
        step: 1,
        name: 'Hearing',
        provider: 'Browser Web Speech API + Gemini 3.5 Transcribe',
        link: 'https://aistudio.google.com',
      },
      {
        step: 2,
        name: 'Vector Projection',
        provider: 'In-Memory Subword Hashing + Bilingual Synonym Expansion',
        link: 'https://aistudio.google.com',
      },
      {
        step: 3,
        name: 'Retrieval Store',
        provider: 'In-Memory Hybrid Dense + Lexical Index',
        link: 'https://aistudio.google.com',
      },
      {
        step: 4,
        name: 'Evidence Gate',
        provider: 'Pre-Answer Strength & Whole-Word Coverage Calibrator',
        link: 'https://aistudio.google.com',
      },
      {
        step: 5,
        name: 'Brain (Active)',
        provider:
          toolConfig.brain_provider === 'ollama'
            ? `Ollama (${toolConfig.ollama_model || 'llama3.2'})`
            : `Gemini (${toolConfig.gemini_model || DEFAULT_GEMINI_MODEL})`,
        link: toolConfig.brain_provider === 'ollama' ? 'https://ollama.com' : 'https://aistudio.google.com',
      },
      {
        step: 6,
        name: 'Speaking',
        provider: 'Browser SpeechSynthesis + Gemini 3.8 Flash Lite TTS',
        link: 'https://aistudio.google.com',
      },
      {
        step: 7,
        name: 'Evaluation',
        provider: '10-Probe Real-Pipeline Benchmark (/api/tools/eval/run)',
        link: 'https://aistudio.google.com',
      },
      {
        step: 8,
        name: 'Hackathon Track',
        provider: 'Devpost',
        link: 'https://code-for-humanity.devpost.com/',
      },
    ],
  });
});
