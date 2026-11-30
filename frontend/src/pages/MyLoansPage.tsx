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

  useEffect(() => { fetchLoans(); }, []);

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
    <div className="page-wrapper">
      <div className="mb-7">
        <h1 className="section-title">My Borrowings</h1>
        <p className="section-sub">Review active loans, track return dates, and renew books online.</p>
      </div>

      {/* Active Loans */}
      <div className="mb-10">
        <h2 className="text-base font-black text-slate-800 flex items-center gap-2 mb-5">
          <BookMarked className="w-5 h-5 text-blue-500" />
          Currently Issued Books
          <span className="badge-blue">{activeLoans.length}</span>
        </h2>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="glass-card h-40 shimmer" />
            ))}
          </div>
        ) : activeLoans.length === 0 ? (
          <div className="glass-card p-10 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
            <p className="font-bold text-slate-800">No active loans</p>
            <p className="text-xs text-slate-500 mt-1">You do not have any books currently checked out.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeLoans.map((loan) => (
              <div key={loan.id} className={`glass-card p-5 flex flex-col justify-between hover:shadow-nova transition-shadow duration-200 ${loan.is_overdue ? 'border-rose-200/60' : ''}`}>
                <div>
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                      loan.is_overdue ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {loan.is_overdue ? 'Overdue' : 'Active'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">Copy #{loan.copy_number}</span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 leading-snug">{loan.book_title}</h3>
                  <div className="mt-4 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <span>Issued: {new Date(loan.borrow_date).toLocaleDateString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {loan.is_overdue
                        ? <AlertTriangle className="w-4 h-4 text-rose-500" />
                        : <Calendar className="w-4 h-4 text-blue-500" />
                      }
                      <span className={loan.is_overdue ? 'text-rose-600 font-bold' : 'font-medium'}>
                        Due: {new Date(loan.due_date).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-white/60 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">
                    Renewals: {loan.renewal_count} / 2
                  </span>
                  <button
                    onClick={() => handleRenew(loan.id)}
                    disabled={loan.renewal_count >= 2 || renewingId === loan.id}
                    className="btn-nova-sm flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3 h-3 ${renewingId === loan.id ? 'animate-spin' : ''}`} />
                    Renew +14 days
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* History */}
      <div>
        <h2 className="text-base font-black text-slate-800 mb-5">Past Borrowing History</h2>
        {pastLoans.length === 0 ? (
          <p className="text-xs text-slate-400">No previous borrowing history recorded.</p>
        ) : (
          <div className="glass-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/60">
                <tr>
                  {['Book Title', 'Issued', 'Returned', 'Status'].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/60 text-xs">
                {pastLoans.map((p) => (
                  <tr key={p.id} className="hover:bg-white/40 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{p.book_title}</td>
                    <td className="px-5 py-3.5 text-slate-600">{new Date(p.borrow_date).toLocaleDateString()}</td>
                    <td className="px-5 py-3.5 text-slate-500">{p.return_date ? new Date(p.return_date).toLocaleDateString() : '—'}</td>
                    <td className="px-5 py-3.5">
                      <span className="badge-emerald">Returned</span>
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
