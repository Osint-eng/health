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
import type { RegressionTestEntry } from '../config/seedData.ts';
import type { AdminCredentialHash, StorageRepository } from './repository.ts';
import {
  appendConversationDeleteToWal,
  appendMessageDeltaToWal,
  db,
  enforceFeedbackReportCap,
  enforceSessionConversationCap,
  flushStoreOnShutdown,
  getSessionPreferences,
  isStoreWritable,
  loadStoreFromDisk,
  saveStoreToDisk,
  setSessionPreferences,
} from './store.ts';

export class FileStoreRepository implements StorageRepository {
  async init(): Promise<void> {
    loadStoreFromDisk();
  }

  async flush(): Promise<void> {
    flushStoreOnShutdown();
  }

  async isWritable(): Promise<boolean> {
    return isStoreWritable();
  }

  async getPreferences(sessionId: string): Promise<UserPreferences> {
    return getSessionPreferences(sessionId);
  }

  async savePreferences(sessionId: string, prefs: UserPreferences): Promise<UserPreferences> {
    setSessionPreferences(sessionId, prefs);
    saveStoreToDisk();
    return prefs;
  }

  async listConversations(sessionId: string): Promise<Conversation[]> {
    return Array.from(db.conversations.values())
      .filter((c) => c.session_id === sessionId)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }

  async getConversation(id: string): Promise<Conversation | null> {
    return db.conversations.get(id) ?? null;
  }

  async createConversation(conversation: Conversation): Promise<Conversation> {
    db.conversations.set(conversation.id, conversation);
    if (conversation.session_id) {
      enforceSessionConversationCap(conversation.session_id);
    }
    saveStoreToDisk();
    return conversation;
  }

  async appendMessages(conversation: Conversation, newMessages: Message[]): Promise<void> {
    if (!db.conversations.has(conversation.id)) {
      db.conversations.set(conversation.id, conversation);
      if (conversation.session_id) {
        enforceSessionConversationCap(conversation.session_id);
      }
    }
    conversation.messages.push(...newMessages);
    conversation.updated_at = new Date().toISOString();
    appendMessageDeltaToWal(conversation, newMessages);
  }

  async deleteConversation(id: string, sessionId: string): Promise<boolean> {
    const conv = db.conversations.get(id);
    if (!conv || conv.session_id !== sessionId) {
      return false;
    }
    db.conversations.delete(id);
    appendConversationDeleteToWal(id, sessionId);
    return true;
  }

  async clearSessionConversations(sessionId: string): Promise<number> {
    let clearedCount = 0;
    for (const [id, conv] of db.conversations.entries()) {
      if (conv.session_id === sessionId) {
        db.conversations.delete(id);
        clearedCount++;
      }
    }
    saveStoreToDisk();
    return clearedCount;
  }

  async findMessageInSession(sessionId: string, messageId: string): Promise<Message | null> {
    for (const conv of db.conversations.values()) {
      if (conv.session_id !== sessionId) continue;
      const found = conv.messages.find((m) => m.id === messageId);
      if (found) return found;
    }
    return null;
  }

  async listFeedbackReports(): Promise<FeedbackReport[]> {
    return db.feedbackReports;
  }

  async findFeedbackReport(id: string): Promise<FeedbackReport | null> {
    return db.feedbackReports.find((r) => r.id === id) ?? null;
  }

  async addFeedbackReport(report: FeedbackReport): Promise<FeedbackReport> {
    db.feedbackReports.unshift(report);
    enforceFeedbackReportCap();
    saveStoreToDisk();
    return report;
  }

  async saveFeedbackReport(report: FeedbackReport): Promise<FeedbackReport> {
    const idx = db.feedbackReports.findIndex((r) => r.id === report.id);
    if (idx >= 0) {
      db.feedbackReports[idx] = report;
    }
    saveStoreToDisk();
    return report;
  }

  async listDocuments(): Promise<DocumentSource[]> {
    return db.documents;
  }

  async findDocument(id: string): Promise<DocumentSource | null> {
    return db.documents.find((d) => d.id === id) ?? null;
  }

  async addDocument(doc: DocumentSource, job: IngestionJob): Promise<void> {
    db.documents.push(doc);
    db.ingestionJobs.unshift(job);
    saveStoreToDisk();
  }

  async saveDocument(doc: DocumentSource): Promise<void> {
    const idx = db.documents.findIndex((d) => d.id === doc.id);
    if (idx >= 0) {
      db.documents[idx] = doc;
    }
    saveStoreToDisk();
  }

  async listIngestionJobs(): Promise<IngestionJob[]> {
    return db.ingestionJobs;
  }

  async markIngestionJobIndexed(documentTitle: string): Promise<void> {
    const matchingJob = db.ingestionJobs.find(
      (j) => j.document_title === documentTitle && j.status === 'needs_review'
    );
    if (matchingJob) {
      matchingJob.status = 'indexed';
    }
  }

  async listRegressionTests(): Promise<RegressionTestEntry[]> {
    return db.regressionTests;
  }

  async addRegressionTest(entry: RegressionTestEntry): Promise<void> {
    db.regressionTests.push(entry);
    saveStoreToDisk();
  }

  async getToolConfig(): Promise<ToolEngineConfig> {
    return db.toolConfig;
  }

  async updateToolConfig(updates: Partial<ToolEngineConfig>): Promise<ToolEngineConfig> {
    db.toolConfig = {
      ...db.toolConfig,
      ...updates,
    };
    saveStoreToDisk();
    return db.toolConfig;
  }

  async getAdminCredential(): Promise<AdminCredentialHash | null> {
    return db.adminCredential;
  }

  async setAdminCredential(credential: AdminCredentialHash): Promise<void> {
    db.adminCredential = credential;
    saveStoreToDisk();
  }

  async resetDemoSession(
    sessionId: string,
    defaultPreferences: UserPreferences,
    seedConversation: Conversation,
    feedbackReports: FeedbackReport[]
  ): Promise<{ activeDocuments: number; conversationsCount: number }> {
    setSessionPreferences(sessionId, { ...defaultPreferences });

    for (const [id, conv] of db.conversations.entries()) {
      if (conv.session_id === sessionId) {
        db.conversations.delete(id);
      }
    }

    db.conversations.set(seedConversation.id, seedConversation);
    db.documents = structuredClone(REVIEWED_DOCUMENTS);
    db.feedbackReports = feedbackReports;
    enforceFeedbackReportCap();
    saveStoreToDisk();

    const conversationsCount = Array.from(db.conversations.values()).filter(
      (c) => c.session_id === sessionId
    ).length;

    return {
      activeDocuments: db.documents.length,
      conversationsCount,
    };
  }
}

export const storage: StorageRepository = new FileStoreRepository();
export type { StorageRepository, AdminCredentialHash };
