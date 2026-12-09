import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  ShieldAlert,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Stethoscope,
  Loader2,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { api } from '../services/api';
import { useFirebase } from '../contexts/FirebaseContext';

interface DocumentAnalyzerPageProps {
  language: Language;
  onOpenAuth: () => void;
  onAskArogya: (query: string) => void;
}

interface AnalysisResult {
  model: string;
  file_name: string;
  mime_type: string;
  document_type: string;
  summary: string;
  key_points: string[];
  extracted_items: Array<{ label: string; value: string; section?: string }>;
  answer: string;
  limitations: string;
  questions_to_ask_doctor: string[];
  safety_warning: string;
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.pptx'];

export const DocumentAnalyzerPage: React.FC<DocumentAnalyzerPageProps> = ({
  language,
  onOpenAuth,
  onAskArogya,
}) => {
  const isTe = language === 'te';
  const { firebaseUser, saveRecordToCloud } = useFirebase();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);
  const [savedCloudId, setSavedCloudId] = useState<string | null>(null);

  const handleFilePick = (file: File | null) => {
    setErrorMsg(null);
    setResult(null);
    setSavedCloudId(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const isValidExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!isValidExt) {
      setErrorMsg(
        isTe
          ? 'దయచేసి .pdf, .docx, .xlsx లేదా .pptx ఫైల్‌ను మాత్రమే అప్‌లోడ్ చేయండి.'
          : 'Unsupported file format. Upload .pdf, .docx, .xlsx, or .pptx files only.'
      );
      setSelectedFile(null);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg(
        isTe ? 'ఫైల్ పరిమాణం 20 MB కంటే తక్కువగా ఉండాలి.' : 'Maximum file size is 20 MB.'
      );
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed reading selected file'));
      reader.readAsDataURL(file);
    });

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg(
        isTe ? 'ముందుగా ఒక పత్రాన్ని ఎంచుకోండి.' : 'Select a PDF, Word, Excel, or PowerPoint file first.'
      );
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    setSavedCloudId(null);

