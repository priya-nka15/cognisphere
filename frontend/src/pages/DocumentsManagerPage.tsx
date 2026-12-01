import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  FileText,
  Upload,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertCircle,
  BookOpen,
} from 'lucide-react';

interface DocumentItem {
  id: string;
  title: string;
  doc_type: string;
  size_bytes: number;
  is_authorized: boolean;
  processing_status: string;
  processing_error: string | null;
  chunks_count: number;
  created_at: string;
}

export const DocumentsManagerPage: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('learning_material');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [authorizingId, setAuthorizingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents', { params: { authorized_only: false } });
      setDocuments(res.data);
    } catch (err) {
      console.error('Failed to load documents', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setUploading(true);
    setMsg(null);

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('doc_type', docType);
    formData.append('file', file);

    try {
      await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMsg({
        type: 'success',
        text: 'PDF uploaded. It is pending authorization before students or AI agents can access it.',
      });
      setTitle('');
      setFile(null);
      fetchDocuments();
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to upload PDF document.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleAuthorize = async (docId: string) => {
    setAuthorizingId(docId);
    setMsg(null);
    try {
      await api.post(`/documents/${docId}/authorize`);
      setMsg({
        type: 'success',
        text: 'Document authorized, parsed, and indexed for AI Learning Studio & Assistance Agent.',
      });
      fetchDocuments();
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to authorize document.',
      });
    } finally {
      setAuthorizingId(null);
    }
  };

  const pendingDocs = documents.filter((d) => !d.is_authorized);
  const authorizedDocs = documents.filter((d) => d.is_authorized);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Document Repository & AI Authorization</h1>
        <p className="text-sm text-slate-500 mt-1">
          Upload library policies, FAQs, and academic PDFs. Documents remain locked until explicitly authorized by a librarian.
        </p>
      </div>

      {msg && (
        <div
          className={`mb-6 p-4 rounded-2xl flex items-center space-x-2 text-sm ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          {msg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Upload Form */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm h-fit">
          <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2 mb-4">
            <Upload className="w-4 h-4 text-brand-600" />
            <span>Upload Academic / Policy PDF</span>
          </h2>

          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Document Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. RNSIT Exam Hall Guidelines 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Category *</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="learning_material">Learning Material (AI Studio)</option>
                <option value="policy">Library Policy (Assistance Agent)</option>
                <option value="faq">Library FAQ</option>
                <option value="guide">Study Guide</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">PDF File (Max 25MB) *</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
              />
            </div>

            <button
              type="submit"
              disabled={uploading || !file || !title.trim()}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-md shadow-brand-500/20 disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload PDF'}
            </button>
          </form>
        </div>

        {/* Document Lists */}
        <div className="lg:col-span-2 space-y-6">
          {/* Pending Authorization */}
          <div className="bg-white p-6 rounded-3xl border border-amber-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2 mb-4">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Pending Librarian Authorization ({pendingDocs.length})</span>
            </h3>

            {loading ? (
              <p className="text-xs text-slate-400">Loading documents...</p>
            ) : pendingDocs.length === 0 ? (
              <p className="text-xs text-slate-500">All uploaded documents have been reviewed.</p>
            ) : (
              <div className="space-y-3">
                {pendingDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-2xl border border-amber-100 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-sm text-slate-900">{doc.title}</span>
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {doc.doc_type.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {(doc.size_bytes / 1024).toFixed(1)} KB • Uploaded {new Date(doc.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <button
                      onClick={() => handleAuthorize(doc.id)}
                      disabled={authorizingId === doc.id}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm flex items-center space-x-1.5 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>{authorizingId === doc.id ? 'Processing PDF...' : 'Authorize & Index'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Authorized Documents */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2 mb-4">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>Authorized & Active in AI Studio ({authorizedDocs.length})</span>
            </h3>

            {authorizedDocs.length === 0 ? (
              <p className="text-xs text-slate-400">No authorized documents yet.</p>
            ) : (
              <div className="space-y-3">
                {authorizedDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start space-x-3">
                      <FileText className="w-5 h-5 text-brand-600 mt-0.5" />
                      <div>
                        <span className="font-semibold text-sm text-slate-900 block">{doc.title}</span>
                        <span className="text-xs text-slate-500">
                          {doc.doc_type.replace('_', ' ')} • {doc.chunks_count} indexed chunks • Status: {doc.processing_status}
                        </span>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                      Authorized
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
