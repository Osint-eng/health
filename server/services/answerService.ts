import { ThinkingLevel } from '@google/genai';
import type { Language } from '../../src/types/index.ts';
import { DEFAULT_GEMINI_MODEL } from '../config/constants.ts';
import { createUniqueId } from '../lib/ids.ts';
import type { QuerySource } from '../observability/metrics.ts';
import {
  runSafeAnswerPipeline,
  type PipelineExecutionResult,
} from '../safety/answerPipeline.ts';
import { db } from '../storage/store.ts';
import { retrieveApprovedChunks } from './knowledge.ts';
import { aiClient, llmRuntimeStatus, sanitizeLocalOllamaEndpoint } from './llm.ts';

// Core Grounded Pipeline (shared by POST /api/conversations/:id/messages and POST /api/tools/eval/run)
export async function evaluateAndGenerateAnswer(
  text: string,
  language: Language,
  conversationId: string,
  source: QuerySource = 'user_chat'
): Promise<PipelineExecutionResult> {
  const activeBrain: 'gemini' | 'ollama' =
    db.toolConfig.brain_provider === 'ollama' ? 'ollama' : 'gemini';

  return runSafeAnswerPipeline({
    text,
    language,
    conversationId,
    source,
    retrieve: (q, lang) => retrieveApprovedChunks(q, lang),
    activeBrain,
    createId: () => createUniqueId('msg_a'),
    callLlmJson: async (systemInstruction, prompt) => {
      if (activeBrain === 'ollama') {
        const endpoint = sanitizeLocalOllamaEndpoint(db.toolConfig.ollama_endpoint);
        const ollamaModel = db.toolConfig.ollama_model || 'llama3.2';
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        try {
          const resp = await fetch(`${endpoint}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: ollamaModel,
              stream: false,
              format: 'json',
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: prompt },
              ],
            }),
            signal: controller.signal,
          });
          if (!resp.ok) {
            throw new Error(`Ollama returned HTTP ${resp.status}`);
          }
          const data: any = await resp.json();
          const responseText =
            String(data?.message?.content || data?.response || '').trim() || undefined;
          return { text: responseText, error: null };
        } catch (err: any) {
          const llmError =
            err?.name === 'AbortError'
              ? 'Ollama request timed out (5s)'
              : String(err?.message || err);
          console.warn(
            `[Ollama] Generation failed (${ollamaModel}); falling back to deterministic source quotes:`,
            llmError
          );
          return { text: undefined, error: llmError };
        } finally {
          clearTimeout(timeoutId);
        }
      }

      if (aiClient) {
        const activeModel = db.toolConfig.gemini_model || DEFAULT_GEMINI_MODEL;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        try {
          const configPayload: Record<string, unknown> = {
            systemInstruction,
            responseMimeType: 'application/json',
            abortSignal: controller.signal,
          };
          if (activeModel.startsWith('gemini-4-')) {
            configPayload.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          const genResult: any = await aiClient.models.generateContent({
            model: activeModel,
            contents: prompt,
            config: configPayload,
          });
          const responseText = genResult?.text;
          if (responseText) {
            llmRuntimeStatus.working = true;
            llmRuntimeStatus.last_checked_at = new Date().toISOString();
            llmRuntimeStatus.last_error = null;
          }
          return { text: responseText, error: null };
        } catch (err: any) {
          const reason =
            err?.name === 'AbortError'
              ? 'Gemini request timed out after 8s and was aborted'
              : String(err?.message || err);
          llmRuntimeStatus.working = false;
          llmRuntimeStatus.last_checked_at = new Date().toISOString();
          llmRuntimeStatus.last_error = reason;
          console.warn(
            `[Gemini] LLM generation failed (${activeModel}); falling back to deterministic source quotes:`,
            reason
          );
          return { text: undefined, error: reason };
        } finally {
          clearTimeout(timeoutId);
        }
      }

      return { text: undefined, error: 'GEMINI_API_KEY not configured' };
    },
  });
}
