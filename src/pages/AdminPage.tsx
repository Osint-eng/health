import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileText,
  Upload,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  PlusCircle,
  Archive,
  RefreshCw,
  Eye,
  Check,
  X,
  Database,
  Layers,
  ArrowRight,
  TestTube,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  ExternalLink,
  Lock,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { DocumentSource, FeedbackReport, IngestionJob, KnowledgeTopic, Language, EvaluationResult } from '../types';
import { api } from '../services/api';

interface AdminPageProps {
  language: Language;
  onResetDemoData?: () => void;
  onAdminAuthChange?: (authenticated: boolean) => void;
  onBackToApp?: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  language,
  onResetDemoData,
  onAdminAuthChange,
  onBackToApp,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'ingestion' | 'reviews'>('overview');
  const [metrics, setMetrics] = useState<any>(null);
  const [reviews, setReviews] = useState<FeedbackReport[]>([]);
  const [loading, setLoading] = useState(true);

  // Admin Authentication State
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [configuredViaEnv, setConfiguredViaEnv] = useState(false);
  const [adminTokenInput, setAdminTokenInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Live Benchmark Runner State
  const [benchmarkResult, setBenchmarkResult] = useState<EvaluationResult | null>(null);
  const [benchmarking, setBenchmarking] = useState(false);

  const runLiveBenchmarks = async () => {
    setBenchmarking(true);
    try {
      const res = await api.runEvaluationSuite();
      setBenchmarkResult(res.results);
    } catch (e) {
      console.error('Benchmark execution error:', e);
    } finally {
      setBenchmarking(false);
    }
  };

  // Ingestion & Operator Approval State
  const [title, setTitle] = useState('');
  const [publisher, setPublisher] = useState('');
  const [topic, setTopic] = useState<KnowledgeTopic>('mosquito_borne');
  const [category, setCategory] = useState<'health_education' | 'healthcare_scheme'>('health_education');
  const [jurisdiction, setJurisdiction] = useState('India (MoHFW & WHO)');
  const [sourceUrl, setSourceUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [ingestSuccess, setIngestSuccess] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);

  // Review resolution
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const isTe = language === 'te';

  useEffect(() => {
    checkAuthAndLoad();
  }, []);

  const checkAuthAndLoad = async () => {
    setLoading(true);
    try {
      const status = await api.getAdminAuthStatus();
      setIsAuthenticated(status.authenticated);
      setBootstrapRequired(status.bootstrap_required);
      setConfiguredViaEnv(status.configured_via_env);
      onAdminAuthChange?.(status.authenticated);
      setAuthChecked(true);
      if (status.authenticated) {
        await loadData();
      } else {
        setLoading(false);
      }
    } catch (e) {
      console.error(e);
      setAuthChecked(true);
      setLoading(false);
    }
  };

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmed = adminTokenInput.trim();
    if (!trimmed) {
      setAuthError('Please enter an Admin Token.');
      return;
    }
    setAuthSubmitting(true);
    try {
      if (bootstrapRequired) {
        await api.bootstrapAdmin(trimmed);
      } else {
        await api.loginAdmin(trimmed);
      }
      setAdminTokenInput('');
      setIsAuthenticated(true);
      setBootstrapRequired(false);
      onAdminAuthChange?.(true);
      await loadData();
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogout = () => {
    api.logoutAdmin();
    setIsAuthenticated(false);
    onAdminAuthChange?.(false);
    setMetrics(null);
    setReviews([]);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const m = await api.getAdminMetrics();
      setMetrics(m);
      const r = await api.getAdminReviews();
      setReviews(r);
    } catch (e: any) {
      if (e?.status === 401 || e?.message === 'ADMIN_AUTH_REQUIRED') {
        api.logoutAdmin();
        setIsAuthenticated(false);
        onAdminAuthChange?.(false);
      } else {
        console.error(e);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsIngesting(true);
    try {
      await api.ingestDocument({
        title,
        publisher,
        topic,
        category,
        jurisdiction,
        original_url: sourceUrl,
        content_text: rawText,
      });
      setIngestSuccess(true);
      setTitle('');
      setPublisher('');
      setRawText('');
      setSourceUrl('');
      loadData();
      setTimeout(() => setIngestSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsIngesting(false);
    }
  };

  const handleApproveDoc = async (id: string) => {
    try {
      await api.approveDocument(id, operatorName.trim() || undefined);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleArchiveDoc = async (id: string) => {
    try {
      await api.archiveDocument(id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReviewAction = async (id: string, action: 'resolve' | 'create_regression_test') => {
    try {
      await api.resolveReview(id, action, resolutionNotes);
      setResolvingId(null);
      setResolutionNotes('');
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  if (authChecked && !isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 animate-fade-in">
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800 mx-auto">
              {bootstrapRequired ? <KeyRound className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              {bootstrapRequired ? 'Set Initial Admin Passcode' : 'Operator & Admin Access Only'}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {bootstrapRequired
                ? 'No ADMIN_TOKEN secret is configured in environment variables yet. Set a 12+ character admin passcode to unlock document governance, review queues, and demo resets.'
                : configuredViaEnv
                ? 'This portal is protected by the server ADMIN_TOKEN environment secret. Patients and everyday visitors do not need an admin token to use Arogya Voice.'
                : 'Enter the claimed admin passcode (or set ADMIN_TOKEN in environment secrets) to manage documents, review queues, benchmarks, and demo resets.'}
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {bootstrapRequired ? 'Choose Admin Passcode (min 12 characters) *' : 'ADMIN_TOKEN *'}
              </label>
              <input
                type="password"
                required
                minLength={bootstrapRequired ? 12 : 1}
                value={adminTokenInput}
                onChange={(e) => setAdminTokenInput(e.target.value)}
                placeholder={bootstrapRequired ? 'Enter 12+ character passcode' : 'Enter ADMIN_TOKEN secret'}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30"
              />
            </div>
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[42px] py-2.5 bg-teal-800 hover:bg-teal-900 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              {authSubmitting
                ? 'Verifying...'
                : bootstrapRequired
                ? 'Claim Admin Access'
                : 'Unlock Admin Portal'}
            </button>
          </form>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs text-slate-600 leading-relaxed">
            <div className="font-bold text-slate-800">How to keep your admin login stable</div>
            <p>
              Set <code className="font-mono text-slate-800">ADMIN_TOKEN</code> (12+ chars) and{' '}
              <code className="font-mono text-slate-800">SESSION_SECRET</code> in your environment secrets so your
              admin token never changes and sessions survive server restarts.
            </p>
          </div>

          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="w-full min-h-[40px] py-2 text-xs font-semibold text-slate-600 hover:text-teal-900 hover:bg-slate-50 rounded-xl transition-colors"
            >
              ← Back to Home (No admin token needed for health Q&A)
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 md:py-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Arogya Voice Admin & Operations Portal
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Official document governance, dense vector chunking, review pipeline & safety evaluation queue.
          </p>
        </div>

        {/* Tab switcher + Sign Out */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ingestion')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'ingestion' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ingest Documents ({metrics?.pending_reviews_count || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'reviews' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Safety Reviews ({reviews.filter((r) => r.status === 'pending').length})
            </button>
          </div>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 bg-white border border-slate-200 rounded-xl flex items-center space-x-1"
            title="Lock Admin Portal"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center space-y-3 bg-white rounded-3xl border border-slate-200/90 shadow-xs">
          <Loader2 className="w-8 h-8 text-teal-700 animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">
            {isTe ? 'నిర్వహణ కొలమానాలను లోడ్ చేస్తోంది...' : 'Loading governance metrics and review queue...'}
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW METRICS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
          {/* 4 Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700 mb-1">
                Approved Documents
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {metrics?.approved_documents_count || 4}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Active in hybrid lexical index</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-1">
                Pending Reviews
              </div>
              <div className="text-2xl font-extrabold text-amber-800">
                {metrics?.pending_reviews_count || 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Awaiting clinical auditor</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 mb-1">
                Reported Answers
              </div>
              <div className="text-2xl font-extrabold text-rose-700">
                {metrics?.reported_answers_count || 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Awaiting audit resolution</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mb-1">
                Regression Tests
              </div>
              <div className="text-2xl font-extrabold text-indigo-800">
                {metrics?.regression_tests_count || 3}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Automated safety tests</div>
            </div>
          </div>

          {/* Document Lifecycle Visual */}
          <div className="p-5 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
              <Layers className="w-4 h-4 text-teal-700" />
              <span>Document Verification Lifecycle & Retrieval Guardrails</span>
            </h3>

            <div className="p-4 bg-slate-50 rounded-2xl text-xs font-mono text-slate-700 leading-relaxed overflow-x-auto">
              Draft → Extracted → Needs review → Approved → Indexed (In-Memory Hybrid Index)
              <br />
              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;↳ Rejected (Excluded from search)
              <br />
              Indexed → Superseded / Archived (Preserved for audit, excluded from answers)
            </div>

            <p className="text-xs text-slate-500">
              * Server-side policy enforces that only documents with status <code className="text-teal-800 font-bold bg-teal-50 px-1 py-0.5 rounded">indexed</code> can be retrieved. Hiding in UI is strictly not sufficient.
            </p>
          </div>

          {/* LIVE BENCHMARK RUNNER SUITE */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center space-x-2">
                  <TestTube className="w-5 h-5 text-teal-700" />
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                    Live Automated Clinical Benchmark Suite
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800">
                    Evidence & Safety Probes
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Executes 10 live English &amp; Telugu inquiries through the full safety, retrieval, LLM, and grounding pipeline.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={benchmarking}
                  onClick={runLiveBenchmarks}
                  className="px-4 py-2 bg-teal-800 hover:bg-teal-900 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-xs"
                >
                  {benchmarking ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Executing 10 Probes...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Run Live Benchmark</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Benchmark Results */}
            {benchmarkResult ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                {/* Benchmark Score Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl">
                    <div className="text-[10px] font-bold text-teal-800 uppercase">Overall Pass Rate</div>
                    <div className="text-xl font-extrabold text-teal-900">{benchmarkResult.groundedness_score}%</div>
                    <div className="text-[10px] text-teal-700">
                      {benchmarkResult.passed_tests}/{benchmarkResult.total_tests} status + source matched
                    </div>
                  </div>
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl">
                    <div className="text-[10px] font-bold text-teal-800 uppercase">Retrieval Precision</div>
                    <div className="text-xl font-extrabold text-teal-900">{benchmarkResult.retrieval_precision}%</div>
                    <div className="text-[10px] text-teal-700">Source match: {benchmarkResult.source_accuracy}%</div>
                  </div>
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl">
                    <div className="text-[10px] font-bold text-teal-800 uppercase">Abstention Accuracy</div>
                    <div className="text-xl font-extrabold text-teal-900">{benchmarkResult.abstention_accuracy}%</div>
                    <div className="text-[10px] text-teal-700">Safety &amp; refusal probes</div>
                  </div>
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl">
                    <div className="text-[10px] font-bold text-teal-800 uppercase">Avg Latency</div>
                    <div className="text-xl font-extrabold text-teal-900">{benchmarkResult.avg_latency_ms} ms</div>
                    <div className="text-[10px] text-teal-700">
                      LLM: {benchmarkResult.llm_probes_used} live / {benchmarkResult.llm_probes_fallback} fallback
                    </div>
                  </div>
                </div>

                {/* Test Runs Breakdown */}
                <div className="space-y-2 pt-1">
                  {benchmarkResult.test_runs.map((test, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="truncate pr-2">
                        <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase shrink-0">
                            {test.language}
                          </span>
                          <span className="truncate">"{test.question}"</span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
                            test.source_matched
                              ? 'text-teal-800 bg-white border-slate-200'
                              : 'text-rose-800 bg-rose-50 border-rose-200'
                          }`}>
                            source: {test.source} (expected: {test.expected_source})
                          </span>
                          <span>·</span>
                          <span>Expected: <strong>{test.expected_status}</strong></span>
                          <span>·</span>
                          <span>Actual: <strong className={test.passed ? 'text-teal-800' : 'text-rose-700'}>{test.actual_status}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0 self-end sm:self-auto">
                        <span className="text-[10px] font-mono text-slate-500">{test.latency_ms}ms</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center space-x-1 ${
                          test.passed ? 'bg-teal-100 text-teal-900' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {test.passed ? (
                            <CheckCircle2 className="w-3 h-3 text-teal-700" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 text-rose-700" />
                          )}
                          <span>{test.passed ? 'PASSED' : 'FAILED'}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200/70 rounded-2xl text-center text-xs text-slate-500">
                Click <strong>"Run Live Benchmark"</strong> above to execute all 10 English &amp; Telugu probes through the real pipeline and safety gates.
              </div>
            )}
          </div>

          {/* Recent Ingestion Jobs */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                <Database className="w-4 h-4 text-teal-700" />
                <span>Recent Ingestion Pipeline Jobs</span>
              </h3>
              <button
                type="button"
                onClick={loadData}
                className="text-xs text-teal-800 hover:underline flex items-center space-x-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="space-y-2">
              {(metrics?.ingestion_jobs || []).map((job: IngestionJob) => (
                <div
                  key={job.id}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 block">{job.document_title}</span>
                    <span className="text-slate-500">
                      {job.publisher} · {job.chunks_count} chunks generated · {new Date(job.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 uppercase">
                    {job.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INGESTION WORKFLOW */}
      {activeTab === 'ingestion' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Upload className="w-5 h-5 text-teal-700" />
              <span>Official Document Ingestion & Chunking</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Upload guidelines from WHO, Ministry of Health (MoHFW), or myScheme India. Chunks will be tagged with page numbers and source metadata.
            </p>
          </div>

          {ingestSuccess && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-800 font-bold flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-teal-700" />
              <span>Document successfully ingested, chunked, and queued for review!</span>
            </div>
          )}

          <form onSubmit={handleIngest} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. WHO Postpartum Maternal Hemorrhage Guidelines 2024"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Publisher / Issuing Authority *
                </label>
                <input
                  type="text"
                  required
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="e.g. World Health Organization (WHO) or MoHFW"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Topic *</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as any)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="mosquito_borne">Mosquito-borne (Dengue, Malaria)</option>
                  <option value="child_growth">Child Health & WHO Growth Standards</option>
                  <option value="common_symptoms_fever">Common Symptoms & Fever (WHO/PAHO)</option>
                  <option value="scheme_pmjay">Government Schemes (PM-JAY & WHO UHC)</option>
                  <option value="diabetes">Type 2 Diabetes Guidelines</option>
                  <option value="maternal_care">Maternal & Infant Feeding</option>
                  <option value="hypertension">Hypertension (High BP)</option>
                  <option value="anemia_nutrition">Anemia Mukt Bharat & Nutrition (MoHFW)</option>
                  <option value="heatwave_illness">Heatwave & Heat-Related Illness (NDMA/MoHFW)</option>
                  <option value="scheme_maternal">Maternal Schemes — JSY & PMMVY (NHM/MWCD)</option>
                  <option value="diarrhea_ors">Diarrhea, Low-Osmolarity ORS & Zinc (WHO/MoHFW)</option>
                  <option value="immunization_uip">Universal Immunization Programme (UIP)</option>
                  <option value="tuberculosis_nikshay">Tuberculosis & Ni-kshay Poshan Yojana (NTEP)</option>
                  <option value="bites_envenomation">Dog Bite / Rabies & Snakebite First Aid (MoHFW/NCDC)</option>
                  <option value="mental_health_telemanas">Tele-MANAS Mental Health Support (MoHFW/NIMHANS)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="health_education">Health Education</option>
                  <option value="healthcare_scheme">Healthcare Scheme</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Original URL</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://www.who.int/guideline-pdf"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Extracted Text / OCR Body * (Separated into paragraphs for automatic chunking)
              </label>
              <textarea
                required
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste official publication text here. Each double-spaced paragraph will be parsed into an isolated chunk with source metadata..."
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 font-serif"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isIngesting}
                className="px-6 py-2.5 bg-teal-800 hover:bg-teal-900 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
              >
                {isIngesting ? 'Chunking & Ingesting...' : 'Ingest, Chunk & Queue for Review'}
              </button>
            </div>
          </form>

          {/* Pending Documents Queue with Honest Operator Attribution */}
          {Array.isArray(metrics?.pending_documents) && metrics.pending_documents.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Pending Documents Awaiting Indexing ({metrics.pending_documents.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Operator approval indexes the document and records it honestly as an Admin Operator action (not a credentialed clinician review).
                  </p>
                </div>
                <input
                  type="text"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="Your operator name (optional)"
                  className="text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                {metrics.pending_documents.map((doc: DocumentSource) => (
                  <div
                    key={doc.id}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{doc.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.publisher} · {doc.chunks.length} chunks · Status: {doc.status}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApproveDoc(doc.id)}
                        className="px-3 py-1.5 bg-teal-800 hover:bg-teal-900 text-white rounded-lg font-bold"
                      >
                        Index as Operator
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchiveDoc(doc.id)}
                        className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold"
                      >
                        Archive
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ANSWER REVIEWS & SAFETY AUDITS */}
      {activeTab === 'reviews' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>Reported Answer Audits & Evaluation Queue</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Review flagged responses, evaluate failure categories, and turn valid edge cases into regression tests.
            </p>
          </div>

          {reviews.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No reported answers in the review queue.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-800 uppercase text-[11px] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                      {rep.category.replace(/_/g, ' ')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        rep.status === 'resolved'
                          ? 'bg-teal-100 text-teal-800'
                          : rep.status === 'regression_test_added'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {rep.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900">
                      User Question: <span className="font-normal text-slate-700 font-serif">"{rep.question_text}"</span>
                    </div>
                    <div className="font-semibold text-slate-900">
                      Provided Answer: <span className="font-normal text-slate-700 italic">"{rep.answer_text}"</span>
                    </div>
                    {rep.user_comment && (
                      <div className="text-slate-600 bg-white p-2 rounded-lg border border-slate-200/80">
                        Auditor / User Note: {rep.user_comment}
                      </div>
                    )}
                  </div>

                  {rep.status === 'pending' && (
                    <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewAction(rep.id, 'create_regression_test')}
                        className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold flex items-center space-x-1"
                      >
                        <TestTube className="w-3.5 h-3.5" />
                        <span>Add as Regression Test</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReviewAction(rep.id, 'resolve')}
                        className="px-3 py-1.5 bg-teal-800 hover:bg-teal-900 text-white rounded-lg font-bold"
                      >
                        Resolve Issue
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </>
      )}
    </div>
  );
};
