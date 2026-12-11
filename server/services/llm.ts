import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { DEFAULT_GEMINI_MODEL } from '../config/constants.ts';

export interface LlmRuntimeStatus {
  configured: boolean;
  model: string;
  working: boolean | null;
  last_checked_at: string | null;
  last_error: string | null;
}

export interface OllamaProbeResult {
  online: boolean;
  error: string | null;
  models: string[];
}

// Initialize Google GenAI clients (Server-side only)
let aiClient: GoogleGenAI | null = null;
let aiSpeechClient: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  const sharedHttpOptions = {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  };
  aiClient = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: sharedHttpOptions,
  });
  aiSpeechClient = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: sharedHttpOptions,
  });
}

export { aiClient, aiSpeechClient };

export const llmRuntimeStatus: LlmRuntimeStatus = {
  configured: Boolean(aiClient),
  model: DEFAULT_GEMINI_MODEL,
  working: aiClient ? null : false,
  last_checked_at: null,
  last_error: aiClient ? null : 'GEMINI_API_KEY is not configured on the server.',
};

export function sanitizeLocalOllamaEndpoint(raw?: unknown): string {
  const fallback = 'http://127.0.0.1:11434';
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:') return fallback;
    if (parsed.username || parsed.password) return fallback;
    const host = parsed.hostname.toLowerCase();
    if (host !== '127.0.0.1' && host !== 'localhost') return fallback;
    const port = parsed.port ? Number(parsed.port) : 11434;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return fallback;
    return `http://${host}:${port}`;
  } catch {
    return fallback;
  }
}

export function isValidLocalOllamaEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    const port = parsed.port ? Number(parsed.port) : 11434;
    return (
      parsed.protocol === 'http:' &&
      !parsed.username &&
      !parsed.password &&
      (host === '127.0.0.1' || host === 'localhost') &&
      Number.isInteger(port) &&
      port >= 1 &&
      port <= 65535
    );
  } catch {
    return false;
  }
}

export async function probeOllamaServer(endpoint: string): Promise<OllamaProbeResult> {
  const safeEndpoint = sanitizeLocalOllamaEndpoint(endpoint);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2000);
  try {
    const resp = await fetch(`${safeEndpoint}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { online: false, error: `Ollama returned HTTP ${resp.status}`, models: [] };
    }
    const data: any = await resp.json().catch(() => ({}));
    const models = Array.isArray(data?.models)
      ? data.models.map((m: any) => String(m?.name || '')).filter(Boolean)
      : [];
    return { online: true, error: null, models };
  } catch (err: any) {
    const msg =
      err?.name === 'AbortError'
        ? 'Local Ollama probe timed out (2s)'
        : String(err?.cause?.code || err?.message || 'Local Ollama unreachable');
    return { online: false, error: msg, models: [] };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function probeGeminiHealth(activeModel: string): Promise<void> {
  if (!aiClient) return;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);
  try {
    const configPayload: Record<string, unknown> = {
      abortSignal: controller.signal,
    };
    if (activeModel.startsWith('gemini-4-')) {
      configPayload.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    const probeResult = await aiClient.models.generateContent({
      model: activeModel,
      contents: 'Reply with OK',
      config: configPayload,
    });
    llmRuntimeStatus.model = activeModel;
    llmRuntimeStatus.working = Boolean(probeResult?.text?.trim());
    llmRuntimeStatus.last_checked_at = new Date().toISOString();
    llmRuntimeStatus.last_error = llmRuntimeStatus.working ? null : 'Empty probe response from Gemini API';
  } catch (err: any) {
    llmRuntimeStatus.model = activeModel;
    llmRuntimeStatus.working = false;
    llmRuntimeStatus.last_checked_at = new Date().toISOString();
    llmRuntimeStatus.last_error =
      err?.name === 'AbortError'
        ? 'Gemini health probe timed out (4s)'
        : String(err?.message || 'Gemini API probe failed');
    console.warn('[HealthCheck] Gemini LLM probe failed:', llmRuntimeStatus.last_error);
  } finally {
    clearTimeout(timeoutId);
  }
}
