import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Layers,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { TELUGU_APPROVED_PASSAGES } from '../data/reviewedKnowledge';
import { api } from '../services/api';
import { DocumentChunk, DocumentSource, KnowledgeTopic, Language } from '../types';

interface KnowledgeBasePageProps {
  language: Language;
  onAskAboutArticle: (article: DocumentSource) => void;
}

type InspectorMode = 'chunks' | 'raw_json' | 'raw_text';
type CategoryFilter = 'all' | 'health_education' | 'healthcare_scheme';

const TOPIC_LABELS: Record<KnowledgeTopic, { en: string; te: string }> = {
  mosquito_borne: { en: 'Mosquito-Borne Diseases', te: 'దోమల ద్వారా వచ్చే వ్యాధులు' },
  child_growth: { en: 'Child Growth Standards', te: 'పిల్లల పెరుగుదల ప్రమాణాలు' },
  common_symptoms_fever: { en: 'Fever & Common Symptoms', te: 'జ్వరం & సాధారణ లక్షణాలు' },
  scheme_pmjay: { en: 'Ayushman Bharat PM-JAY', te: 'ఆయుష్మాన్ భారత్ PM-JAY' },
  diabetes: { en: 'Type 2 Diabetes', te: 'టైప్ 2 మధుమేహం' },
  maternal_care: { en: 'Maternal & Infant Care', te: 'తల్లి & శిశు సంరక్షణ' },
  hypertension: { en: 'Hypertension', te: 'అధిక రక్తపోటు' },
  anemia_nutrition: { en: 'Anemia Mukt Bharat', te: 'అనీమియా ముక్త్ భారత్' },
  heatwave_illness: { en: 'Heatwave & Heat Illness', te: 'వడగాల్పు & ఎండదెబ్బ' },
  scheme_maternal: { en: 'Maternal Schemes (JSY / PMMVY)', te: 'మాతృ పథకాలు (JSY / PMMVY)' },
  diarrhea_ors: { en: 'Diarrhea, ORS & Zinc', te: 'డయేరియా, ఓఆర్ఎస్ & జింక్' },
  immunization_uip: { en: 'Universal Immunization (UIP)', te: 'సార్వత్రిక టీకా కార్యక్రమం (UIP)' },
  tuberculosis_nikshay: { en: 'Tuberculosis & Ni-kshay', te: 'క్షయ (TB) & నిక్షయ్ పోషణ్' },
  bites_envenomation: { en: 'Dog Bite, Rabies & Snakebite', te: 'కుక్కకాటు, రేబిస్ & పాముకాటు' },
  mental_health_telemanas: { en: 'Mental Health (Tele-MANAS)', te: 'మానసిక ఆరోగ్యం (టెలి-మానస్)' },
};

function formatRawDocumentText(doc: DocumentSource): string {
  const header = [
    `DOCUMENT ID: ${doc.id}`,
    `TITLE: ${doc.title}`,
    `PUBLISHER: ${doc.publisher}`,
    `COLLECTION: ${doc.collection_name} | CATEGORY: ${doc.category}`,
    `TOPIC: ${doc.topic} | JURISDICTION: ${doc.jurisdiction}`,
    `VERSION: ${doc.current_version} | STATUS: ${doc.status}`,
    `PUBLISHED: ${doc.publication_date} | REVIEWED: ${doc.review_date}`,
    `REVIEWER: ${doc.reviewer_name}`,
    `SOURCE URL: ${doc.original_url}`,
    `LICENSE: ${doc.license_notes}`,
    '',
    'SUMMARY:',
    doc.summary,
    '',
    `STRUCTURED CHUNKS (${doc.chunks.length}):`,
    '='.repeat(72),
  ].join('\n');

  const body = doc.chunks
    .map((chunk, index) =>
      [
        `[${String(index + 1).padStart(2, '0')}] ${chunk.title}`,
        `Chunk ID: ${chunk.id} | Version: ${chunk.version_id} | Section: ${chunk.section} | Page: ${chunk.page}`,
        '',
        chunk.text,
        '',
        `Keywords: ${chunk.keywords.join(', ')}`,
      ].join('\n')
    )
    .join(`\n${'-'.repeat(72)}\n`);

  return `${header}\n${body}`;
}

