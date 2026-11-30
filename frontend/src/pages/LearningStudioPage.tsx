import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  GraduationCap,
  FileText,
  Layers,
  HelpCircle,
  MessageSquare,
  Sparkles,
  ChevronRight,
  Send,
  CheckCircle2,
} from 'lucide-react';

interface DocumentItem {
  id: string;
  title: string;
  doc_type: string;
  chunks_count: number;
}

export const LearningStudioPage: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [tab, setTab] = useState<'summary' | 'flashcards' | 'quiz' | 'ask'>('summary');
  const [loading, setLoading] = useState(false);

  // Content states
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
      if (res.data.length > 0 && !selectedDocId) {
        setSelectedDocId(res.data[0].id);
      }
    } catch (err) {
      console.error('Failed to load authorized documents', err);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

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

  useEffect(() => {
    loadTabContent();
  }, [selectedDocId, tab]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askQuery.trim() || !selectedDocId) return;
    setLoading(true);
    try {
      const res = await api.post('/studio/ask', {
        document_id: selectedDocId,
        question: askQuery.trim(),
      });
      setAskResponse(res.data);
    } catch (err) {
      console.error('Ask document error', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold mb-2">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Authorized Academic Study Studio</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Learning Studio</h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate grounded summaries, interactive flashcards, practice quizzes, and ask questions strictly cited from approved course documents.
          </p>
        </div>

        {/* Document Selector */}
        {documents.length > 0 && (
          <div className="flex items-center space-x-2 bg-white px-4 py-2 rounded-2xl border border-slate-200 shadow-sm">
            <FileText className="w-4 h-4 text-brand-600" />
            <select
              value={selectedDocId || ''}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none max-w-xs truncate"
            >
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.doc_type})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {documents.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No authorized documents available yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Librarians must upload and approve documents before students can access the AI Learning Studio.
          </p>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex space-x-2 border-b border-slate-200 mb-6">
            <button
              onClick={() => setTab('summary')}
              className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
                tab === 'summary'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Summary & Takeaways</span>
            </button>

            <button
              onClick={() => setTab('flashcards')}
              className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
                tab === 'flashcards'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Interactive Flashcards</span>
            </button>

            <button
              onClick={() => setTab('quiz')}
              className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
                tab === 'quiz'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>Practice Quiz</span>
            </button>

            <button
              onClick={() => setTab('ask')}
              className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
                tab === 'ask'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask Document</span>
            </button>
          </div>

          {loading ? (
            <div className="p-16 text-center text-slate-400">Processing academic text with AI...</div>
          ) : (
            <>
              {/* Tab 1: Summary */}
              {tab === 'summary' && summaryData && (
                <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-6">
                  <div>
                    <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">Document Overview</span>
                    <h2 className="text-xl font-bold text-slate-900 mt-1">{summaryData.document_title}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Referenced Pages: {summaryData.source_pages.join(', ') || '1'}
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-sm leading-relaxed text-slate-700">
                    {summaryData.summary}
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center space-x-2">
                      <Sparkles className="w-4 h-4 text-brand-600" />
                      <span>Key Takeaways</span>
                    </h4>
                    <div className="space-y-2">
                      {summaryData.key_takeaways.map((point: string, idx: number) => (
                        <div key={idx} className="flex items-start space-x-2 text-xs text-slate-700">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Flashcards */}
              {tab === 'flashcards' && flashcardsData.length > 0 && (
                <div className="max-w-xl mx-auto text-center">
                  <div
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="min-h-[220px] bg-white rounded-3xl border-2 border-brand-200 hover:border-brand-400 p-8 shadow-sm flex flex-col justify-between cursor-pointer transition-all mb-4 select-none"
                  >
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Card {currentCardIdx + 1} of {flashcardsData.length} • Page {flashcardsData[currentCardIdx].page_number}
                    </span>

                    <div className="py-6">
                      <p className="text-base font-semibold text-slate-900">
                        {isFlipped
                          ? flashcardsData[currentCardIdx].answer
                          : flashcardsData[currentCardIdx].question}
                      </p>
                    </div>

                    <span className="text-[11px] text-brand-600 font-medium">
                      Click to {isFlipped ? 'see question' : 'flip answer'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-4">
                    <button
                      onClick={() => {
                        setCurrentCardIdx(Math.max(0, currentCardIdx - 1));
                        setIsFlipped(false);
                      }}
                      disabled={currentCardIdx === 0}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => {
                        setCurrentCardIdx(Math.min(flashcardsData.length - 1, currentCardIdx + 1));
                        setIsFlipped(false);
                      }}
                      disabled={currentCardIdx === flashcardsData.length - 1}
                      className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-40"
                    >
                      Next Card
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 3: Quiz */}
              {tab === 'quiz' && quizData.length > 0 && (
                <div className="max-w-2xl mx-auto space-y-6">
                  {quizData.map((q, idx) => (
                    <div key={q.id} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
                      <div className="flex justify-between items-start">
                        <span className="text-xs font-bold text-slate-400 uppercase">Question {idx + 1}</span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                          Page {q.page_number}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{q.question}</p>

                      <div className="space-y-2 pt-2">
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
                                  ? isCorrect
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : isSelected
                                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                                    : 'border-slate-200 text-slate-500'
                                  : 'hover:bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <span className="font-bold mr-2">{opt.id}.</span>
                              <span>{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>

                      {selectedAnswers[q.id] && (
                        <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 italic">
                          Explanation: {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Tab 4: Ask Document */}
              {tab === 'ask' && (
                <div className="max-w-2xl mx-auto space-y-6">
                  <form onSubmit={handleAsk} className="relative flex items-center">
                    <input
                      type="text"
                      value={askQuery}
                      onChange={(e) => setAskQuery(e.target.value)}
                      placeholder="Ask any question grounded specifically in this document..."
                      className="w-full pl-4 pr-24 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm"
                    />
                    <button
                      type="submit"
                      disabled={loading || !askQuery.trim()}
                      className="absolute right-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-40"
                    >
                      Ask
                    </button>
                  </form>

                  {askResponse && (
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
                      <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                        <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                          <span>Grounded Answer</span>
                        </span>
                        <span className="text-xs font-mono text-slate-400">Page {askResponse.page_number}</span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{askResponse.answer}</p>
                      {askResponse.citation_excerpt && (
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-500">
                          <span className="font-semibold block mb-0.5 text-slate-700">Source Excerpt:</span>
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
