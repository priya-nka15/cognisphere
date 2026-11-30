import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { BookMarked, Calendar, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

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
  const [loading, setLoading] = useState(true);
  const [renewingId, setRenewingId] = useState<string | null>(null);

  const fetchLoans = async () => {
    setLoading(true);
    try {
      const res = await api.get('/circulation/my-loans');
      setLoans(res.data);
    } catch (err) {
      console.error('Failed to load my loans', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, []);

  const handleRenew = async (recordId: string) => {
    setRenewingId(recordId);
    try {
      await api.post('/circulation/renew', { record_id: recordId, duration_days: 14 });
      await fetchLoans();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to renew book.');
    } finally {
      setRenewingId(null);
    }
  };

  const activeLoans = loans.filter((l) => l.status === 'active' || l.status === 'overdue');
  const pastLoans = loans.filter((l) => l.status === 'returned');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Borrowings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review your active academic loans, track return due dates, and renew books online.
        </p>
      </div>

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
                    onClick={() => handleRenew(loan.id)}
                    disabled={loan.renewal_count >= 2 || renewingId === loan.id}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs transition-colors disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${renewingId === loan.id ? 'animate-spin' : ''}`} />
                    <span>Renew (+14 days)</span>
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
    </div>
  );
};
