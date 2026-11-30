import React, { useState } from 'react';
import { api } from '../api/client';
import { Bot, Send, BookOpen, AlertCircle, CheckCircle2 } from 'lucide-react';

interface Citation {
  document_title: str;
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
        'Hello! I am the RNSIT Library Assistance Agent. You can ask me about borrowing durations, renewal policies, operating hours, fine calculations, or reading hall regulations.',
    },
  ]);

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
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'An error occurred while querying library documents.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col h-[calc(100vh-5rem)]">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200 flex items-center space-x-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
          <Bot className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900">Library Policy & Assistance Agent</h1>
          <p className="text-xs text-slate-500">Source-grounded guidance with authorized document citations</p>
        </div>
      </div>

      {/* Message Chat Area */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-2xl rounded-2xl p-4 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-brand-600 text-white rounded-br-sm'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-sm'
              }`}
            >
              <p>{m.content}</p>

              {/* Citations */}
              {m.citations && m.citations.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs">
                  <span className="font-semibold text-slate-400 block mb-1.5 uppercase text-[10px] tracking-wider">
                    Verified Citations:
                  </span>
                  <div className="space-y-1.5">
                    {m.citations.map((c, cIdx) => (
                      <div
                        key={cIdx}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-start space-x-2 text-slate-600"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-brand-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-slate-800">{c.document_title}</span>
                          <span className="text-slate-400 ml-1">(Page {c.page_number})</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 rounded-bl-sm shadow-sm text-xs text-slate-400 flex items-center space-x-2">
              <div className="w-2 h-2 rounded-full bg-brand-500 animate-pulse"></div>
              <span>Grounding answer in authorized library documents...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleAsk} className="pt-4 border-t border-slate-200 flex items-center space-x-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question (e.g. What are the library hours during exams?)..."
          className="flex-1 px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="p-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md disabled:opacity-40 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
