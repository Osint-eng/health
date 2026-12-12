import fs from 'fs';
import path from 'path';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import type {
  Conversation,
  DocumentSource,
  FeedbackReport,
  IngestionJob,
  Message,
  ToolEngineConfig,
  UserPreferences,
} from '../../src/types/index.ts';
import {
  DATA_DIR,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_PREFERENCES,
  MAX_PREFERENCE_SESSIONS,
  STORE_PATH,
  WAL_PATH,
} from '../config/constants.ts';
import {
  createInitialIngestionJobs,
  createInitialRegressionTests,
  type RegressionTestEntry,
} from '../config/seedData.ts';
import { sanitizeLocalOllamaEndpoint } from '../services/llm.ts';
import type { AdminCredentialHash } from './repository.ts';

export type { AdminCredentialHash };

export const STORE_SCHEMA_VERSION = 1;
export const MAX_CONVERSATIONS_PER_SESSION = 100;
export const MAX_FEEDBACK_REPORTS = 500;
const MAX_CORRUPT_BACKUPS = 3;

export interface DBStore {
  preferencesBySession: Map<string, UserPreferences>;
  toolConfig: ToolEngineConfig;
  conversations: Map<string, Conversation>;
  documents: DocumentSource[];
  feedbackReports: FeedbackReport[];
  ingestionJobs: IngestionJob[];
  regressionTests: RegressionTestEntry[];
  adminCredential: AdminCredentialHash | null;
}

export const db: DBStore = {
  preferencesBySession: new Map<string, UserPreferences>(),
  toolConfig: {
    brain_provider: 'gemini',
    hearing_provider: 'browser',
    speaking_provider: 'browser',
    retrieval_store: 'in_memory_hybrid',
    embeddings_engine: 'subword_hash_1024',
    ollama_endpoint: 'http://127.0.0.1:11434',
    ollama_model: 'llama3.2',
    gemini_model: DEFAULT_GEMINI_MODEL,
  },
  conversations: new Map<string, Conversation>(),
  documents: structuredClone(REVIEWED_DOCUMENTS),
  adminCredential: null,
  feedbackReports: [],
  ingestionJobs: createInitialIngestionJobs(),
  regressionTests: createInitialRegressionTests(),
};

let snapshotSaveTimer: NodeJS.Timeout | null = null;
const BUILTIN_DOC_BY_ID = new Map(REVIEWED_DOCUMENTS.map((d) => [d.id, d]));

function scheduleDebouncedSnapshot(): void {
  if (!snapshotSaveTimer) {
    snapshotSaveTimer = setTimeout(() => {
      snapshotSaveTimer = null;
      saveStoreToDisk();
    }, 1500);
  }
}

function writeFileAtomicSync(targetPath: string, data: string): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeSync(fd, data, 0, 'utf-8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
    throw err;
  }
}

function buildCompactDocumentsSnapshot(): {
  customDocuments: DocumentSource[];
  documentOverrides: Record<string, Partial<DocumentSource>>;
} {
  const customDocuments: DocumentSource[] = [];
  const documentOverrides: Record<string, Partial<DocumentSource>> = {};

  for (const doc of db.documents) {
    const builtin = BUILTIN_DOC_BY_ID.get(doc.id);
    if (!builtin) {
      customDocuments.push(doc);
    } else if (
      doc.status !== builtin.status ||
      doc.reviewer_name !== builtin.reviewer_name ||
      doc.review_date !== builtin.review_date
    ) {
      documentOverrides[doc.id] = {
        status: doc.status,
        reviewer_name: doc.reviewer_name,
        review_date: doc.review_date,
      };
    }
  }
  return { customDocuments, documentOverrides };
}

export function enforceSessionConversationCap(sessionId: string): void {
  const sessionConvs = Array.from(db.conversations.values())
    .filter((c) => c.session_id === sessionId)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  if (sessionConvs.length <= MAX_CONVERSATIONS_PER_SESSION) return;
  for (const stale of sessionConvs.slice(MAX_CONVERSATIONS_PER_SESSION)) {
    db.conversations.delete(stale.id);
  }
}

export function enforceFeedbackReportCap(): void {
  if (db.feedbackReports.length > MAX_FEEDBACK_REPORTS) {
    db.feedbackReports.length = MAX_FEEDBACK_REPORTS;
  }
}

export function saveStoreToDisk(): void {
  if (snapshotSaveTimer) {
    clearTimeout(snapshotSaveTimer);
    snapshotSaveTimer = null;
  }
  try {
    const { customDocuments, documentOverrides } = buildCompactDocumentsSnapshot();
    const serialized = {
      schema_version: STORE_SCHEMA_VERSION,
      preferencesBySession: Object.fromEntries(db.preferencesBySession.entries()),
      toolConfig: db.toolConfig,
      conversations: Array.from(db.conversations.values()),
      feedbackReports: db.feedbackReports,
      ingestionJobs: db.ingestionJobs,
      regressionTests: db.regressionTests,
      customDocuments,
      documentOverrides,
      adminCredential: db.adminCredential,
      last_saved_at: new Date().toISOString(),
    };
    writeFileAtomicSync(STORE_PATH, JSON.stringify(serialized, null, 2));
    // Truncate WAL atomically after snapshot checkpoint succeeds
    if (fs.existsSync(WAL_PATH)) {
      writeFileAtomicSync(WAL_PATH, '');
    }
  } catch (err) {
    console.error('[Store] Failed atomic disk snapshot:', err);
  }
}

