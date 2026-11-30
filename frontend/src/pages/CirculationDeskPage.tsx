import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  Library,
  BookCheck,
  RotateCcw,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';

interface CirculationRecord {
  id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  copy_id: string;
  book_title: string | null;
  copy_number: number | null;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  renewal_count: number;
  status: string;
  is_overdue: boolean;
}

interface CirculationSummary {
  total_active_loans: number;
  total_overdue_loans: number;
  total_returned_today: number;
}

export const CirculationDeskPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'monitoring' | 'issue' | 'return'>('monitoring');
  const [records, setRecords] = useState<CirculationRecord[]>([]);
  const [summary, setSummary] = useState<CirculationSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | 'overdue' | 'returned' | ''>('active');
  const [loading, setLoading] = useState(true);

  // Issue Form State
  const [issueUserId, setIssueUserId] = useState('');
  const [issueCopyId, setIssueCopyId] = useState('');
  const [issueDays, setIssueDays] = useState(14);
  const [issueMsg, setIssueMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Return Form State
  const [returnCopyId, setReturnCopyId] = useState('');
  const [returnMsg, setReturnMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchDeskData = async () => {
    setLoading(true);
    try {
      const [recRes, sumRes] = await Promise.all([
        api.get('/circulation/desk', {
          params: { status_filter: statusFilter || undefined, page_size: 50 },
        }),
        api.get('/circulation/summary'),
      ]);
      setRecords(recRes.data.records);
      setSummary(sumRes.data);
    } catch (err) {
      console.error('Failed to load circulation desk', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeskData();
  }, [statusFilter]);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueMsg(null);
    try {
      await api.post('/circulation/issue', {
        user_id: issueUserId.trim(),
        copy_id: issueCopyId.trim(),
        duration_days: Number(issueDays),
      });
      setIssueMsg({ type: 'success', text: 'Book copy issued successfully.' });
      setIssueCopyId('');
      fetchDeskData();
    } catch (err: any) {
      setIssueMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to issue book copy.',
      });
    }
  };

  const handleReturn = async (copyIdToReturn?: string) => {
    setReturnMsg(null);
    const id = copyIdToReturn || returnCopyId.trim();
    if (!id) return;
    try {
      await api.post('/circulation/return', { copy_id: id });
      setReturnMsg({ type: 'success', text: 'Book copy marked as returned.' });
      setReturnCopyId('');
      fetchDeskData();
    } catch (err: any) {
      setReturnMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to return book copy.',
      });
    }
  };

  const handleRenew = async (recordId: string) => {
    try {
      await api.post('/circulation/renew', { record_id: recordId, duration_days: 14 });
      fetchDeskData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Renewal failed.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Circulation Desk</h1>
          <p className="text-sm text-slate-500 mt-1">
            Librarian console for book issues, returns, active loans, and overdue monitoring.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600">
              <Library className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Loans</span>
              <div className="text-2xl font-bold text-slate-900">{summary.total_active_loans}</div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Overdue Loans</span>
              <div className="text-2xl font-bold text-rose-600">{summary.total_overdue_loans}</div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <BookCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Returned Today</span>
              <div className="text-2xl font-bold text-emerald-600">{summary.total_returned_today}</div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="flex space-x-2 border-b border-slate-200 mb-6">
        <button
          onClick={() => setActiveTab('monitoring')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'monitoring'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Desk Monitoring</span>
        </button>

        <button
          onClick={() => setActiveTab('issue')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'issue'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ArrowRight className="w-4 h-4" />
          <span>Quick Issue</span>
        </button>

        <button
          onClick={() => setActiveTab('return')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'return'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Quick Return</span>
        </button>
      </div>

      {/* Tab 1: Desk Monitoring */}
      {activeTab === 'monitoring' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Circulation Register
            </span>

            <div className="flex space-x-2">
              {(['active', 'overdue', 'returned', ''] as const).map((filterVal) => (
                <button
                  key={filterVal}
                  onClick={() => setStatusFilter(filterVal)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                    statusFilter === filterVal
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {filterVal || 'All'}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-slate-400">Loading circulation records...</div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center text-slate-500">No circulation records found in this view.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3.5">Book & Copy</th>
                    <th className="px-6 py-3.5">Borrower</th>
                    <th className="px-6 py-3.5">Issue Date</th>
                    <th className="px-6 py-3.5">Due Date</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4">
                        <span className="font-semibold text-slate-900 block">{r.book_title || 'Unknown Title'}</span>
                        <span className="text-xs text-slate-400 font-mono">
                          Copy #{r.copy_number} • ID: {r.copy_id.slice(0, 8)}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-800 block">{r.user_name || 'Member'}</span>
                        <span className="text-xs text-slate-400">{r.user_email}</span>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-500">
                        {new Date(r.borrow_date).toLocaleDateString()}
                      </td>

                      <td className="px-6 py-4 text-xs font-medium">
                        <span className={r.is_overdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                          {new Date(r.due_date).toLocaleDateString()}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                            r.status === 'overdue' || r.is_overdue
                              ? 'bg-rose-100 text-rose-700'
                              : r.status === 'active'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {r.is_overdue ? 'OVERDUE' : r.status}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right space-x-2">
                        {r.status === 'active' && (
                          <>
                            <button
                              onClick={() => handleRenew(r.id)}
                              disabled={r.renewal_count >= 2}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                              title="Renew +14 days"
                            >
                              Renew ({r.renewal_count}/2)
                            </button>
                            <button
                              onClick={() => handleReturn(r.copy_id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium shadow-sm"
                            >
                              Return
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Issue Form */}
      {activeTab === 'issue' && (
        <div className="max-w-xl mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-1">Issue Book Copy</h3>
          <p className="text-xs text-slate-500 mb-6">
            Enter Borrower User UUID and Copy UUID to check out a book copy.
          </p>

          {issueMsg && (
            <div
              className={`p-4 rounded-xl mb-4 flex items-center space-x-2 text-sm ${
                issueMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {issueMsg.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
              )}
              <span>{issueMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleIssue} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">User UUID *</label>
              <input
                type="text"
                required
                value={issueUserId}
                onChange={(e) => setIssueUserId(e.target.value)}
                placeholder="e.g. 7f921ab0-8c29-4e4b-9721-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Book Copy UUID *</label>
              <input
                type="text"
                required
                value={issueCopyId}
                onChange={(e) => setIssueCopyId(e.target.value)}
                placeholder="e.g. 3a10b42c-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Borrow Duration (Days)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={issueDays}
                onChange={(e) => setIssueDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-md shadow-brand-500/20"
            >
              Issue Copy
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Return Form */}
      {activeTab === 'return' && (
        <div className="max-w-xl mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-1">Return Book Copy</h3>
          <p className="text-xs text-slate-500 mb-6">
            Enter the Copy UUID from the barcode to check the book back in.
          </p>

          {returnMsg && (
            <div
              className={`p-4 rounded-xl mb-4 flex items-center space-x-2 text-sm ${
                returnMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {returnMsg.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
              )}
              <span>{returnMsg.text}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Book Copy UUID *</label>
              <input
                type="text"
                value={returnCopyId}
                onChange={(e) => setReturnCopyId(e.target.value)}
                placeholder="Scan or enter Copy UUID..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
              />
            </div>

            <button
              type="button"
              onClick={() => handleReturn()}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md shadow-emerald-500/20"
            >
              Check In Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
