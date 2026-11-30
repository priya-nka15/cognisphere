import React, { useState } from 'react';
import { api } from '../api/client';
import { Sparkles, BookOpen, CheckCircle, AlertCircle, ArrowRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';

interface BookItem {
  id: string;
  title: string;
  subject: string | null;
  available_copies: number;
  total_copies: number;
  authors: Array<{ name: string }>;
}

const SUGGESTIONS = [
  'Operating systems Silberschatz',
  'Computer networks protocol stack',
  'Machine learning foundations',
  'Data structures and algorithms',
];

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
    setBooks([]);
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
    <div className="page-wrapper">
      {/* Hero */}
      <div className="text-center max-w-2xl mx-auto mb-10">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-100/80 border border-blue-200/60 text-blue-700 text-xs font-bold mb-4 backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5" />
          AI-Powered Catalogue Discovery
        </div>
        <h1 className="section-title text-4xl">Smart Search Agent</h1>
        <p className="section-sub mt-3 max-w-xl mx-auto leading-relaxed">
          Ask in plain natural language. Our agent maps your intent directly to verified RNSIT catalogue records — no fabricated books, ever.
        </p>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearch} className="max-w-2xl mx-auto mb-10">
        <div className="glass-card p-2 flex items-center gap-2 shadow-nova">
          <Search className="w-5 h-5 text-slate-400 ml-2 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Find introductory textbooks on data structures and algorithms"
            className="flex-1 bg-transparent px-2 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="btn-nova-sm shrink-0 flex items-center gap-1.5"
          >
            {loading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Searching
              </>
            ) : (
              <>Discover <ArrowRight className="w-3.5 h-3.5" /></>
            )}
          </button>
        </div>

        {/* Suggestion chips */}
        <div className="flex flex-wrap justify-center gap-2 mt-4">
          <span className="text-xs text-slate-400 self-center">Try:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setQuery(s)}
              className="px-3 py-1 rounded-full bg-white/70 border border-slate-200 text-xs text-slate-600 hover:border-blue-300 hover:text-blue-700 transition-colors backdrop-blur-sm"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {/* Answer Card */}
      {answer && (
        <div className="glass-card p-6 mb-8 max-w-3xl mx-auto animate-slide-up">
          <div className="flex items-center justify-between pb-3 border-b border-white/60 mb-4">
            <span className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Sparkles className="w-4 h-4 text-blue-500" />
              Smart Search Synthesis
            </span>
            <span className="badge-blue font-mono">{providerUsed}</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{answer}</p>
        </div>
      )}

      {/* Book Grid */}
      {books.length > 0 && (
        <div className="animate-slide-up">
          <div className="flex items-center gap-2 mb-5">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">
              Verified Catalogue Matches ({books.length})
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {books.map((b) => (
              <div key={b.id} className="glass-card-sm p-5 flex flex-col justify-between hover:shadow-nova transition-shadow duration-200">
                <div>
                  <span className="badge-blue mb-3 inline-block">{b.subject || 'General'}</span>
                  <h4 className="text-base font-bold text-slate-900 leading-snug">{b.title}</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    by {b.authors.map((a) => a.name).join(', ') || 'Unknown Author'}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    {b.available_copies > 0 ? (
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                    <span className="font-semibold text-slate-700">
                      {b.available_copies} / {b.total_copies} Available
                    </span>
                  </div>
                  <Link to="/catalogue" className="text-blue-600 font-semibold hover:text-blue-700 flex items-center gap-1 transition-colors">
                    View <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state after search with no results */}
      {!loading && answer && books.length === 0 && (
        <div className="text-center py-12 animate-fade-in">
          <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8 text-slate-400" />
          </div>
          <p className="text-sm text-slate-500">No catalogue matches found. Try a different query.</p>
        </div>
      )}
    </div>
  );
};
