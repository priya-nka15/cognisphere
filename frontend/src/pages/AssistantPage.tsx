import React, { useRef, useState, useEffect } from 'react';
import { api } from '../api/client';
import { Bot, Send, BookOpen, Sparkles } from 'lucide-react';

interface Citation {
  document_title: string;
  page_number: number;
  excerpt: string;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  hasEvidence?: boolean;
}

export const AssistantPage: React.FC = () => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am the RNSIT Library Assistance Agent. Ask me about borrowing durations, renewal policies, operating hours, fine calculations, or reading hall regulations — I will cite the exact policy documents.',
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    const userMsg = question.trim();
    setMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await api.post('/agents/assistance', { question: userMsg });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.answer,
          citations: res.data.citations,
          hasEvidence: res.data.has_sufficient_evidence,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'An error occurred while querying library documents.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrapper flex flex-col h-[calc(100vh-5rem)]">
      {/* Header */}
      <div className="glass-card-sm px-5 py-4 mb-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-500 to-cyan-400 flex items-center justify-center shadow-nova">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-base font-black text-slate-900">Library Policy &amp; Assistance Agent</h1>
          <p className="text-xs text-slate-500">Source-grounded guidance with authorized document citations</p>
        </div>
        <div className="ml-auto badge-blue flex items-center gap-1.5">
          <Sparkles className="w-3 h-3" /> RAG-Powered
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-2">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}>
            {m.role === 'assistant' && (
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-500 to-cyan-400 flex items-center justify-center mr-2 mt-1 shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
            )}
            <div
              className={`max-w-2xl rounded-2xl p-4 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white rounded-br-sm shadow-nova'
                  : 'glass-card-sm text-slate-800 rounded-bl-sm'
              }`}
            >
              <p>{m.content}</p>

              {/* Citations */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-3 pt-3 border-t border-white/30 text-xs space-y-1.5">
                  <span className="font-bold text-blue-200/80 block mb-2 uppercase text-[10px] tracking-widest">
                    Verified Citations
                  </span>
                  {m.citations.map((c, ci) => (
                    <div key={ci} className="p-2 rounded-lg bg-white/20 backdrop-blur-sm border border-white/30 flex items-start gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-cyan-200 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-white">{c.document_title}</span>
                        <span className="text-white/60 ml-1">(Page {c.page_number})</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start animate-fade-in">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-500 to-cyan-400 flex items-center justify-center mr-2 mt-1 shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="glass-card-sm px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
              <div className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
              Grounding answer in authorized library documents…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <form onSubmit={handleAsk} className="pt-4 border-t border-slate-200/60 flex items-center gap-2 mt-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question (e.g. What are the library hours during exams?)…"
          className="input-nova flex-1"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="p-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-nova hover:shadow-nova-lg disabled:opacity-40 transition-all"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
