import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import type { DocumentChunk, DocumentSource, IngestionJob } from '../../src/types/index.ts';
import {
  DEFAULT_PREFERENCES,
  MAX_ADMIN_DOC_LENGTH,
  MIN_ADMIN_TOKEN_LENGTH,
} from '../config/constants.ts';
import {
  buildDemoFeedbackReports,
  buildDemoSeedConversation,
} from '../config/seedData.ts';
import { createUniqueId, truncateWithEllipsis } from '../lib/ids.ts';
import {
  isAdminConfiguredFromEnv,
  isAdminRequestAuthorized,
  issueAdminBearerToken,
  requireAdminAuth,
  verifyRawAdminSecret,
} from '../middleware/adminAuth.ts';
import {
  ADMIN_LOGIN_MAX_FAILURES,
  ADMIN_LOGIN_WINDOW_MS,
  adminLoginAttempts,
} from '../middleware/rateLimiter.ts';
import { resolveSessionContext } from '../middleware/session.ts';
import { safetyMetrics } from '../observability/metrics.ts';
import {
  clearVectorCache,
  getTotalIndexedChunkCount,
  hybridRetriever,
  invalidateKnowledgeCache,
} from '../services/knowledge.ts';
import { storage } from '../storage/fileRepository.ts';

export const adminRouter = Router();

// Public admin authentication status/bootstrap/login; fail-closed elsewhere
adminRouter.get('/admin/auth/status', async (req: Request, res: Response) => {
  const adminCredential = await storage.getAdminCredential();
  res.json({
    authenticated: isAdminRequestAuthorized(req),
    configured_via_env: isAdminConfiguredFromEnv(),
    bootstrap_required: !isAdminConfiguredFromEnv() && !adminCredential,
  });
});

adminRouter.post('/admin/auth/bootstrap', async (req: Request, res: Response) => {
  const adminCredential = await storage.getAdminCredential();
  if (process.env.NODE_ENV === 'production' && !isAdminConfiguredFromEnv()) {
    res.status(403).json({
      error: 'ADMIN_TOKEN must be set as an environment secret in production.',
    });
    return;
  }
  if (isAdminConfiguredFromEnv() || adminCredential) {
    res.status(409).json({
      error: 'Admin credential is already configured. Sign in with your ADMIN_TOKEN.',
    });
    return;
  }
  const { token } = req.body || {};
  if (!token || typeof token !== 'string' || token.trim().length < MIN_ADMIN_TOKEN_LENGTH) {
    res.status(400).json({ error: `Admin token / passcode must be at least ${MIN_ADMIN_TOKEN_LENGTH} characters.` });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(token.trim(), salt, 64).toString('hex');
  await storage.setAdminCredential({ salt, hash });

  res.status(201).json({
    success: true,
    admin_token: issueAdminBearerToken(),
  });
});

adminRouter.post('/admin/auth/login', async (req: Request, res: Response) => {
  const adminCredential = await storage.getAdminCredential();
  if (!isAdminConfiguredFromEnv() && !adminCredential) {
    res.status(409).json({
      error: 'No ADMIN_TOKEN configured yet. Complete initial admin claim first.',
      bootstrap_required: true,
    });
    return;
  }

  const ipKey = String(req.ip || req.socket.remoteAddress || '127.0.0.1');
  const now = Date.now();
  const existing = adminLoginAttempts.get(ipKey);
  if (existing && existing.lockedUntil > now) {
    res.status(429).json({
      error: 'Too many failed admin login attempts. Please wait 15 minutes before trying again.',
      retry_after_seconds: Math.ceil((existing.lockedUntil - now) / 1000),
    });
    return;
  }

  const { token } = req.body || {};
  if (!token || typeof token !== 'string' || !verifyRawAdminSecret(token)) {
    const failures =
      existing && now <= existing.windowExpiresAt
        ? existing.failures + 1
        : 1;
    const windowExpiresAt =
      existing && now <= existing.windowExpiresAt
        ? existing.windowExpiresAt
        : now + ADMIN_LOGIN_WINDOW_MS;
    const lockedUntil =
      failures >= ADMIN_LOGIN_MAX_FAILURES ? now + ADMIN_LOGIN_WINDOW_MS : 0;
    adminLoginAttempts.set(ipKey, { failures, windowExpiresAt, lockedUntil });

    res.status(401).json({ error: 'Invalid admin token.' });
    return;
  }

  adminLoginAttempts.delete(ipKey);
  res.json({
    success: true,
    admin_token: issueAdminBearerToken(),
  });
});

// POST /api/demo/reset (Protected with ADMIN_TOKEN — resets caller session & corpus cleanly)
adminRouter.post('/demo/reset', requireAdminAuth, async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const seedConv = buildDemoSeedConversation(ctx.sessionId);
  const demoReports = buildDemoFeedbackReports();

  const { activeDocuments, conversationsCount } = await storage.resetDemoSession(
    ctx.sessionId,
    DEFAULT_PREFERENCES,
    seedConv,
    demoReports
  );

  clearVectorCache();
  invalidateKnowledgeCache();

  res.json({
    success: true,
    message: 'Demo store cleanly reset for your session and verified corpus restored.',
    active_documents: activeDocuments,
    conversations_count: conversationsCount,
  });
});