export function appendMessageDeltaToWal(conv: Conversation, newMessages: Message[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const entry = JSON.stringify({
      type: 'append_messages',
      conversation: {
        id: conv.id,
        session_id: conv.session_id,
        title: conv.title,
        topic: conv.topic,
        language: conv.language,
        created_at: conv.created_at,
        updated_at: conv.updated_at,
        is_guest: conv.is_guest,
      },
      messages: newMessages,
    });
    fs.appendFileSync(WAL_PATH, entry + '\n', 'utf-8');
  } catch (err) {
    console.error('[Store] Failed appending message delta to WAL:', err);
  }
  scheduleDebouncedSnapshot();
}

export function appendConversationDeleteToWal(conversationId: string, sessionId: string): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const entry = JSON.stringify({
      type: 'delete_conversation',
      conversation_id: conversationId,
      session_id: sessionId,
      deleted_at: new Date().toISOString(),
    });
    fs.appendFileSync(WAL_PATH, entry + '\n', 'utf-8');
  } catch (err) {
    console.error('[Store] Failed appending conversation delete to WAL:', err);
  }
  scheduleDebouncedSnapshot();
}

function cleanupStaleTempFiles(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) return;
    for (const file of fs.readdirSync(DATA_DIR)) {
      if (file.endsWith('.tmp')) {
        try {
          fs.unlinkSync(path.join(DATA_DIR, file));
        } catch {}
      }
    }
  } catch {}
}

function pruneOldCorruptBackups(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) return;
    const prefix = `${path.basename(STORE_PATH)}.corrupt.`;
    const backups = fs
      .readdirSync(DATA_DIR)
      .filter((f) => f.startsWith(prefix) && f.endsWith('.bak'))
      .sort()
      .reverse();
    for (const stale of backups.slice(MAX_CORRUPT_BACKUPS)) {
      try {
        fs.unlinkSync(path.join(DATA_DIR, stale));
      } catch {}
    }
  } catch {}
}

function replayMessageWal(): void {
  if (!fs.existsSync(WAL_PATH)) return;
  try {
    const walText = fs.readFileSync(WAL_PATH, 'utf-8');
    if (!walText.trim()) return;
    let replayed = 0;
    for (const line of walText.split('\n')) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (entry?.type === 'append_messages' && entry.conversation?.id && entry.conversation?.session_id) {
          let conv = db.conversations.get(entry.conversation.id);
          if (!conv) {
            const created: Conversation = { ...entry.conversation, messages: [] };
            db.conversations.set(created.id, created);
            conv = created;
          }
          if (typeof entry.conversation.title === 'string' && entry.conversation.title.trim()) {
            conv.title = entry.conversation.title;
          }
          conv.updated_at = entry.conversation.updated_at || conv.updated_at;
          const existingIds = new Set(conv.messages.map((m) => m.id));
          for (const msg of entry.messages || []) {
            if (msg?.id && !existingIds.has(msg.id)) {
              conv.messages.push(msg);
              existingIds.add(msg.id);
              replayed++;
            }
          }
          enforceSessionConversationCap(entry.conversation.session_id);
        } else if (
          entry?.type === 'delete_conversation' &&
          typeof entry.conversation_id === 'string' &&
          typeof entry.session_id === 'string'
        ) {
          const existing = db.conversations.get(entry.conversation_id);
          if (existing && existing.session_id === entry.session_id) {
            db.conversations.delete(entry.conversation_id);
            replayed++;
          }
        }
      } catch {
        // Ignore trailing partial line after an abrupt crash
      }
    }
    if (replayed > 0) {
      console.log(`[Store] Replayed ${replayed} WAL event(s) into memory; flushing atomic checkpoint.`);
      saveStoreToDisk();
    }
  } catch (err) {
    console.warn('[Store] Failed replaying message WAL:', err);
  }
}

export function getSessionPreferences(sessionId: string): UserPreferences {
  const existing = db.preferencesBySession.get(sessionId);
  return existing ? existing : { ...DEFAULT_PREFERENCES };
}

export function setSessionPreferences(sessionId: string, prefs: UserPreferences): void {
  if (!db.preferencesBySession.has(sessionId)) {
    while (db.preferencesBySession.size >= MAX_PREFERENCE_SESSIONS) {
      const oldestKey = db.preferencesBySession.keys().next().value;
      if (!oldestKey) break;
      db.preferencesBySession.delete(oldestKey);
    }
  }
  db.preferencesBySession.set(sessionId, prefs);
}

