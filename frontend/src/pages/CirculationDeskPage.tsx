import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  Library, BookCheck, RotateCcw, AlertTriangle,
  ArrowRight, CheckCircle2, AlertCircle, Clock, RefreshCw,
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

type Tab = 'monitoring' | 'issue' | 'return';

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'monitoring', label: 'Desk Monitoring', icon: <Clock className="w-4 h-4" /> },
  { key: 'issue', label: 'Quick Issue', icon: <ArrowRight className="w-4 h-4" /> },
  { key: 'return', label: 'Quick Return', icon: <RotateCcw className="w-4 h-4" /> },
];

type StatusFilter = 'active' | 'overdue' | 'returned' | '';

const MSG_FILTER: { val: StatusFilter; label: string }[] = [
  { val: 'active', label: 'Active' },
  { val: 'overdue', label: 'Overdue' },
  { val: 'returned', label: 'Returned' },
  { val: '', label: 'All' },
];

export const CirculationDeskPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('monitoring');
  const [records, setRecords] = useState<CirculationRecord[]>([]);
  const [summary, setSummary] = useState<CirculationSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [loading, setLoading] = useState(true);

  // Issue form
  const [issueUserId, setIssueUserId] = useState('');
  const [issueCopyId, setIssueCopyId] = useState('');
  const [issueDays, setIssueDays] = useState(14);
  const [issueMsg, setIssueMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Return form
  const [returnCopyId, setReturnCopyId] = useState('');
  const [returnMsg, setReturnMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchDeskData = async () => {
    setLoading(true);
    try {
      const [recRes, sumRes] = await Promise.all([
        api.get('/circulation/desk', { params: { status_filter: statusFilter || undefined, page_size: 50 } }),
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

  useEffect(() => { fetchDeskData(); }, [statusFilter]);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueMsg(null);
    try {
      await api.post('/circulation/issue', {
        user_id: issueUserId.trim(), copy_id: issueCopyId.trim(), duration_days: Number(issueDays),
      });
      setIssueMsg({ type: 'success', text: 'Book copy issued successfully.' });
      setIssueCopyId('');
      fetchDeskData();
    } catch (err: any) {
      setIssueMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to issue book copy.' });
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
      setReturnMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to return book copy.' });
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

  const inputCls = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200/80 bg-white/70 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/60 font-mono transition-all';

  const Alert = ({ msg }: { msg: { type: 'success' | 'error'; text: string } }) => (
    <div className={`p-4 rounded-xl flex items-center gap-3 text-sm mb-4 border ${
      msg.type === 'success'
        ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200'
        : 'bg-rose-50/80 text-rose-700 border-rose-200'
    }`}>
      {msg.type === 'success'
        ? <CheckCircle2 className="w-5 h-5 shrink-0" />
        : <AlertCircle className="w-5 h-5 shrink-0" />}
      <span>{msg.text}</span>
    </div>
  );

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7">
        <div>
          <h1 className="section-title">Circulation Desk</h1>
          <p className="section-sub">Issue, return, and monitor book loans with transaction-safe operations.</p>
        </div>
        <button onClick={fetchDeskData} className="btn-ghost flex items-center gap-2 text-xs self-start md:self-auto">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-7">
          {[
            { label: 'Active Loans', value: summary.total_active_loans, icon: <Library className="w-6 h-6" />, color: 'text-blue-500', bg: 'bg-blue-50' },
            { label: 'Overdue Loans', value: summary.total_overdue_loans, icon: <AlertTriangle className="w-6 h-6" />, color: 'text-rose-500', bg: 'bg-rose-50', valColor: 'text-rose-600' },
            { label: 'Returned Today', value: summary.total_returned_today, icon: <BookCheck className="w-6 h-6" />, color: 'text-emerald-500', bg: 'bg-emerald-50', valColor: 'text-emerald-600' },
          ].map((c) => (
            <div key={c.label} className="glass-card p-5 flex items-center gap-4 hover:shadow-nova transition-shadow duration-200">
              <div className={`w-12 h-12 rounded-xl ${c.bg} flex items-center justify-center ${c.color} shrink-0`}>
                {c.icon}
              </div>
              <div>
                <span className="stat-label">{c.label}</span>
                <div className={`stat-number text-2xl ${c.valColor ?? 'text-slate-900'}`}>{c.value}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab Bar */}
      <div className="glass-card-sm p-1.5 inline-flex gap-1 mb-7 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              activeTab === t.key
                ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-nova'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Monitoring */}
      {activeTab === 'monitoring' && (
        <div className="glass-card overflow-hidden animate-slide-up">
          <div className="p-4 border-b border-white/60 flex items-center justify-between gap-4 flex-wrap">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-widest">Circulation Register</span>
            <div className="flex gap-2 flex-wrap">
              {MSG_FILTER.map(({ val, label }) => (
                <button
                  key={val}
                  onClick={() => setStatusFilter(val)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-all ${
                    statusFilter === val
                      ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-white shadow-nova'
                      : 'bg-white/60 border border-slate-200 text-slate-600 hover:border-blue-200 hover:text-blue-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center">
              <div className="flex justify-center gap-2 mb-3">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
              <p className="text-sm text-slate-500">Loading circulation records…</p>
            </div>
          ) : records.length === 0 ? (
            <div className="p-14 text-center text-slate-500 text-sm">No circulation records found in this view.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/60">
                  <tr>
                    {['Book & Copy', 'Borrower', 'Issue Date', 'Due Date', 'Status', 'Actions'].map((h, i) => (
                      <th key={h} className={`px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-widest ${i === 5 ? 'text-right' : ''}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/60">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-white/40 transition-colors">
                      <td className="px-5 py-4">
                        <span className="font-bold text-slate-900 block leading-snug">{r.book_title || 'Unknown Title'}</span>
                        <span className="text-xs text-slate-400 font-mono">Copy #{r.copy_number} · {r.copy_id.slice(0, 8)}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-semibold text-slate-800 block">{r.user_name || 'Member'}</span>
                        <span className="text-xs text-slate-400">{r.user_email}</span>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500">{new Date(r.borrow_date).toLocaleDateString()}</td>
                      <td className="px-5 py-4 text-xs font-semibold">
                        <span className={r.is_overdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                          {new Date(r.due_date).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                          r.status === 'overdue' || r.is_overdue ? 'bg-rose-100 text-rose-700'
                          : r.status === 'active' ? 'bg-amber-100 text-amber-700'
                          : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {r.is_overdue ? 'OVERDUE' : r.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        {r.status === 'active' && (
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleRenew(r.id)}
                              disabled={r.renewal_count >= 2}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                            >
                              Renew ({r.renewal_count}/2)
                            </button>
                            <button
                              onClick={() => handleReturn(r.copy_id)}
                              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-white text-xs font-semibold shadow-sm hover:shadow-md transition-all"
                            >
                              Return
                            </button>
                          </div>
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

      {/* Tab 2: Issue */}
      {activeTab === 'issue' && (
        <div className="max-w-xl mx-auto glass-card p-7 animate-slide-up">
          <h3 className="text-lg font-black text-slate-900 mb-1">Issue Book Copy</h3>
          <p className="text-xs text-slate-500 mb-6 leading-relaxed">
            Enter the Borrower User UUID and Book Copy UUID to check out a copy. All transactions use <code className="bg-slate-100 px-1 rounded text-blue-600">SELECT FOR UPDATE</code> row locking.
          </p>

          {issueMsg && <Alert msg={issueMsg} />}

          <form onSubmit={handleIssue} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">User UUID *</label>
              <input type="text" required value={issueUserId} onChange={(e) => setIssueUserId(e.target.value)}
                placeholder="e.g. 7f921ab0-8c29-4e4b-9721-…" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Book Copy UUID *</label>
              <input type="text" required value={issueCopyId} onChange={(e) => setIssueCopyId(e.target.value)}
                placeholder="e.g. 3a10b42c-…" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Borrow Duration (days)</label>
              <input type="number" min={1} max={60} value={issueDays} onChange={(e) => setIssueDays(Number(e.target.value))}
                className={inputCls.replace('font-mono', '')} />
            </div>
            <button type="submit" className="btn-nova w-full text-center">
              Issue Copy
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Return */}
      {activeTab === 'return' && (
        <div className="max-w-xl mx-auto glass-card p-7 animate-slide-up">
          <h3 className="text-lg font-black text-slate-900 mb-1">Return Book Copy</h3>
          <p className="text-xs text-slate-500 mb-6 leading-relaxed">
            Enter the Copy UUID from the barcode label to check the book back in and update availability.
          </p>

          {returnMsg && <Alert msg={returnMsg} />}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">Book Copy UUID *</label>
              <input type="text" value={returnCopyId} onChange={(e) => setReturnCopyId(e.target.value)}
                placeholder="Scan or enter Copy UUID…" className={inputCls} />
            </div>
            <button
              type="button"
              onClick={() => handleReturn()}
              className="btn-nova w-full text-center"
            >
              Check In Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