export const KnowledgeBasePage: React.FC<KnowledgeBasePageProps> = ({
  language,
  onAskAboutArticle,
}) => {
  const [documents, setDocuments] = useState<DocumentSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [docSearch, setDocSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>('chunks');
  const [chunkSearch, setChunkSearch] = useState('');
  const [rawChunkIds, setRawChunkIds] = useState<Record<string, boolean>>({});
  const [showTeluguCompanion, setShowTeluguCompanion] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isTe = language === 'te';

  const loadDocuments = async () => {
    setLoading(true);
    setError(null);
    try {
      const docs = await api.getLibraryArticles('all', '');
      setDocuments(docs);
      if (docs.length > 0) {
        setSelectedDocId((prev) => (prev && docs.some((d) => d.id === prev) ? prev : docs[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reviewed knowledge base.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const totalChunksCount = useMemo(
    () => documents.reduce((acc, doc) => acc + doc.chunks.length, 0),
    [documents]
  );

  const availableTopics = useMemo(() => {
    const seen = new Set<KnowledgeTopic>();
    documents.forEach((d) => seen.add(d.topic));
    return Array.from(seen);
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== 'all' && doc.category !== categoryFilter) {
        return false;
      }
      if (topicFilter !== 'all' && doc.topic !== topicFilter) {
        return false;
      }
      if (!q) return true;

      const docMatches =
        doc.id.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.publisher.toLowerCase().includes(q) ||
        doc.jurisdiction.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.topic.toLowerCase().includes(q);

      if (docMatches) return true;

      return doc.chunks.some(
        (chunk) =>
          chunk.id.toLowerCase().includes(q) ||
          chunk.title.toLowerCase().includes(q) ||
          chunk.section.toLowerCase().includes(q) ||
          chunk.text.toLowerCase().includes(q) ||
          chunk.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [documents, docSearch, categoryFilter, topicFilter]);

  useEffect(() => {
    if (filteredDocuments.length === 0) return;
    if (!selectedDocId || !filteredDocuments.some((d) => d.id === selectedDocId)) {
      setSelectedDocId(filteredDocuments[0].id);
    }
  }, [filteredDocuments, selectedDocId]);

  const selectedDoc = useMemo(
    () => filteredDocuments.find((d) => d.id === selectedDocId) || null,
    [filteredDocuments, selectedDocId]
  );

  useEffect(() => {
    setChunkSearch('');
    setRawChunkIds({});
  }, [selectedDocId]);

  const filteredChunks = useMemo(() => {
    if (!selectedDoc) return [];
    const q = chunkSearch.trim().toLowerCase();
    if (!q) return selectedDoc.chunks;
    return selectedDoc.chunks.filter(
      (chunk) =>
        chunk.id.toLowerCase().includes(q) ||
        chunk.title.toLowerCase().includes(q) ||
        chunk.section.toLowerCase().includes(q) ||
        chunk.text.toLowerCase().includes(q) ||
        chunk.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  }, [selectedDoc, chunkSearch]);

  const teluguCompanion = useMemo(() => {
    if (!selectedDoc) return null;
    return TELUGU_APPROVED_PASSAGES.find((entry) => entry.topic === selectedDoc.topic) || null;
  }, [selectedDoc]);

  const rawJsonString = useMemo(
    () => (selectedDoc ? JSON.stringify(selectedDoc, null, 2) : ''),
    [selectedDoc]
  );

  const rawTextString = useMemo(
    () => (selectedDoc ? formatRawDocumentText(selectedDoc) : ''),
    [selectedDoc]
  );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted browser frame; ignore silently
    }
  };

  const toggleChunkRaw = (chunkId: string) => {
    setRawChunkIds((prev) => ({ ...prev, [chunkId]: !prev[chunkId] }));
  };

  const handleAskGuideline = (doc: DocumentSource) => {
    onAskAboutArticle(doc);
  };

  const resetFilters = () => {
    setDocSearch('');
    setCategoryFilter('all');
    setTopicFilter('all');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-[#dce4e2]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#0d5c58]">
            <Database className="w-3.5 h-3.5" />
            <span>
              {isTe ? 'ఆమోదించబడిన జ్ఞాన కోశం' : 'Reviewed Evidence Corpus'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#132a29]">
            {isTe ? 'నాలెడ్జ్ బేస్ ఇన్‌స్పెక్టర్' : 'Knowledge Base Viewer'}
          </h1>
          <p className="text-sm text-[#4a6664] max-w-2xl">
            {isTe
              ? 'అసలు ప్రభుత్వ & WHO మార్గదర్శక పత్రాలు, సంస్కరణ మెటాడేటా మరియు నిర్మాణాత్మక విభాగాలను (chunks) పరిశీలించండి.'
              : 'Inspect the raw Government and WHO guideline records alongside every structured retrieval chunk indexed behind the Evidence Gate.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[#4a6664]">
          <div className="font-mono tabular-nums text-[#132a29]">
            <span className="font-semibold">{documents.length}</span>{' '}
            {isTe ? 'మార్గదర్శకాలు' : 'guidelines'}
            <span className="mx-2 text-[#b8c7c4]">·</span>
            <span className="font-semibold">{totalChunksCount}</span>{' '}
            {isTe ? 'విభాగాలు' : 'chunks'}
            <span className="mx-2 text-[#b8c7c4]">·</span>
            <span>{isTe ? '2 సేకరణలు' : '2 collections'}</span>
          </div>
          <button
            type="button"
            onClick={loadDocuments}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132a29] bg-white border border-[#dce4e2] rounded-lg hover:border-[#0d5c58] hover:text-[#0d5c58] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isTe ? 'రీఫ్రెష్' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-6">
          <div className="lg:col-span-4 border border-[#dce4e2] bg-white rounded-xl p-4 space-y-3">
            <div className="h-9 bg-[#eef3f2] rounded-lg animate-pulse" />
            <div className="h-8 bg-[#eef3f2] rounded-lg animate-pulse" />
            {[1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="h-16 bg-[#f4f7f6] rounded-lg animate-pulse" />
            ))}
          </div>
          <div className="lg:col-span-8 border border-[#dce4e2] bg-white rounded-xl p-6 space-y-4">
            <div className="h-7 w-2/3 bg-[#eef3f2] rounded animate-pulse" />
            <div className="h-4 w-full bg-[#f4f7f6] rounded animate-pulse" />
            <div className="h-4 w-5/6 bg-[#f4f7f6] rounded animate-pulse" />
            <div className="h-40 bg-[#f4f7f6] rounded-lg animate-pulse mt-4" />
          </div>
        </div>
      ) : error ? (
        <div className="mt-6 border border-red-200 bg-red-50/70 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-red-900">
              {isTe ? 'మార్గదర్శకాలను లోడ్ చేయడంలో లోపం' : 'Unable to load indexed guidelines'}
            </h2>
            <p className="text-sm text-red-800 mt-1">{error}</p>
          </div>
          <button
            type="button"
            onClick={loadDocuments}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0d5c58] rounded-lg hover:bg-[#094744] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTe ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-6 items-start">
          {/* Left Pane: Guideline Directory */}
          <aside className="lg:col-span-4 border border-[#dce4e2] bg-white rounded-xl overflow-hidden lg:sticky lg:top-6">
            <div className="p-4 border-b border-[#eef3f2] space-y-3">
              {/* Search Box */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#4a6664] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder={
                    isTe
                      ? 'శీర్షిక, ప్రచురణకర్త, కీవర్డ్ ద్వారా వెతకండి...'
                      : 'Search title, publisher, chunk text, keyword...'
                  }
                  aria-label={isTe ? 'మార్గదర్శకాలను వెతకండి' : 'Search guidelines'}
                  className="w-full pl-9 pr-8 py-2 text-sm text-[#132a29] bg-[#f8faf9] border border-[#dce4e2] rounded-lg focus:outline-none focus:border-[#0d5c58]"
                />
                {docSearch && (
                  <button
                    type="button"
                    onClick={() => setDocSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4a6664] hover:text-[#132a29] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Category Segmented Filter */}
              <div className="flex items-center gap-1 p-1 bg-[#f4f7f6] rounded-lg border border-[#e3eae8]">
                {(
                  [
                    { id: 'all', en: 'All', te: 'అన్నీ' },
                    { id: 'health_education', en: 'Health', te: 'ఆరోగ్యం' },
                    { id: 'healthcare_scheme', en: 'Schemes', te: 'పథకాలు' },
                  ] as const
                ).map((cat) => {
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-[#0d5c58] border border-[#dce4e2] shadow-2xs'
                          : 'text-[#4a6664] hover:text-[#132a29]'
                      }`}
                    >
                      {isTe ? cat.te : cat.en}
                    </button>
                  );
                })}
              </div>

              {/* Topic Select */}
              <div className="flex items-center justify-between gap-2">
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  aria-label={isTe ? 'అంశం వారీగా ఫిల్టర్' : 'Filter by topic'}
                  className="w-full px-2.5 py-1.5 text-xs text-[#132a29] bg-[#f8faf9] border border-[#dce4e2] rounded-lg focus:outline-none focus:border-[#0d5c58]"
                >
                  <option value="all">
                    {isTe ? 'అన్ని అంశాలు' : 'All topics'} ({availableTopics.length})
                  </option>
                  {availableTopics.map((topic) => (
                    <option key={topic} value={topic}>
                      {isTe
                        ? TOPIC_LABELS[topic]?.te || topic
                        : TOPIC_LABELS[topic]?.en || topic}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-mono tabular-nums text-[#4a6664] whitespace-nowrap shrink-0">
                  {filteredDocuments.length}/{documents.length}
                </span>
              </div>
            </div>

            {/* Document List */}
            {filteredDocuments.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm font-medium text-[#132a29]">
                  {isTe ? 'సరిపోయే మార్గదర్శకాలు లేవు' : 'No matching guidelines found'}
                </p>
                <p className="text-xs text-[#4a6664]">
                  {isTe
                    ? 'మీ శోధన పదాలను లేదా ఫిల్టర్లను మార్చండి.'
                    : 'Adjust your search query or clear the active category/topic filters.'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 text-xs font-semibold text-[#0d5c58] border border-[#0d5c58]/40 rounded-lg hover:bg-[#eef6f5] transition-colors cursor-pointer"
                >
                  {isTe ? 'ఫిల్టర్లను రీసెట్ చేయండి' : 'Reset filters'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#eef3f2] max-h-[68vh] overflow-y-auto">
                {filteredDocuments.map((doc) => {
                  const isSelected = doc.id === selectedDoc?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#ebf5f4]'
                          : 'bg-white hover:bg-[#f8faf9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-sm font-semibold leading-snug line-clamp-2 ${
                            isSelected ? 'text-[#0a4a47]' : 'text-[#132a29]'
                          }`}
                        >
                          {doc.title}
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs text-[#4a6664] truncate">
                        {doc.publisher}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#5b7674]">
                        <span>{doc.jurisdiction}</span>
                        <span>·</span>
                        <span>
                          {doc.chunks.length} {isTe ? 'విభాగాలు' : 'chunks'}
                        </span>
                        <span>·</span>
                        <span>{doc.current_version}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Pane: Guideline Metadata, Structured Chunks & Raw View */}
          <section className="lg:col-span-8 space-y-5 min-w-0">
            {!selectedDoc ? (
              <div className="border border-[#dce4e2] bg-white rounded-xl p-10 text-center space-y-3">
                <p className="text-base font-semibold text-[#132a29]">
                  {isTe ? 'ఎంచుకున్న మార్గదర్శకం లేదు' : 'Select a guideline to inspect'}
                </p>
                <p className="text-sm text-[#4a6664]">
                  {isTe
                    ? 'వివరాలు మరియు విభాగాలను చూడటానికి ఎడమ వైపు నుండి ఒక పత్రాన్ని ఎంచుకోండి.'
                    : 'Choose any reviewed Government or WHO document from the directory to view its raw record and structured chunks.'}
                </p>
              </div>
            ) : (
              <>
                {/* Document Metadata Header */}
                <div className="border border-[#dce4e2] bg-white rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#4a6664]">
                    <div className="truncate">
                      <span>{selectedDoc.collection_name}</span>
                      <span className="mx-1.5 text-[#b8c7c4]">/</span>
                      <span className="text-[#0d5c58] font-medium">{selectedDoc.id}</span>
                    </div>
                    <div className="tabular-nums whitespace-nowrap shrink-0">
                      <span className="text-[#16a34a] font-semibold uppercase">
                        {selectedDoc.status}
                      </span>
                      <span className="mx-1.5 text-[#b8c7c4]">·</span>
                      <span>{selectedDoc.current_version}</span>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#132a29] leading-snug">
                      {selectedDoc.title}
                    </h2>
                    <p className="mt-2 text-sm text-[#355250] leading-relaxed">
                      {selectedDoc.summary}
                    </p>
                  </div>

                  {/* Clean Metadata Table-Grid (No nested card sandwiches or pill spam) */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 pt-4 border-t border-[#eef3f2] text-xs">
                    <div>
                      <dt className="text-[#5b7674] uppercase tracking-wider font-semibold text-[11px]">
                        {isTe ? 'ప్రచురణకర్త' : 'Publisher'}
                      </dt>
                      <dd className="mt-0.5 text-[#132a29] font-medium">{selectedDoc.publisher}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5b7674] uppercase tracking-wider font-semibold text-[11px]">
                        {isTe ? 'అధికార పరిధి & అంశం' : 'Jurisdiction · Topic'}
                      </dt>
                      <dd className="mt-0.5 text-[#132a29] font-medium">
                        {selectedDoc.jurisdiction} ·{' '}
                        {isTe
                          ? TOPIC_LABELS[selectedDoc.topic]?.te || selectedDoc.topic
                          : TOPIC_LABELS[selectedDoc.topic]?.en || selectedDoc.topic}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#5b7674] uppercase tracking-wider font-semibold text-[11px]">
                        {isTe ? 'ప్రచురణ · సమీక్ష తేదీ' : 'Published · Reviewed'}
                      </dt>
                      <dd className="mt-0.5 text-[#132a29] font-mono tabular-nums">
                        {selectedDoc.publication_date} · {selectedDoc.review_date}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#5b7674] uppercase tracking-wider font-semibold text-[11px]">
                        {isTe ? 'సమీక్షకులు' : 'Clinical Reviewer'}
                      </dt>
                      <dd className="mt-0.5 text-[#132a29] font-medium">
                        {selectedDoc.reviewer_name}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[#5b7674] uppercase tracking-wider font-semibold text-[11px]">
                        {isTe ? 'లైసెన్స్ & వర్గం' : 'License & Source Note'}
                      </dt>
                      <dd className="mt-0.5 text-[#132a29]">{selectedDoc.license_notes}</dd>
                    </div>
                  </dl>

                  {/* Action & Mode Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-[#eef3f2]">
                    {/* Inspector Mode Switcher */}
                    <div
                      role="tablist"
                      aria-label={isTe ? 'వీక్షణ మోడ్' : 'Inspector view mode'}
                      className="inline-flex items-center p-1 bg-[#f4f7f6] border border-[#e3eae8] rounded-lg self-start"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectorMode === 'chunks'}
                        onClick={() => setInspectorMode('chunks')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          inspectorMode === 'chunks'
                            ? 'bg-white text-[#0d5c58] border border-[#dce4e2] shadow-2xs'
                            : 'text-[#4a6664] hover:text-[#132a29]'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          {isTe ? 'నిర్మాణాత్మక విభాగాలు' : 'Structured Chunks'} (
                          <span className="font-mono tabular-nums">{selectedDoc.chunks.length}</span>)
                        </span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectorMode === 'raw_text'}
                        onClick={() => setInspectorMode('raw_text')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          inspectorMode === 'raw_text'
                            ? 'bg-white text-[#0d5c58] border border-[#dce4e2] shadow-2xs'
                            : 'text-[#4a6664] hover:text-[#132a29]'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{isTe ? 'అసలు పాఠ్యం' : 'Raw Guideline'}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectorMode === 'raw_json'}
                        onClick={() => setInspectorMode('raw_json')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          inspectorMode === 'raw_json'
                            ? 'bg-white text-[#0d5c58] border border-[#dce4e2] shadow-2xs'
                            : 'text-[#4a6664] hover:text-[#132a29]'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>{isTe ? 'JSON రికార్డు' : 'Raw JSON'}</span>
                      </button>
                    </div>

                    {/* External Source & Ask Question */}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={selectedDoc.original_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132a29] bg-white border border-[#dce4e2] rounded-lg hover:border-[#0d5c58] hover:text-[#0d5c58] transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isTe ? 'అసలు మూలం' : 'Official URL'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleAskGuideline(selectedDoc)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0d5c58] rounded-lg hover:bg-[#094744] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{isTe ? 'ఈ పత్రంపై ప్రశ్న అడగండి' : 'Ask About Guideline'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Telugu Verified Companion Summary (when available) */}
                {teluguCompanion && (
                  <div className="border border-[#dce4e2] bg-white rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowTeluguCompanion((prev) => !prev)}
                      className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#f8faf9] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-mono uppercase tracking-wider text-[#0d5c58] font-semibold">
                          {isTe ? 'తెలుగు ఆమోదిత సారాంశం' : 'Telugu Verified Companion Passage'}
                        </span>
                        <p className="text-sm font-medium text-[#132a29] font-telugu truncate mt-0.5">
                          {teluguCompanion.title}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#0d5c58] whitespace-nowrap shrink-0">
                        {showTeluguCompanion
                          ? isTe
                            ? 'దాచు'
                            : 'Hide'
                          : isTe
                            ? 'చూడు'
                            : 'Inspect'}
                      </span>
                    </button>
                    {showTeluguCompanion && (
                      <div className="px-5 pb-4 pt-2 border-t border-[#eef3f2] space-y-2 font-telugu text-sm text-[#1f3b39]">
                        <p className="font-semibold text-[#132a29]">{teluguCompanion.short_answer}</p>
                        <p className="text-[#355250] leading-relaxed">{teluguCompanion.detail}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Mode 1: Structured Chunks */}
                {inspectorMode === 'chunks' && (
                  <div className="border border-[#dce4e2] bg-white rounded-xl overflow-hidden">
                    {/* Chunk Filter Toolbar */}
                    <div className="px-5 py-3.5 border-b border-[#eef3f2] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#fbfdfc]">
                      <div className="relative flex-1 max-w-md">
                        <Search className="w-3.5 h-3.5 text-[#4a6664] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={chunkSearch}
                          onChange={(e) => setChunkSearch(e.target.value)}
                          placeholder={
                            isTe
                              ? 'ఈ పత్రంలోని విభాగాలు లేదా కీవర్డ్‌లను ఫిల్టర్ చేయండి...'
                              : 'Filter chunks by section, ID, text, or keyword...'
                          }
                          aria-label={isTe ? 'విభాగాలను ఫిల్టర్ చేయండి' : 'Filter document chunks'}
                          className="w-full pl-8 pr-7 py-1.5 text-xs text-[#132a29] bg-white border border-[#dce4e2] rounded-lg focus:outline-none focus:border-[#0d5c58]"
                        />
                        {chunkSearch && (
                          <button
                            type="button"
                            onClick={() => setChunkSearch('')}
                            aria-label="Clear chunk filter"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#4a6664] hover:text-[#132a29] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#4a6664] whitespace-nowrap shrink-0">
                        {isTe ? 'చూపిస్తున్నవి' : 'Showing'} {filteredChunks.length}{' '}
                        {isTe ? 'లో' : 'of'} {selectedDoc.chunks.length}{' '}
                        {isTe ? 'విభాగాలు' : 'chunks'}
                      </span>
                    </div>

                    {filteredChunks.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <p className="text-sm font-medium text-[#132a29]">
                          {isTe ? 'సరిపోయే విభాగాలు లేవు' : 'No chunks match this filter'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setChunkSearch('')}
                          className="text-xs font-semibold text-[#0d5c58] hover:underline cursor-pointer"
                        >
                          {isTe ? 'విభాగ ఫిల్టర్ క్లియర్ చేయండి' : 'Clear chunk filter'}
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#eef3f2]">
                        {filteredChunks.map((chunk: DocumentChunk, idx: number) => {
                          const showChunkJson = Boolean(rawChunkIds[chunk.id]);
                          const copyId = `chunk-${chunk.id}`;
                          return (
                            <article key={chunk.id} className="p-5 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-baseline gap-2">
                                    <span className="text-xs font-mono tabular-nums text-[#0d5c58] font-semibold">
                                      #{String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <h3 className="text-base font-semibold text-[#132a29] leading-snug">
                                      {chunk.title}
                                    </h3>
                                  </div>
                                  <div className="text-xs font-mono tabular-nums text-[#5b7674] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span>{chunk.id}</span>
                                    <span>·</span>
                                    <span>{chunk.section}</span>
                                    <span>·</span>
                                    <span>p. {chunk.page}</span>
                                    <span>·</span>
                                    <span>{chunk.version_id}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleChunkRaw(chunk.id)}
                                    className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                      showChunkJson
                                        ? 'bg-[#0f172a] text-white border-[#0f172a]'
                                        : 'bg-white text-[#4a6664] border-[#dce4e2] hover:text-[#132a29] hover:border-[#0d5c58]'
                                    }`}
                                  >
                                    {showChunkJson ? 'Text' : 'JSON'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(
                                        copyId,
                                        showChunkJson
                                          ? JSON.stringify(chunk, null, 2)
                                          : chunk.text
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#4a6664] bg-white border border-[#dce4e2] rounded hover:text-[#132a29] hover:border-[#0d5c58] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    {copiedKey === copyId ? (
                                      <>
                                        <Check className="w-3 h-3 text-[#16a34a]" />
                                        <span className="text-[#16a34a]">
                                          {isTe ? 'కాపీ అయింది' : 'Copied'}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>{isTe ? 'కాపీ' : 'Copy'}</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {showChunkJson ? (
                                <pre className="bg-[#0f172a] text-[#e2e8f0] font-mono text-xs leading-relaxed rounded-lg p-4 overflow-x-auto">
                                  {JSON.stringify(chunk, null, 2)}
                                </pre>
                              ) : (
                                <p className="text-sm text-[#1f3b39] leading-relaxed">
                                  {chunk.text}
                                </p>
                              )}

                              <div className="pt-1 text-xs text-[#4a6664] flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5b7674]">
                                  {isTe ? 'కీవర్డ్స్:' : 'Indexed Keywords:'}
                                </span>
                                <span className="font-mono text-[11px] text-[#355250]">
                                  {chunk.keywords.join(' · ')}
                                </span>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Mode 2: Raw Extracted Guideline Text */}
                {inspectorMode === 'raw_text' && (
                  <div className="border border-[#dce4e2] bg-white rounded-xl overflow-hidden">
                    <div className="px-5 py-3 border-b border-[#eef3f2] flex items-center justify-between gap-3 bg-[#fbfdfc]">
                      <div className="text-xs font-mono tabular-nums text-[#4a6664]">
                        {selectedDoc.id}.txt · {rawTextString.length.toLocaleString()} chars ·{' '}
                        {selectedDoc.chunks.length} chunks
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('raw-text', rawTextString)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#132a29] bg-white border border-[#dce4e2] rounded-lg hover:border-[#0d5c58] hover:text-[#0d5c58] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'raw-text' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#16a34a]" />
                            <span className="text-[#16a34a]">
                              {isTe ? 'కాపీ అయింది' : 'Copied'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isTe ? 'పాఠ్యం కాపీ' : 'Copy Raw Text'}</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-5 text-xs sm:text-[13px] font-mono leading-relaxed text-[#132a29] bg-[#f8faf9] whitespace-pre-wrap overflow-x-auto">
                      {rawTextString}
                    </pre>
                  </div>
                )}

                {/* Mode 3: Raw JSON Record */}
                {inspectorMode === 'raw_json' && (
                  <div className="border border-[#dce4e2] bg-[#0f172a] rounded-xl overflow-hidden">
                    <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-[#0b1220]">
                      <div className="text-xs font-mono tabular-nums text-slate-300">
                        {selectedDoc.id}.json · {rawJsonString.split('\n').length} lines ·{' '}
                        {rawJsonString.length.toLocaleString()} chars
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('raw-json', rawJsonString)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'raw-json' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">
                              {isTe ? 'కాపీ అయింది' : 'Copied'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isTe ? 'JSON కాపీ' : 'Copy Raw JSON'}</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-5 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto max-h-[70vh]">
                      {rawJsonString}
                    </pre>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