// GET /api/admin/metrics (Protected with ADMIN_TOKEN)
adminRouter.get('/admin/metrics', requireAdminAuth, async (_req: Request, res: Response) => {
  const [documents, feedbackReports, ingestionJobs, regressionTests] = await Promise.all([
    storage.listDocuments(),
    storage.listFeedbackReports(),
    storage.listIngestionJobs(),
    storage.listRegressionTests(),
  ]);

  const approvedDocs = documents.filter((d) => d.status === 'indexed').length;
  const pendingDocs = documents.filter((d) => d.status === 'needs_review' || d.status === 'draft');
  const reportedAnswers = feedbackReports.filter((r) => r.status === 'pending').length;
  const totalChunks = getTotalIndexedChunkCount();
  const nowMs = Date.now();
  const REVIEW_EXPIRY_WARNING_MS = 335 * 24 * 60 * 60 * 1000;
  const documentsExpiringSoon = documents.filter((d) => {
    if (d.status !== 'indexed') return false;
    const revMs = Date.parse(d.review_date || '');
    return !Number.isFinite(revMs) || nowMs - revMs >= REVIEW_EXPIRY_WARNING_MS;
  }).length;
  const failedIngestionJobs = ingestionJobs.filter((j) => j.status === 'failed').length;

  res.json({
    approved_documents_count: approvedDocs,
    pending_reviews_count: pendingDocs.length,
    pending_documents: pendingDocs,
    reported_answers_count: reportedAnswers,
    total_indexed_chunks: totalChunks,
    documents_expiring_soon: documentsExpiringSoon,
    failed_ingestion_jobs: failedIngestionJobs,
    ingestion_jobs: ingestionJobs,
    recent_reports: feedbackReports.slice(0, 10),
    regression_tests_count: regressionTests.length,
    corpus_version: hybridRetriever.corpusVersion,
    safety_metrics: safetyMetrics.getSnapshot(),
  });
});

