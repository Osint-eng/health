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

export interface AdminCredentialHash {
  salt: string;
  hash: string;
}

export interface StorageRepository {
  // Lifecycle
  init(): Promise<void>;
  flush(): Promise<void>;
  isWritable(): Promise<boolean>;

  // Preferences
  getPreferences(sessionId: string): Promise<UserPreferences>;
  savePreferences(sessionId: string, prefs: UserPreferences): Promise<UserPreferences>;

  // Conversations & Messages
  listConversations(sessionId: string): Promise<Conversation[]>;
  getConversation(id: string): Promise<Conversation | null>;
  createConversation(conversation: Conversation): Promise<Conversation>;
  appendMessages(conversation: Conversation, newMessages: Message[]): Promise<void>;
  deleteConversation(id: string, sessionId: string): Promise<boolean>;
  clearSessionConversations(sessionId: string): Promise<number>;
  findMessageInSession(sessionId: string, messageId: string): Promise<Message | null>;

  // Feedback Reports
  listFeedbackReports(): Promise<FeedbackReport[]>;
  findFeedbackReport(id: string): Promise<FeedbackReport | null>;
  addFeedbackReport(report: FeedbackReport): Promise<FeedbackReport>;
  saveFeedbackReport(report: FeedbackReport): Promise<FeedbackReport>;

  // Knowledge Corpus & Ingestion Jobs
  listDocuments(): Promise<DocumentSource[]>;
  findDocument(id: string): Promise<DocumentSource | null>;
  addDocument(doc: DocumentSource, job: IngestionJob): Promise<void>;
  saveDocument(doc: DocumentSource): Promise<void>;
  listIngestionJobs(): Promise<IngestionJob[]>;
  markIngestionJobIndexed(documentTitle: string): Promise<void>;

  // Regression Tests, Tool Config & Admin Credential
  listRegressionTests(): Promise<RegressionTestEntry[]>;
  addRegressionTest(entry: RegressionTestEntry): Promise<void>;
  getToolConfig(): Promise<ToolEngineConfig>;
  updateToolConfig(updates: Partial<ToolEngineConfig>): Promise<ToolEngineConfig>;
  getAdminCredential(): Promise<AdminCredentialHash | null>;
  setAdminCredential(credential: AdminCredentialHash): Promise<void>;

  // Demo Reset
  resetDemoSession(
    sessionId: string,
    defaultPreferences: UserPreferences,
    seedConversation: Conversation,
    feedbackReports: FeedbackReport[]
  ): Promise<{ activeDocuments: number; conversationsCount: number }>;
}
