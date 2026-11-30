import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  GraduationCap, FileText, Layers, HelpCircle,
  MessageSquare, Sparkles, CheckCircle2,
} from 'lucide-react';

interface DocumentItem {
  id: string;
  title: string;
  doc_type: string;
  chunks_count: number;
}

type Tab = 'summary' | 'flashcards' | 'quiz' | 'ask';

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'summary', label: 'Summary & Takeaways', icon: <FileText className="w-4 h-4" /> },
  { key: 'flashcards', label: 'Flashcards', icon: <Layers className="w-4 h-4" /> },
  { key: 'quiz', label: 'Practice Quiz', icon: <HelpCircle className="w-4 h-4" /> },
  { key: 'ask', label: 'Ask Document', icon: <MessageSquare className="w-4 h-4" /> },
];

export const LearningStudioPage: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('summary');
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState<any>(null);
  const [flashcardsData, setFlashcardsData] = useState<any[]>([]);
  const [currentCardIdx, setCurrentCardIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [quizData, setQuizData] = useState<any[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [askQuery, setAskQuery] = useState('');
  const [askResponse, setAskResponse] = useState<any>(null);

  const fetchDocuments = async () => {
    try {
      const res = await api.get('/documents', { params: { authorized_only: true } });
      setDocuments(res.data);
      if (res.data.length > 0 && !selectedDocId) setSelectedDocId(res.data[0].id);
    } catch (err) {
      console.error('Failed to load authorized documents', err);
    }
  };

  useEffect(() => { fetchDocuments(); }, []);

  const loadTabContent = async () => {
    if (!selectedDocId) return;
    setLoading(true);
    try {
      if (tab === 'summary') {
        const res = await api.post(`/studio/summary/${selectedDocId}`);
        setSummaryData(res.data);
      } else if (tab === 'flashcards') {
        const res = await api.post(`/studio/flashcards/${selectedDocId}`);
        setFlashcardsData(res.data.flashcards || []);
        setCurrentCardIdx(0);
        setIsFlipped(false);
      } else if (tab === 'quiz') {
        const res = await api.post(`/studio/quiz/${selectedDocId}`);
        setQuizData(res.data.questions || []);
        setSelectedAnswers({});
      }
    } catch (err) {
      console.error('Failed to load studio feature', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTabContent(); }, [selectedDocId, tab]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askQuery.trim() || !selectedDocId) return;
    setLoading(true);
    try {
      const res = await api.post('/studio/ask', { document_id: selectedDocId, question: askQuery.trim() });
      setAskResponse(res.data);
    } catch (err) {
      console.error('Ask document error', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/80 border border-blue-200/60 text-blue-700 text-xs font-bold mb-3 backdrop-blur-sm">
            <GraduationCap className="w-3.5 h-3.5" />
            Authorized Academic Study Studio
          </div>
          <h1 className="section-title">AI Learning Studio</h1>
          <p className="section-sub">Generate grounded summaries, flashcards, quizzes and ask questions from approved course documents.</p>
        </div>

        {documents.length > 0 && (
          <div className="glass-card-sm px-4 py-2.5 flex items-center gap-2 shrink-0">
            <FileText className="w-4 h-4 text-blue-500" />
            <select
              value={selectedDocId || ''}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none max-w-[200px]"
            >
              {documents.map((d) => (
                <option key={d.id} value={d.id}>{d.title} ({d.doc_type})</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {documents.length === 0 ? (
        <div className="glass-card p-16 text-center">
          <FileText className="w-14 h-14 text-slate-300 mx-auto mb-4" />
          <h3 className="text-base font-bold text-slate-700">No authorized documents available</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-2 leading-relaxed">
            Librarians must upload and approve documents before students can access the AI Learning Studio.
          </p>
        </div>
      ) : (
        <>
          {/* Tab Bar */}
          <div className="glass-card-sm p-1.5 inline-flex gap-1 mb-7 flex-wrap">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  tab === t.key
                    ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-nova'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="glass-card p-16 text-center">
              <div className="flex justify-center gap-2 mb-4">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
              <p className="text-sm text-slate-500">Processing academic text with AI…</p>
            </div>
          ) : (
            <>
              {/* Summary */}
              {tab === 'summary' && summaryData && (
                <div className="glass-card p-8 space-y-6 animate-slide-up">
                  <div>
                    <span className="badge-blue mb-2 inline-block">Document Overview</span>
                    <h2 className="text-xl font-black text-slate-900">{summaryData.document_title}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Referenced Pages: {summaryData.source_pages?.join(', ') || '1'}
                    </p>
                  </div>
                  <div className="p-5 rounded-xl bg-blue-50/60 border border-blue-100 text-sm leading-relaxed text-slate-700">
                    {summaryData.summary}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-500" />
                      Key Takeaways
                    </h4>
                    <div className="space-y-2">
                      {summaryData.key_takeaways?.map((point: string, idx: number) => (
                        <div key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Flashcards */}
              {tab === 'flashcards' && flashcardsData.length > 0 && (
                <div className="max-w-xl mx-auto text-center animate-slide-up">
                  <div
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="min-h-[220px] glass-card border-2 border-blue-200 hover:border-blue-400 p-8 flex flex-col justify-between cursor-pointer transition-all mb-5 select-none hover:shadow-nova"
                  >
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                      Card {currentCardIdx + 1} of {flashcardsData.length} · Page {flashcardsData[currentCardIdx].page_number}
                    </span>
                    <div className="py-6">
                      <p className="text-base font-semibold text-slate-900">
                        {isFlipped ? flashcardsData[currentCardIdx].answer : flashcardsData[currentCardIdx].question}
                      </p>
                    </div>
                    <span className="text-[11px] text-blue-500 font-semibold">
                      Click to {isFlipped ? 'see question' : 'flip answer'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <button
                      onClick={() => { setCurrentCardIdx(Math.max(0, currentCardIdx - 1)); setIsFlipped(false); }}
                      disabled={currentCardIdx === 0}
                      className="btn-ghost flex-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => { setCurrentCardIdx(Math.min(flashcardsData.length - 1, currentCardIdx + 1)); setIsFlipped(false); }}
                      disabled={currentCardIdx === flashcardsData.length - 1}
                      className="btn-nova flex-1 disabled:opacity-40"
                    >
                      Next Card
                    </button>
                  </div>
                </div>
              )}

              {/* Quiz */}
              {tab === 'quiz' && quizData.length > 0 && (
                <div className="max-w-2xl mx-auto space-y-5 animate-slide-up">
                  {quizData.map((q, idx) => (
                    <div key={q.id} className="glass-card p-6 space-y-3">
                      <div className="flex justify-between items-start">
                        <span className="text-xs font-bold text-slate-400 uppercase">Question {idx + 1}</span>
                        <span className="badge-blue font-mono">Page {q.page_number}</span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">{q.question}</p>
                      <div className="space-y-2 pt-1">
                        {q.options.map((opt: any) => {
                          const isSelected = selectedAnswers[q.id] === opt.id;
                          const isAnswered = !!selectedAnswers[q.id];
                          const isCorrect = opt.id === q.correct_option_id;
                          return (
                            <button
                              key={opt.id}
                              onClick={() => setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                              className={`w-full text-left p-3 rounded-xl border text-xs font-medium transition-all ${
                                isAnswered
                                  ? isCorrect ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : isSelected ? 'bg-rose-50 border-rose-300 text-rose-800'
                                  : 'border-slate-200 text-slate-500'
                                  : 'hover:bg-blue-50/60 hover:border-blue-200 border-slate-200/80 text-slate-700'
                              }`}
                            >
                              <span className="font-bold mr-2">{opt.id}.</span>
                              <span>{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                      {selectedAnswers[q.id] && (
                        <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 italic">{q.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Ask Document */}
              {tab === 'ask' && (
                <div className="max-w-2xl mx-auto space-y-5 animate-slide-up">
                  <form onSubmit={handleAsk} className="glass-card p-2 flex items-center gap-2 shadow-nova">
                    <input
                      type="text"
                      value={askQuery}
                      onChange={(e) => setAskQuery(e.target.value)}
                      placeholder="Ask any question grounded specifically in this document…"
                      className="flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
                    />
                    <button type="submit" disabled={loading || !askQuery.trim()} className="btn-nova-sm shrink-0">
                      Ask
                    </button>
                  </form>

                  {askResponse && (
                    <div className="glass-card p-6 space-y-3 animate-slide-up">
                      <div className="flex justify-between items-center pb-2 border-b border-white/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                          Grounded Answer
                        </span>
                        <span className="badge-blue font-mono">Page {askResponse.page_number}</span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{askResponse.answer}</p>
                      {askResponse.citation_excerpt && (
                        <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-xs text-slate-600">
                          <span className="font-semibold block mb-0.5">Source Excerpt:</span>
                          "{askResponse.citation_excerpt}"
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};