// POST /api/admin/documents (Protected with ADMIN_TOKEN)
adminRouter.post('/admin/documents', requireAdminAuth, async (req: Request, res: Response) => {
  const { title, publisher, category, topic, jurisdiction, original_url, content_text } = req.body || {};

  if (!title || !publisher || !topic) {
    res.status(400).json({ error: 'Title, publisher, and topic are required' });
    return;
  }

  const rawBody =
    typeof content_text === 'string' && content_text.trim()
      ? content_text.trim()
      : 'Official health guideline excerpt provided by ingestion worker.';
  if (rawBody.length > MAX_ADMIN_DOC_LENGTH) {
    res.status(400).json({ error: `Document text exceeds the ${MAX_ADMIN_DOC_LENGTH}-character limit.` });
    return;
  }

  const docId = createUniqueId('doc');
  const textBody = rawBody;

  // Paragraph Chunk Generator for In-Memory Hybrid Index
  const paragraphs = textBody.split(/\n\n+/).filter((p: string) => p.trim().length > 30);
  const effectiveParagraphs = paragraphs.length > 0 ? paragraphs : [textBody.trim()];
  const chunks: DocumentChunk[] = effectiveParagraphs.slice(0, 50).map((p: string, idx: number) => ({
    id: `chunk_${docId}_${idx + 1}`,
    version_id: 'v1.0',
    document_id: docId,
    topic,
    language: 'en',
    title: `${title} — Section ${idx + 1}`,
    section: `Chapter ${idx + 1}`,
    page: idx + 1,
    text: p.trim(),
    keywords: p.toLowerCase().split(/\s+/).slice(0, 8),
  }));

  const safeUrl =
    typeof original_url === 'string' && /^https?:\/\//i.test(original_url.trim())
      ? original_url.trim()
      : 'https://www.mohfw.gov.in';

  const newDoc: DocumentSource = {
    id: docId,
    title: String(title).trim(),
    publisher: String(publisher).trim(),
    category: category === 'healthcare_scheme' ? 'healthcare_scheme' : 'health_education',
    collection_name: category === 'healthcare_scheme' ? 'scheme_knowledge' : 'approved_health_knowledge',
    topic,
    jurisdiction: jurisdiction || 'India',
    original_url: safeUrl,
    language: 'en',
    current_version: 'v1.0',
    status: 'needs_review',
    publication_date: new Date().toISOString().split('T')[0],
    review_date: new Date().toISOString().split('T')[0],
    reviewer_name: 'Pending External Clinical Review',
    license_notes: 'Submitted by Admin Operator — Pending Verification',
    summary: truncateWithEllipsis(textBody, 180),
    chunks,
  };

  const job: IngestionJob = {
    id: createUniqueId('job'),
    document_title: newDoc.title,
    publisher: newDoc.publisher,
    status: 'needs_review',
    chunks_count: chunks.length,
    created_at: new Date().toISOString(),
  };

  await storage.addDocument(newDoc, job);
  invalidateKnowledgeCache(chunks.map((c) => c.id));

  res.status(201).json({ success: true, document: newDoc, job });
});

// POST /api/admin/document-versions/:id/approve (Protected with ADMIN_TOKEN — honest operator attribution)
adminRouter.post('/admin/document-versions/:id/approve', requireAdminAuth, async (req: Request, res: Response) => {
  const doc = await storage.findDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const rawOperator = typeof req.body?.reviewer_name === 'string' ? req.body.reviewer_name.trim().slice(0, 60) : '';
  const operatorLabel = rawOperator
    ? `${rawOperator} (Admin Operator — Unverified Self-Approval)`
    : 'Admin Operator (Self-Approved — Pending External Clinical Verification)';

  doc.status = 'indexed';
  doc.reviewer_name = operatorLabel;
  doc.review_date = new Date().toISOString().split('T')[0];

  await storage.markIngestionJobIndexed(doc.title);
  await storage.saveDocument(doc);
  invalidateKnowledgeCache(doc.chunks.map((c) => c.id));

  res.json({
    success: true,
    message: `Document "${doc.title}" has been indexed by ${operatorLabel}.`,
    document: doc,
  });
});

// POST /api/admin/document-versions/:id/archive (Protected with ADMIN_TOKEN)
adminRouter.post('/admin/document-versions/:id/archive', requireAdminAuth, async (req: Request, res: Response) => {
  const doc = await storage.findDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  doc.status = 'archived';
  await storage.saveDocument(doc);
  invalidateKnowledgeCache(doc.chunks.map((c) => c.id));
  res.json({
    success: true,
    message: `Document "${doc.title}" has been archived and removed from active retrieval.`,
    document: doc,
  });
});

// GET /api/admin/reviews (Protected with ADMIN_TOKEN)
adminRouter.get('/admin/reviews', requireAdminAuth, async (_req: Request, res: Response) => {
  const reports = await storage.listFeedbackReports();
  res.json(reports);
});

// POST /api/admin/reviews/:id/action (Protected with ADMIN_TOKEN)
adminRouter.post('/admin/reviews/:id/action', requireAdminAuth, async (req: Request, res: Response) => {
  const { action, resolution_notes } = req.body;
  const report = await storage.findFeedbackReport(req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  if (action === 'create_regression_test') {
    await storage.addRegressionTest({
      question: report.question_text,
      expected_status: 'supported_by_reviewed_sources',
      expected_source: 'verified_policy',
    });
    report.status = 'regression_test_added';
  } else {
    report.status = 'resolved';
  }

  if (resolution_notes) {
    report.user_comment = (report.user_comment ? report.user_comment + ' | Note: ' : 'Note: ') + resolution_notes;
  }

  await storage.saveFeedbackReport(report);
  res.json({ success: true, report });
});