    try {
      const base64 = await readFileAsBase64(selectedFile);
      const data = await api.analyzeDocument({
        fileName: selectedFile.name,
        mimeType: selectedFile.type || 'application/octet-stream',
        fileBase64: base64,
        question: question.trim() || undefined,
        language,
      });
      setResult(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Document analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveToCloud = async () => {
    if (!result) return;
    if (!firebaseUser) {
      onOpenAuth();
      return;
    }
    setSavingCloud(true);
    try {
      const summaryText = [
        `Type: ${result.document_type}`,
        result.summary,
        result.key_points.length > 0 ? `Key Points:\n- ${result.key_points.join('\n- ')}` : '',
        result.answer ? `Q&A: ${result.answer}` : '',
        result.limitations ? `Limitations: ${result.limitations}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const id = await saveRecordToCloud({
        recordType: 'doc_analysis',
        title: `${result.file_name} (${result.document_type})`,
        summary: summaryText,
        sourceName: result.file_name,
        language,
      });
      setSavedCloudId(id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save analysis to Firebase.');
    } finally {
      setSavingCloud(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6 animate-fade-in">
      {/* Header & Upload Workspace */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-5">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/70 text-teal-800 text-[11px] font-bold uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            <span>{isTe ? 'పత్రాల విశ్లేషణ' : 'Grounded Document Analyzer'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {isTe ? 'ఆరోగ్య పత్రాలు & ఫైళ్ళ విశ్లేషణ' : 'Analyze Documents & Health Files'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            {isTe
              ? 'PDF, DOCX, XLSX లేదా PPTX పత్రాలను అప్‌లోడ్ చేసి ముఖ్య అంశాలు, పట్టికలు మరియు స్పష్టమైన సారాంశాన్ని పొందండి (రోగ నిర్ధారణ చేయదు).'
              : 'Upload PDF, Word, Excel, or PowerPoint files to summarize key points, extract structured data tables, and ask grounded questions.'}
          </p>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilePick(e.dataTransfer.files?.[0] || null);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-2xl p-6 text-center cursor-pointer bg-slate-50/70 hover:bg-teal-50/30 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx"
              onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              className="hidden"
            />
            {selectedFile ? (
              <div className="flex items-center justify-center space-x-3">
                <FileText className="w-6 h-6 text-teal-700 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-bold text-slate-900">{selectedFile.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFilePick(null);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg"
                  aria-label="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Upload className="w-7 h-7 text-teal-700 mx-auto" />
                <div className="text-xs sm:text-sm font-bold text-slate-800">
                  {isTe
                    ? 'ఫైల్‌ను ఇక్కడ డ్రాప్ చేయండి లేదా ఎంచుకోవడానికి క్లిక్ చేయండి'
                    : 'Click to choose a file or drag and drop here'}
                </div>
                <div className="text-[11px] text-slate-500">
                  PDF, DOCX, XLSX, PPTX · Max 20 MB
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                isTe
                  ? 'ఈ పత్రం గురించి ప్రశ్న అడగండి (ఐచ్ఛికం)...'
                  : 'Optional: Ask a specific question grounded in this file...'
              }
              className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={!selectedFile || analyzing}
              className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shrink-0 shadow-xs transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isTe ? 'విశ్లేషిస్తోంది...' : 'Analyzing File...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{isTe ? 'పత్రాన్ని విశ్లేషించండి' : 'Analyze Document'}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-800 flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Grounded Analysis Results */}
      {result && (
        <div className="space-y-4 animate-fade-in">
          {/* Safety Boundary Notice */}
          <div className="p-3.5 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs text-amber-950 flex items-start space-x-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{result.safety_warning}</span>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-md border border-teal-200/70">
                  {result.document_type}
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 mt-1.5">
                  {result.file_name}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {savedCloudId ? (
                  <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isTe ? 'క్లౌడ్‌లో సేవ్ అయింది' : 'Saved to Cloud'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={savingCloud}
                    onClick={handleSaveToCloud}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>
                      {savingCloud
                        ? 'Saving...'
                        : firebaseUser
                        ? isTe ? 'క్లౌడ్‌లో సేవ్ చేయండి' : 'Save to Cloud'
                        : isTe ? 'సేవ్ చేయడానికి సైన్ ఇన్' : 'Sign In to Save'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Summary */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {isTe ? 'సారాంశం' : 'Summary'}
              </h3>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {result.summary}
              </p>
            </div>

            {/* Direct Answer */}
            {result.answer && (
              <div className="p-4 bg-teal-50/70 border border-teal-200/70 rounded-2xl space-y-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-900">
                  {isTe ? 'మీ ప్రశ్నకు సమాధానం' : 'Question Response'}
                </h3>
                <p className="text-sm text-slate-900 leading-relaxed">{result.answer}</p>
              </div>
            )}

            {/* Key Points */}
            {result.key_points.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {isTe ? 'ముఖ్య అంశాలు' : 'Key Findings'}
                </h3>
                <ul className="space-y-1.5">
                  {result.key_points.map((pt, idx) => (
                    <li
                      key={idx}
                      className="text-xs sm:text-sm text-slate-800 flex items-start space-x-2"
                    >
                      <span className="text-teal-700 font-bold mt-0.5">•</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Structured Extraction Table */}
            {result.extracted_items.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {isTe ? 'పత్రం నుండి సేకరించిన వివరాలు' : 'Extracted Data & Metrics'}
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-3.5 py-2.5 border-b border-slate-200">Field</th>
                        <th className="px-3.5 py-2.5 border-b border-slate-200">Value</th>
                        <th className="px-3.5 py-2.5 border-b border-slate-200">Section</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.extracted_items.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2 font-semibold text-slate-900">{row.label}</td>
                          <td className="px-3.5 py-2 text-slate-700">{row.value}</td>
                          <td className="px-3.5 py-2 text-slate-400">{row.section || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Limitations & Doctor Questions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  {isTe ? 'పరిమితులు & గమనిక' : 'Scope & Limitations'}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{result.limitations}</p>
              </div>

              {result.questions_to_ask_doctor.length > 0 && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800 flex items-center space-x-1.5">
                    <Stethoscope className="w-3.5 h-3.5" />
                    <span>{isTe ? 'వైద్యుడిని అడగవలసిన ప్రశ్నలు' : 'Questions for Your Clinician'}</span>
                  </div>
                  <ul className="space-y-1">
                    {result.questions_to_ask_doctor.map((q, idx) => (
                      <li key={idx} className="text-xs text-slate-700">
                        • {q}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => onAskArogya(result.questions_to_ask_doctor[0] || result.summary.slice(0, 140))}
                    className="text-[11px] font-bold text-teal-700 hover:underline pt-1"
                  >
                    {isTe ? 'అధికారిక గైడ్‌లైన్స్‌లో తనిఖీ చేయండి →' : 'Cross-check in Ask Arogya →'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
