import React, { useState } from 'react';
import { api } from '../api/client';
import { Sparkles, Search, Book, CheckCircle, AlertCircle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface BookItem {
  id: string;
  title: string;
  subject: string | null;
  available_copies: number;
  total_copies: number;
  authors: Array<{ name: string }>;
}

export const SmartSearchPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [providerUsed, setProviderUsed] = useState<string>('mock');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setAnswer(null);

    try {
      const res = await api.post('/agents/smart-search', { query: query.trim() });
      setAnswer(res.data.answer);
      setBooks(res.data.books || []);
      setProviderUsed(res.data.provider_used || 'mock');
    } catch (err) {
      console.error('Smart search failed', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI-Powered Catalogue Discovery</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Smart Search Agent</h1>
        <p className="text-sm text-slate-500 mt-2">
          Ask in plain natural language. Our agent maps your intent directly to verified RNSIT catalogue records without fabricating books.
        </p>
      </div>

      {/* Query Bar */}
      <form onSubmit={handleSearch} className="max-w-2xl mx-auto mb-8">
        <div className="relative flex items-center">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Find introductory textbooks on data structures and algorithms"
            className="w-full pl-5 pr-28 py-3.5 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm shadow-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="absolute right-2 px-4 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white font-semibold text-xs shadow-md transition-all disabled:opacity-50 flex items-center space-x-1.5"
          >
            {loading ? <span>Searching...</span> : <><span>Discover</span><ArrowRight className="w-3.5 h-3.5" /></>}
          </button>
        </div>
        <div className="flex justify-center space-x-2 mt-3 text-xs text-slate-400">
          <span>Try:</span>
          <button type="button" onClick={() => setQuery("operating systems silberschatz")} className="hover:text-brand-600 underline">Operating Systems</button>
          <span>•</span>
          <button type="button" onClick={() => setQuery("computer networks protocol stack")} className="hover:text-brand-600 underline">Computer Networks</button>
          <span>•</span>
          <button type="button" onClick={() => setQuery("machine learning foundations")} className="hover:text-brand-600 underline">Machine Learning</button>
        </div>
      </form>

      {/* Agent Response Card */}
      {answer && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm mb-8">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <span className="text-xs font-bold text-slate-700 flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-brand-600" />
              <span>Smart Search Synthesis</span>
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-500">
              Provider: {providerUsed}
            </span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{answer}</p>
        </div>
      )}

      {/* Grounded Books Grid */}
      {books.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 flex items-center space-x-2">
            <Book className="w-4 h-4 text-brand-600" />
            <span>Verified Catalogue Matches ({books.length})</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {books.map((b) => (
              <div key={b.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                    {b.subject || 'General'}
                  </span>
                  <h4 className="text-base font-bold text-slate-900 mt-2">{b.title}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    by {b.authors.map((a) => a.name).join(', ') || 'Unknown Author'}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-1.5">
                    {b.available_copies > 0 ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-500" />
                    )}
                    <span className="font-semibold text-slate-700">
                      {b.available_copies} / {b.total_copies} Copies Available
                    </span>
                  </div>
                  <Link
                    to="/catalogue"
                    className="text-brand-600 font-semibold hover:underline flex items-center space-x-1"
                  >
                    <span>View Stacks</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
