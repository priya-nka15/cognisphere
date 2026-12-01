import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  BookMarked,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Camera,
  ShieldCheck,
  X,
  AlertCircle,
} from 'lucide-react';

interface BorrowRecord {
  id: string;
  book_title: string | null;
  copy_number: number | null;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  renewal_count: number;
  status: string;
  is_overdue: boolean;
}

export const MyLoansPage: React.FC = () => {
  const [loans, setLoans] = useState<BorrowRecord[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [renewMsg, setRenewMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Student Online Renewal Verification Modal State
  const [verifyingLoan, setVerifyingLoan] = useState<BorrowRecord | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [conditionNotes, setConditionNotes] = useState('');

  const fetchLoans = async () => {
    setLoading(true);
    try {
      const [loanRes, noticeRes] = await Promise.all([
        api.get('/circulation/my-loans'),
        api.get('/notifications/my').catch(() => ({ data: [] })),
      ]);
      setLoans(loanRes.data);
      setNotices(noticeRes.data || []);
    } catch (err) {
      console.error('Failed to load my loans', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, []);

  const openRenewVerification = (loan: BorrowRecord) => {
    setRenewMsg(null);
    setVerifyingLoan(loan);
    setPhotoFile(null);
    setPhotoPreview(null);
    setConditionNotes('');
  };

  const closeRenewVerification = () => {
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setVerifyingLoan(null);
    setPhotoFile(null);
    setPhotoPreview(null);
    setConditionNotes('');
  };

  const handleConfirmOnlineRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingLoan || !photoFile) return;
    setRenewingId(verifyingLoan.id);
    setRenewMsg(null);

    const formData = new FormData();
    formData.append('record_id', verifyingLoan.id);
    formData.append('duration_days', '14');
    if (conditionNotes.trim()) {
      formData.append('condition_notes', conditionNotes.trim());
    }
    formData.append('photo', photoFile);

    try {
      await api.post('/circulation/renew-online', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 45000,
      });
      const bookTitle = verifyingLoan.book_title || 'Book';
      closeRenewVerification();
      setRenewMsg({
        type: 'success',
        text: `"${bookTitle}" verified (book name & photo timing) and renewed online for +14 days!`,
      });
      await fetchLoans();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      const errText =
        typeof detail === 'string'
          ? detail
          : Array.isArray(detail) && detail.length > 0
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
          : status === 401
          ? 'Your session expired. Please sign in again and retry.'
          : status >= 500
          ? `Backend server error or unreachable (HTTP ${status}). Check your uvicorn terminal.`
          : err?.message || 'Failed to renew book online.';
      setRenewMsg({
        type: 'error',
        text: errText,
      });
    } finally {
      setRenewingId(null);
    }
  };

  const activeLoans = loans.filter((l) => l.status === 'active' || l.status === 'overdue');
  const pastLoans = loans.filter((l) => l.status === 'returned');

  const isEligibleToRenew =
    Boolean(verifyingLoan) &&
    (verifyingLoan?.renewal_count ?? 0) < 2 &&
    !verifyingLoan?.is_overdue &&
    Boolean(photoFile);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Borrowings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review your active academic loans, track return due dates, and renew books online with GPS &amp; condition photo verification.
        </p>
      </div>

      {renewMsg && !verifyingLoan && (
        <div
          className={`mb-6 p-4 rounded-2xl border flex items-center space-x-2 text-sm ${
            renewMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {renewMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{renewMsg.text}</span>
        </div>
      )}

      {/* Library Notices */}
      {notices.length > 0 && (
        <div className="mb-8 space-y-3">
          {notices.map((n) => (
            <div key={n.id} className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start space-x-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-xs">
                <h4 className="font-bold text-amber-900 text-sm">{n.subject}</h4>
                <p className="text-amber-800 mt-1 whitespace-pre-line">{n.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Loans Section */}
      <div className="mb-10">
        <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2 mb-4">
          <BookMarked className="w-5 h-5 text-brand-600" />
          <span>Currently Issued Books ({activeLoans.length})</span>
        </h2>

        {loading ? (
          <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
        ) : activeLoans.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <p className="font-semibold text-slate-800">No active loans</p>
            <p className="text-xs text-slate-400 mt-1">
              You do not have any books currently checked out.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeLoans.map((loan) => (
              <div
                key={loan.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                        loan.is_overdue
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {loan.is_overdue ? 'Overdue' : 'Active'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      Copy #{loan.copy_number}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{loan.book_title}</h3>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <span>Issued: {new Date(loan.borrow_date).toLocaleDateString()}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      {loan.is_overdue ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Calendar className="w-4 h-4 text-brand-600" />
                      )}
                      <span className={loan.is_overdue ? 'text-rose-600 font-bold' : 'font-medium'}>
                        Due: {new Date(loan.due_date).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">
                    Renewals: {loan.renewal_count} / 2
                  </span>
                  <button
                    onClick={() => openRenewVerification(loan)}
                    disabled={loan.renewal_count >= 2 || loan.is_overdue || renewingId === loan.id}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs transition-colors disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${renewingId === loan.id ? 'animate-spin' : ''}`} />
                    <span>
                      {loan.is_overdue
                        ? 'Overdue — Return in Library'
                        : loan.renewal_count >= 2
                        ? 'Max Renewals Reached'
                        : 'Renew Online (+14 days)'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Borrowing History */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 mb-4">Past Borrowing History</h2>
        {pastLoans.length === 0 ? (
          <p className="text-xs text-slate-400">No previous borrowing history recorded.</p>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-6 py-3">Book Title</th>
                  <th className="px-6 py-3">Issued</th>
                  <th className="px-6 py-3">Returned</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pastLoans.map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3.5 font-medium text-slate-900">{p.book_title}</td>
                    <td className="px-6 py-3.5">{new Date(p.borrow_date).toLocaleDateString()}</td>
                    <td className="px-6 py-3.5 text-slate-500">
                      {p.return_date ? new Date(p.return_date).toLocaleDateString() : 'Returned'}
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                        Returned
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Online Renewal Verification Modal */}
      {verifyingLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="max-w-lg w-full max-h-[90vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-brand-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Online Renewal Verification</h3>
                  <p className="text-xs text-slate-500">
                    {verifyingLoan.book_title} (Copy #{verifyingLoan.copy_number})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeRenewVerification}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmOnlineRenew} className="p-6 space-y-4 overflow-y-auto">
              {renewMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{renewMsg.text}</span>
                </div>
              )}

              <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <label className="text-xs font-bold text-slate-700 uppercase flex items-center space-x-1.5">
                  <Camera className="w-4 h-4 text-brand-600" />
                  <span>Upload GPS Book Photo *</span>
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (photoPreview) URL.revokeObjectURL(photoPreview);
                      setPhotoFile(f);
                      setPhotoPreview(URL.createObjectURL(f));
                      setRenewMsg(null);
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700"
                />
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt="GPS book photo preview"
                    className="w-full max-h-44 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                )}
                <p className="text-[11px] text-slate-500">
                  Only the book name and GPS photo capture time (within ±20 mins of upload time) are verified. GPS address/location is not restricted.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Physical Condition Notes (Optional)
                </label>
                <input
                  type="text"
                  value={conditionNotes}
                  onChange={(e) => setConditionNotes(e.target.value)}
                  placeholder="e.g. Cover intact, no torn pages..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider">
                    Online Renewal Checklist
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      isEligibleToRenew
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isEligibleToRenew ? 'Ready to Verify' : 'GPS Photo Required'}
                  </span>
                </div>
                <ul className="text-xs text-slate-700 space-y-1">
                  <li>{verifyingLoan.renewal_count < 2 ? '✅' : '❌'} Renewal limit ({verifyingLoan.renewal_count}/2 used)</li>
                  <li>{!verifyingLoan.is_overdue ? '✅' : '❌'} Not overdue</li>
                  <li>{photoFile ? '✅' : '⬜'} GPS book photo attached (checks book name &amp; photo timing only)</li>
                </ul>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-1">
                <button
                  type="button"
                  onClick={closeRenewVerification}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isEligibleToRenew || renewingId === verifyingLoan.id}
                  className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-md shadow-brand-500/20 disabled:opacity-40"
                >
                  {renewingId === verifyingLoan.id ? 'Renewing...' : 'Verify & Renew (+14 Days)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