export function isStoreWritable(): boolean {
  try {
    fs.accessSync(DATA_DIR, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function loadStoreFromDisk(): void {
  cleanupStaleTempFiles();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      const fileSchemaVersion = typeof parsed.schema_version === 'number' ? parsed.schema_version : 0;
      if (fileSchemaVersion > STORE_SCHEMA_VERSION) {
        console.warn(
          `[Store] Snapshot schema_version=${fileSchemaVersion} is newer than supported v${STORE_SCHEMA_VERSION}; reading known fields only.`
        );
      }
      if (parsed.preferencesBySession && typeof parsed.preferencesBySession === 'object') {
        db.preferencesBySession.clear();
        for (const [sid, prefs] of Object.entries(parsed.preferencesBySession)) {
          if (prefs && typeof prefs === 'object') {
            const merged = { ...DEFAULT_PREFERENCES, ...(prefs as Partial<UserPreferences>) };
            if ((merged.speech_engine as string) === 'piper_stream') {
              merged.speech_engine = 'browser_native';
            }
            setSessionPreferences(sid, merged);
          }
        }
      }
      if (parsed.toolConfig && typeof parsed.toolConfig === 'object') {
        db.toolConfig = {
          brain_provider: parsed.toolConfig.brain_provider === 'ollama' ? 'ollama' : 'gemini',
          hearing_provider: parsed.toolConfig.hearing_provider === 'gemini_transcribe' ? 'gemini_transcribe' : 'browser',
          speaking_provider: parsed.toolConfig.speaking_provider === 'gemini_tts' ? 'gemini_tts' : 'browser',
          retrieval_store: 'in_memory_hybrid',
          embeddings_engine: 'subword_hash_1024',
          ollama_endpoint: sanitizeLocalOllamaEndpoint(parsed.toolConfig.ollama_endpoint),
          ollama_model:
            typeof parsed.toolConfig.ollama_model === 'string' && parsed.toolConfig.ollama_model.trim()
              ? parsed.toolConfig.ollama_model.trim().slice(0, 64)
              : 'llama3.2',
          gemini_model:
            parsed.toolConfig.gemini_model === 'gemini-3.1-flash-lite'
              ? 'gemini-3.1-flash-lite'
              : DEFAULT_GEMINI_MODEL,
        };
      }
      if (Array.isArray(parsed.conversations)) {
        db.conversations.clear();
        const seenSessions = new Set<string>();
        for (const c of parsed.conversations) {
          if (c && typeof c.session_id === 'string' && c.session_id.length > 0) {
            db.conversations.set(c.id, c);
            seenSessions.add(c.session_id);
          }
        }
        for (const sid of seenSessions) {
          enforceSessionConversationCap(sid);
        }
      }
      if (Array.isArray(parsed.feedbackReports)) {
        db.feedbackReports = parsed.feedbackReports;
        enforceFeedbackReportCap();
      }
      if (Array.isArray(parsed.ingestionJobs)) db.ingestionJobs = parsed.ingestionJobs;
      if (Array.isArray(parsed.regressionTests)) db.regressionTests = parsed.regressionTests;

      // Support both compact (customDocuments + overrides) and legacy full documents snapshots
      if (Array.isArray(parsed.customDocuments) || parsed.documentOverrides) {
        const overrides = parsed.documentOverrides || {};
        db.documents = structuredClone(REVIEWED_DOCUMENTS).map((d) =>
          overrides[d.id] ? { ...d, ...overrides[d.id] } : d
        );
        if (Array.isArray(parsed.customDocuments)) {
          for (const cd of parsed.customDocuments) {
            if (cd?.id && !BUILTIN_DOC_BY_ID.has(cd.id)) {
              db.documents.push(cd);
            }
          }
        }
      } else if (Array.isArray(parsed.documents) && parsed.documents.length > 0) {
        db.documents = parsed.documents;
      }

      if (parsed.adminCredential?.salt && parsed.adminCredential?.hash) {
        db.adminCredential = parsed.adminCredential;
      }
      console.log(
        `[Store] Loaded v${fileSchemaVersion} snapshot (${db.conversations.size} scoped conversations, ${db.documents.length} documents).`
      );
      if (fileSchemaVersion < STORE_SCHEMA_VERSION) {
        saveStoreToDisk();
      }
    } catch (err) {
      // Never silently clobber a corrupted store with seed data; quarantine backup first
      const backupPath = `${STORE_PATH}.corrupt.${Date.now()}.bak`;
      try {
        fs.renameSync(STORE_PATH, backupPath);
        pruneOldCorruptBackups();
        console.error(`[Store] Corrupt store backed up to ${backupPath}; starting clean state:`, err);
      } catch (backupErr) {
        console.error('[Store] Store file unreadable and backup failed:', backupErr);
      }
    }
  } else {
    saveStoreToDisk();
    console.log('[Store] Initialized fresh atomic store at data/arogya_store.json');
  }

  replayMessageWal();
}

export function flushStoreOnShutdown(): void {
  if (snapshotSaveTimer) {
    saveStoreToDisk();
  }
}
