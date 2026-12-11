import { Router, type Request, type Response } from 'express';
import { DEFAULT_GEMINI_MODEL } from '../config/constants.ts';
import { hybridRetriever } from '../services/knowledge.ts';
import {
  aiClient,
  llmRuntimeStatus,
  probeGeminiHealth,
  probeOllamaServer,
  sanitizeLocalOllamaEndpoint,
} from '../services/llm.ts';
import { storage } from '../storage/fileRepository.ts';

export const healthRouter = Router();

// GET /api/health (Server, Disk Store & Live LLM Probe)
healthRouter.get('/health', async (req: Request, res: Response) => {
  const forceProbe = req.query.probe === '1' || req.query.live === '1';
  const toolConfig = await storage.getToolConfig();
  const activeBrain = toolConfig.brain_provider;
  const activeModel =
    activeBrain === 'ollama'
      ? toolConfig.ollama_model || 'llama3.2'
      : toolConfig.gemini_model || DEFAULT_GEMINI_MODEL;
  const cacheAgeMs = llmRuntimeStatus.last_checked_at
    ? Date.now() - new Date(llmRuntimeStatus.last_checked_at).getTime()
    : Infinity;

  let ollamaProbe: { online: boolean; error: string | null } | null = null;
  if (activeBrain === 'ollama') {
    const endpoint = sanitizeLocalOllamaEndpoint(toolConfig.ollama_endpoint);
    const probe = await probeOllamaServer(endpoint);
    ollamaProbe = { online: probe.online, error: probe.error };
  } else if (aiClient && (forceProbe || llmRuntimeStatus.working === null || cacheAgeMs > 60000)) {
    await probeGeminiHealth(activeModel);
  }

  const [storeWritable, documents] = await Promise.all([
    storage.isWritable(),
    storage.listDocuments(),
  ]);

  res.status(storeWritable ? 200 : 503).json({
    status: storeWritable ? 'ok' : 'degraded',
    uptime_seconds: Math.round(process.uptime()),
    documents_indexed: documents.filter((d) => d.status === 'indexed').length,
    corpus_version: hybridRetriever.corpusVersion,
    store_writable: storeWritable,
    llm:
      activeBrain === 'ollama'
        ? {
            provider: 'ollama',
            configured: true,
            model: activeModel,
            working: Boolean(ollamaProbe?.online),
            last_checked_at: new Date().toISOString(),
            error: ollamaProbe?.error || null,
          }
        : {
            provider: 'gemini',
            configured: llmRuntimeStatus.configured,
            model: activeModel,
            working: Boolean(llmRuntimeStatus.working),
            last_checked_at: llmRuntimeStatus.last_checked_at,
            error: llmRuntimeStatus.last_error,
          },
  });
});
