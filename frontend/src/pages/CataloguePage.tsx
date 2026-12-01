import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Search,
  Book,
  Filter,
  CheckCircle,
  AlertCircle,
  Plus,
  X,
  Layers,
  MapPin,
} from 'lucide-react';

interface Author {
  id: string;
  name: string;
}

interface BookCopy {
  id: string;
  copy_number: number;
  status: string;
  location: string | null;
}

interface BookItem {
  id: string;
  title: string;
  isbn: string | null;
  subject: string | null;
  description: string | null;
  publisher: string | null;
  publication_year: number | null;
  classification: string | null;
  source: string;
  is_demo: boolean;
  authors: Author[];
  copies: BookCopy[];
  available_copies: number;
  total_copies: number;
}

export const CataloguePage: React.FC = () => {
  const { isLibrarian } = useAuth();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(null);

  // Add Book Modal State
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

      // Log search event if user entered a query
      if (searchQuery.trim()) {
        await api.post('/search/events', {
          query: searchQuery.trim(),
          results_count: res.data.total,
          filters: { subject: selectedSubject },
          source: 'catalogue',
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

  useEffect(() => {
    fetchSubjects();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBooks();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedSubject]);

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingBook(true);
    try {
      const createRes = await api.post('/catalogue/books', {
        title: newTitle,
        isbn: newIsbn || null,
        subject: newSubject || null,
        description: newDesc || null,
        author_names: newAuthor ? [newAuthor] : [],
        is_demo: false,
      });
      const created = createRes.data;

      // Add copies
      if (newCopiesCount > 0) {
        const copiesPayload = Array.from({ length: newCopiesCount }, (_, i) => ({
          copy_number: i + 1,
          location: `Stack ${newSubject ? newSubject.slice(0, 3).toUpperCase() : 'GEN'}-Shelf 1`,
          status: 'available',
        }));
        await api.post(`/catalogue/books/${created.id}/copies`, copiesPayload);
      }

      setShowAddModal(false);
      setNewTitle('');
      setNewAuthor('');
      setNewSubject('');
      setNewIsbn('');
      setNewDesc('');
      fetchBooks();
    } catch (err) {
      console.error('Failed to add book', err);
    } finally {
      setSubmittingBook(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Academic Book Catalogue</h1>
          <p className="text-sm text-slate-500 mt-1">
            Browse collection records, check live copy availability, and stack locations.
          </p>
        </div>

        {isLibrarian && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-medium text-sm shadow-md shadow-brand-500/20 transition-all self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Book</span>
          </button>
        )}
      </div>

      {/* Search Bar & Subject Filter Chips */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm mb-6 space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by book title, author, keyword, or ISBN..."
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm text-slate-800 placeholder-slate-400"
          />
        </div>

        {subjects.length > 0 && (
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
            <span className="text-xs font-semibold text-slate-400 flex items-center space-x-1 pl-1 pr-2">
              <Filter className="w-3.5 h-3.5" />
              <span>Subjects:</span>
            </span>
            <button
              onClick={() => setSelectedSubject(null)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                selectedSubject === null
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Subjects
            </button>
            {subjects.map((subj) => (
              <button
                key={subj}
                onClick={() => setSelectedSubject(subj === selectedSubject ? null : subj)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedSubject === subj
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Book Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-200/60 animate-pulse" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <Book className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">No books found</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
            Try adjusting your query or subject filter to find academic catalogue records.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {books.map((b) => (
            <div
              key={b.id}
              onClick={() => setSelectedBook(b)}
              className="bg-white rounded-2xl border border-slate-200 hover:border-brand-300 hover:shadow-md transition-all p-5 flex flex-col justify-between cursor-pointer group"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
                    {b.subject || 'General'}
                  </span>
                  {b.is_demo && (
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                      Demo
                    </span>
                  )}
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-brand-600 transition-colors line-clamp-2">
                  {b.title}
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  by {b.authors.map((a) => a.name).join(', ') || 'Unknown Author'}
                </p>

                {b.description && (
                  <p className="text-xs text-slate-600 mt-3 line-clamp-3 leading-relaxed">
                    {b.description}
                  </p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="flex items-center space-x-1.5">
                  {b.available_copies > 0 ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                  )}
                  <span className="font-semibold text-slate-700">
                    {b.available_copies} / {b.total_copies} available
                  </span>
                </div>
                {b.classification && (
                  <span className="text-slate-400 font-mono text-[11px]">{b.classification}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Book Details Modal */}
      {selectedBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div>
                <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
                  {selectedBook.subject || 'General'}
                </span>
                <h2 className="text-xl font-bold text-slate-900 mt-1">{selectedBook.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authors: {selectedBook.authors.map((a) => a.name).join(', ') || 'None listed'}
                </p>
              </div>
              <button
                onClick={() => setSelectedBook(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs text-slate-600">
              {selectedBook.description && (
                <p className="leading-relaxed text-slate-700 text-sm">{selectedBook.description}</p>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block font-medium">ISBN:</span>
                  <span className="font-mono text-slate-700">{selectedBook.isbn || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Classification:</span>
                  <span className="font-mono text-slate-700">{selectedBook.classification || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Publisher:</span>
                  <span className="text-slate-700">{selectedBook.publisher || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Copies and Shelf Location */}
            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <Layers className="w-4 h-4 text-brand-600" />
                  <span>Physical Copies & Availability</span>
                </h4>

                {isLibrarian && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={async () => {
                        const nextNum =
                          selectedBook.copies.reduce((max, c) => Math.max(max, c.copy_number), 0) + 1;
                        try {
                          await api.post(`/catalogue/books/${selectedBook.id}/copies`, [
                            {
                              copy_number: nextNum,
                              location: `Stack ${selectedBook.subject ? selectedBook.subject.slice(0, 3).toUpperCase() : 'GEN'}-Shelf ${nextNum}`,
                              status: 'available',
                            },
                          ]);
                          const updated = await api.get(`/catalogue/books/${selectedBook.id}`);
                          setSelectedBook(updated.data);
                          fetchBooks();
                        } catch (err: any) {
                          alert(err.response?.data?.detail || 'Failed to add copy');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold"
                    >
                      + Add Copy
                    </button>
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete "${selectedBook.title}" from catalogue?`)) return;
                        try {
                          await api.delete(`/catalogue/books/${selectedBook.id}`);
                          setSelectedBook(null);
                          fetchBooks();
                        } catch (err: any) {
                          alert(err.response?.data?.detail || 'Failed to delete book');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
                    >
                      Delete Book
                    </button>
                  </div>
                )}
              </div>

              {selectedBook.copies.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No copies registered in system.</p>
              ) : (
                <div className="space-y-2">
                  {selectedBook.copies.map((copy) => (
                    <div
                      key={copy.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="flex items-center space-x-3">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center font-bold text-xs text-slate-700">
                          #{copy.copy_number}
                        </span>
                        <div>
                          <div className="flex items-center space-x-1.5 text-xs text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{copy.location || 'Central Stack'}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">ID: {copy.id.slice(0, 8)}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        {isLibrarian && copy.status === 'borrowed' && (
                          <button
                            onClick={async () => {
                              try {
                                await api.post('/circulation/return', { copy_id: copy.id });
                                const updated = await api.get(`/catalogue/books/${selectedBook.id}`);
                                setSelectedBook(updated.data);
                                fetchBooks();
                              } catch (err: any) {
                                alert(err.response?.data?.detail || 'Failed to return copy');
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                          >
                            Mark Returned
                          </button>
                        )}

                        {isLibrarian ? (
                          <select
                            value={copy.status}
                            onChange={async (e) => {
                              const newStatus = e.target.value;
                              try {
                                await api.patch(`/catalogue/copies/${copy.id}/status`, null, {
                                  params: { status_value: newStatus },
                                });
                                const updated = await api.get(`/catalogue/books/${selectedBook.id}`);
                                setSelectedBook(updated.data);
                                fetchBooks();
                              } catch (err: any) {
                                alert(err.response?.data?.detail || 'Failed to update copy status');
                              }
                            }}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider border focus:outline-none ${
                              copy.status === 'available'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : copy.status === 'borrowed'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            <option value="available">Available</option>
                            <option value="borrowed">Taken / Borrowed</option>
                            <option value="reserved">Reserved</option>
                            <option value="maintenance">Maintenance</option>
                            <option value="lost">Lost</option>
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                              copy.status === 'available'
                                ? 'bg-emerald-100 text-emerald-700'
                                : copy.status === 'borrowed'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {copy.status === 'borrowed' ? 'Taken' : copy.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Book Modal (Librarian) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Add New Book to Catalogue</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBook} className="py-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Book Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Distributed Operating Systems"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Author Name</label>
                  <input
                    type="text"
                    value={newAuthor}
                    onChange={(e) => setNewAuthor(e.target.value)}
                    placeholder="Andrew S. Tanenbaum"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Subject</label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">ISBN</label>
                  <input
                    type="text"
                    value={newIsbn}
                    onChange={(e) => setNewIsbn(e.target.value)}
                    placeholder="978-0131439344"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Initial Copies</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newCopiesCount}
                    onChange={(e) => setNewCopiesCount(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Overview of topics and relevance..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBook}
                  className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
                >
                  {submittingBook ? 'Saving...' : 'Add Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
