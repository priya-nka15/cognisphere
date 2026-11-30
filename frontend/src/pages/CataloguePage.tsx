import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Search, BookOpen, Filter, CheckCircle, AlertCircle,
  Plus, X, Layers, MapPin,
} from 'lucide-react';

interface Author { id: string; name: string; }
interface BookCopy { id: string; copy_number: number; status: string; location: string | null; }
interface BookItem {
  id: string; title: string; isbn: string | null; subject: string | null;
  description: string | null; publisher: string | null; publication_year: number | null;
  classification: string | null; source: string; is_demo: boolean;
  authors: Author[]; copies: BookCopy[]; available_copies: number; total_copies: number;
}

export const CataloguePage: React.FC = () => {
  const { isLibrarian } = useAuth();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newIsbn, setNewIsbn] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCopiesCount, setNewCopiesCount] = useState(2);
  const [submittingBook, setSubmittingBook] = useState(false);

  const fetchBooks = async () => {
    setLoading(true);
    try {
      const params: any = { page_size: 50 };
      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (selectedSubject) params.subject = selectedSubject;
      const res = await api.get('/catalogue/books', { params });
      setBooks(res.data.books);
      if (searchQuery.trim()) {
        await api.post('/search/events', {
          query: searchQuery.trim(), results_count: res.data.total,
          filters: { subject: selectedSubject }, source: 'catalogue',
        }).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to load books', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSubjects = async () => {
    try {
      const res = await api.get('/catalogue/subjects');
      setSubjects(res.data.subjects);
    } catch (err) {
      console.error('Failed to load subjects', err);
    }
  };

  useEffect(() => { fetchSubjects(); }, []);
  useEffect(() => {
    const timer = setTimeout(() => fetchBooks(), 300);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedSubject]);

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingBook(true);
    try {
      const createRes = await api.post('/catalogue/books', {
        title: newTitle, isbn: newIsbn || null, subject: newSubject || null,
        description: newDesc || null, author_names: newAuthor ? [newAuthor] : [], is_demo: false,
      });
      const created = createRes.data;
      if (newCopiesCount > 0) {
        const copiesPayload = Array.from({ length: newCopiesCount }, (_, i) => ({
          copy_number: i + 1,
          location: `Stack ${newSubject ? newSubject.slice(0, 3).toUpperCase() : 'GEN'}-Shelf 1`,
          status: 'available',
        }));
        await api.post(`/catalogue/books/${created.id}/copies`, copiesPayload);
      }
      setShowAddModal(false);
      setNewTitle(''); setNewAuthor(''); setNewSubject(''); setNewIsbn(''); setNewDesc('');
      fetchBooks();
    } catch (err) {
      console.error('Failed to add book', err);
    } finally {
      setSubmittingBook(false);
    }
  };

  const inputCls = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200/80 bg-white/70 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/60 transition-all';

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7">
        <div>
          <h1 className="section-title">Academic Book Catalogue</h1>
          <p className="section-sub">Browse collection records, check live copy availability, and stack locations.</p>
        </div>
        {isLibrarian && (
          <button onClick={() => setShowAddModal(true)} className="btn-nova flex items-center gap-2 self-start md:self-auto">
            <Plus className="w-4 h-4" /> Add New Book
          </button>
        )}
      </div>

      {/* Search + Filters */}
      <div className="glass-card p-4 mb-6 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, author, keyword, or ISBN…"
            className="w-full pl-10 pr-4 py-2.5 bg-white/70 rounded-xl border border-slate-200/60 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400/60 transition-all"
          />
        </div>
        {subjects.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-400 shrink-0">
              <Filter className="w-3.5 h-3.5" /> Subjects:
            </span>
            {[null, ...subjects].map((subj) => (
              <button
                key={subj ?? '__all__'}
                onClick={() => setSelectedSubject(subj)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedSubject === subj
                    ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-nova'
                    : 'bg-white/60 border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                {subj ?? 'All Subjects'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Book Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-white/50 shimmer" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="glass-card py-16 text-center">
          <BookOpen className="w-14 h-14 text-slate-300 mx-auto mb-4" />
          <h3 className="text-base font-bold text-slate-700">No books found</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mt-2">Try adjusting your query or subject filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {books.map((b) => (
            <div
              key={b.id}
              onClick={() => setSelectedBook(b)}
              className="glass-card-sm p-5 flex flex-col justify-between cursor-pointer hover:shadow-nova hover:border-blue-200/60 transition-all duration-200 group"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className="badge-blue">{b.subject || 'General'}</span>
                  {b.is_demo && <span className="badge-amber">Demo</span>}
                </div>
                <h3 className="text-base font-black text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug">
                  {b.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1">by {b.authors.map((a) => a.name).join(', ') || 'Unknown Author'}</p>
                {b.description && (
                  <p className="text-xs text-slate-600 mt-3 line-clamp-2 leading-relaxed">{b.description}</p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-white/60 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  {b.available_copies > 0
                    ? <CheckCircle className="w-4 h-4 text-emerald-500" />
                    : <AlertCircle className="w-4 h-4 text-rose-400" />
                  }
                  <span className="font-semibold text-slate-700">{b.available_copies} / {b.total_copies} available</span>
                </div>
                {b.classification && <span className="text-slate-400 font-mono text-[11px]">{b.classification}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Book Details Modal */}
      {selectedBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md">
          <div className="glass-card max-w-2xl w-full p-7 max-h-[90vh] overflow-y-auto animate-slide-up">
            <div className="flex justify-between items-start pb-4 border-b border-white/60 mb-4">
              <div>
                <span className="badge-blue mb-2 inline-block">{selectedBook.subject || 'General'}</span>
                <h2 className="text-xl font-black text-slate-900">{selectedBook.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">Authors: {selectedBook.authors.map((a) => a.name).join(', ') || 'None listed'}</p>
              </div>
              <button onClick={() => setSelectedBook(null)} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedBook.description && (
              <p className="text-sm text-slate-700 leading-relaxed mb-4">{selectedBook.description}</p>
            )}

            <div className="grid grid-cols-3 gap-3 p-4 bg-blue-50/60 rounded-xl border border-blue-100/60 text-xs mb-5">
              {[
                { l: 'ISBN', v: selectedBook.isbn || 'N/A' },
                { l: 'Classification', v: selectedBook.classification || 'N/A' },
                { l: 'Publisher', v: selectedBook.publisher || 'N/A' },
              ].map((f) => (
                <div key={f.l}>
                  <span className="text-slate-400 font-semibold block">{f.l}:</span>
                  <span className="font-mono text-slate-700">{f.v}</span>
                </div>
              ))}
            </div>

            <div>
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2 mb-3">
                <Layers className="w-4 h-4 text-blue-500" /> Physical Copies &amp; Availability
              </h4>
              {selectedBook.copies.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No copies registered in system.</p>
              ) : (
                <div className="space-y-2">
                  {selectedBook.copies.map((copy) => (
                    <div key={copy.id} className="flex items-center justify-between p-3 rounded-xl bg-white/60 border border-white/70">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center font-bold text-xs text-blue-700">
                          #{copy.copy_number}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{copy.location || 'Central Stack'}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">ID: {copy.id.slice(0, 8)}</span>
                        </div>
                      </div>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                        copy.status === 'available' ? 'bg-emerald-100 text-emerald-700'
                        : copy.status === 'borrowed' ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                      }`}>{copy.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Book Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md">
          <div className="glass-card max-w-lg w-full p-7 animate-slide-up">
            <div className="flex justify-between items-center pb-4 border-b border-white/60 mb-5">
              <h3 className="text-lg font-black text-slate-900">Add New Book to Catalogue</h3>
              <button onClick={() => setShowAddModal(false)} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateBook} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Book Title *</label>
                <input type="text" required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Distributed Operating Systems" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Author</label>
                  <input type="text" value={newAuthor} onChange={(e) => setNewAuthor(e.target.value)} placeholder="Andrew S. Tanenbaum" className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Subject</label>
                  <input type="text" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="Computer Science" className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">ISBN</label>
                  <input type="text" value={newIsbn} onChange={(e) => setNewIsbn(e.target.value)} placeholder="978-0131439344" className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Initial Copies</label>
                  <input type="number" min={1} max={20} value={newCopiesCount} onChange={(e) => setNewCopiesCount(Number(e.target.value))} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Description</label>
                <textarea rows={3} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Overview of topics and relevance…" className={inputCls} />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-ghost text-sm">Cancel</button>
                <button type="submit" disabled={submittingBook} className="btn-nova text-sm">
                  {submittingBook ? 'Saving…' : 'Add Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
