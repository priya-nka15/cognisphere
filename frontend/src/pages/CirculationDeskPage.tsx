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
  user_usn: string | null;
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

interface StudentOption {
  id: string;
  name: string;
  usn: string | null;
  email: string;
}

interface BookCopyOption {
  id: string;
  copy_number: number;
  status: string;
  location: string | null;
}

interface BookOption {
  id: string;
  title: string;
  copies: BookCopyOption[];
}

export const CirculationDeskPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'monitoring' | 'issue' | 'return' | 'reminders'>('monitoring');
  const [records, setRecords] = useState<CirculationRecord[]>([]);
  const [summary, setSummary] = useState<CirculationSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | 'overdue' | 'returned' | ''>('active');
  const [loading, setLoading] = useState(true);

  // Dropdown data for Issue/Return
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [books, setBooks] = useState<BookOption[]>([]);
  const [selectedBookId, setSelectedBookId] = useState('');

  // Issue Form State
  const [issueUsn, setIssueUsn] = useState('');
  const [issueCopyId, setIssueCopyId] = useState('');
  const [issueDays, setIssueDays] = useState(14);
  const [issueMsg, setIssueMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [quickRegName, setQuickRegName] = useState('');
  const [quickRegEmail, setQuickRegEmail] = useState('');
  const [quickRegLoading, setQuickRegLoading] = useState(false);

  // Return & Direct Renewal Form State
  const [returnCopyId, setReturnCopyId] = useState('');
  const [conditionNotes, setConditionNotes] = useState('');
  const [returnMsg, setReturnMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Overdue Reminders (Operations Agent) State
  const [draftReminders, setDraftReminders] = useState<any[]>([]);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const fetchDeskData = async () => {
    setLoading(true);
    try {
      const [recRes, sumRes, studRes, bookRes] = await Promise.all([
        api.get('/circulation/desk', {
          params: { status_filter: statusFilter || undefined, page_size: 50 },
        }),
        api.get('/circulation/summary'),
        api.get('/users/students').catch(() => ({ data: { users: [] } })),
        api.get('/catalogue/books', { params: { page_size: 100 } }).catch(() => ({ data: { books: [] } })),
      ]);
      setRecords(recRes.data.records);
      setSummary(sumRes.data);
      setStudents(studRes.data.users || []);
      setBooks(bookRes.data.books || []);
    } catch (err) {
      console.error('Failed to load circulation desk', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeskData();
  }, [statusFilter]);

  const selectedBook = books.find((b) => b.id === selectedBookId);
  const availableCopiesForBook = selectedBook?.copies.filter((c) => c.status === 'available') || [];

  const normalizedInputUsn = issueUsn.trim().toUpperCase();
  const matchedStudent = normalizedInputUsn
    ? students.find((s) => s.usn?.toUpperCase() === normalizedInputUsn)
    : undefined;
  const matchedStudentActiveLoans = matchedStudent
    ? records.filter((r) => r.user_id === matchedStudent.id && (r.status === 'active' || r.status === 'overdue')).length
    : 0;

  const generateOverdueDrafts = async () => {
    setLoadingReminders(true);
    setReminderMsg(null);
    try {
      const res = await api.post('/agents/operations');
      setDraftReminders(res.data.draft_reminders_prepared || []);
    } catch (err: any) {
      setReminderMsg(err.response?.data?.detail || 'Failed to run Operations Agent.');
    } finally {
      setLoadingReminders(false);
    }
  };

  const approveAndSendReminder = async (draft: any, idx: number) => {
    try {
      const createRes = await api.post('/notifications', {
        recipient_id: draft.user_id,
        subject: draft.proposed_subject,
        body: draft.proposed_body,
        notification_type: 'overdue_reminder',
      });
      await api.post(`/notifications/${createRes.data.id}/approve`);
      setDraftReminders((prev) => prev.filter((_, i) => i !== idx));
      setReminderMsg(`Approved and sent overdue reminder to ${draft.user_name} (${draft.user_email}).`);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to approve reminder.');
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueMsg(null);
    try {
      await api.post('/circulation/issue', {
        usn: issueUsn.trim().toUpperCase(),
        copy_id: issueCopyId.trim(),
        duration_days: Number(issueDays),
      });
      setIssueMsg({ type: 'success', text: `Book copy issued to USN ${issueUsn.trim().toUpperCase()} successfully.` });
      setIssueCopyId('');
      setIssueUsn('');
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
      await api.post('/circulation/return', {
        copy_id: id,
        condition_notes: conditionNotes.trim() || null,
      });
      setReturnMsg({ type: 'success', text: 'Book copy checked in and marked as returned.' });
      setReturnCopyId('');
      setConditionNotes('');
      fetchDeskData();
    } catch (err: any) {
      setReturnMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Failed to return book copy.',
      });
    }
  };

  const handleDirectRenew = async (recordId: string) => {
    setReturnMsg(null);
    try {
      await api.post('/circulation/renew', {
        record_id: recordId,
        duration_days: 14,
      });
      setReturnMsg({ type: 'success', text: 'Book copy renewed directly for +14 days!' });
      setReturnCopyId('');
      setConditionNotes('');
      fetchDeskData();
    } catch (err: any) {
      setReturnMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Renewal failed.',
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

  const activeBorrowedRecords = records.filter((r) => r.status === 'active' || r.status === 'overdue');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Circulation Desk</h1>
          <p className="text-sm text-slate-500 mt-1">
            Librarian console to issue books (mark taken), check in returns, renew loans, and monitor overdue items.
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
          <span>Issue Book (Mark Taken)</span>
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
          <span>Return Book</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('reminders');
            if (draftReminders.length === 0) generateOverdueDrafts();
          }}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'reminders'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Overdue Reminders</span>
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
                        <span className="font-mono font-bold text-slate-900 block">
                          {r.user_usn || r.user_name || 'Member'}
                        </span>
                        <span className="text-xs text-slate-400">
                          {r.user_usn ? `${r.user_name} • ` : ''}{r.user_email}
                        </span>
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
                          {r.is_overdue ? 'OVERDUE' : r.status === 'active' ? 'TAKEN' : r.status}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right space-x-2">
                        {(r.status === 'active' || r.status === 'overdue') && (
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
                              Mark Returned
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

      {/* Tab 2: Issue Form (Student & Book Dropdowns) */}
      {activeTab === 'issue' && (
        <div className="max-w-xl mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-1">Issue Book Copy (Mark as Taken)</h3>
          <p className="text-xs text-slate-500 mb-6">
            Select a student and an available book copy to issue it.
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
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Student USN *</label>
              <input
                type="text"
                required
                list="student-usn-list"
                value={issueUsn}
                onChange={(e) => setIssueUsn(e.target.value.toUpperCase())}
                placeholder="e.g. 1RN24CS001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white font-mono uppercase"
              />
              <datalist id="student-usn-list">
                {students
                  .filter((s) => s.usn)
                  .map((s) => (
                    <option key={s.id} value={s.usn!}>
                      {s.usn} — {s.name}
                    </option>
                  ))}
              </datalist>

              {normalizedInputUsn && (
                <div
                  className={`mt-2 p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                    matchedStudent
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50/70 border-amber-200 text-amber-800'
                  }`}
                >
                  {matchedStudent ? (
                    <>
                      <span>
                        <strong>{matchedStudent.name}</strong> ({matchedStudent.email})
                      </span>
                      <span className="font-semibold">
                        Loans: {matchedStudentActiveLoans} / 3
                      </span>
                    </>
                  ) : (
                    <div className="w-full space-y-2">
                      <span className="block font-semibold">No student found with USN &quot;{normalizedInputUsn}&quot;. Register quickly:</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Student Full Name"
                          value={quickRegName}
                          onChange={(e) => setQuickRegName(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-800 text-xs"
                        />
                        <input
                          type="email"
                          placeholder="student@rnsit.ac.in"
                          value={quickRegEmail}
                          onChange={(e) => setQuickRegEmail(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-800 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={quickRegLoading || !quickRegName.trim() || !quickRegEmail.trim()}
                        onClick={async () => {
                          setQuickRegLoading(true);
                          try {
                            await api.post('/users/students', {
                              name: quickRegName.trim(),
                              usn: normalizedInputUsn,
                              email: quickRegEmail.trim().toLowerCase(),
                            });
                            setQuickRegName('');
                            setQuickRegEmail('');
                            await fetchDeskData();
                          } catch (err: any) {
                            alert(err.response?.data?.detail || 'Failed to register student');
                          } finally {
                            setQuickRegLoading(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {quickRegLoading ? 'Registering...' : `Register ${normalizedInputUsn}`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Select Book *</label>
              <select
                required
                value={selectedBookId}
                onChange={(e) => {
                  setSelectedBookId(e.target.value);
                  setIssueCopyId('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
              >
                <option value="">-- Choose a Book --</option>
                {books.map((b) => {
                  const avail = b.copies.filter((c) => c.status === 'available').length;
                  return (
                    <option key={b.id} value={b.id} disabled={avail === 0}>
                      {b.title} ({avail} available)
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedBookId && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Select Available Copy *</label>
                <select
                  required
                  value={issueCopyId}
                  onChange={(e) => setIssueCopyId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
                >
                  <option value="">-- Choose Physical Copy --</option>
                  {availableCopiesForBook.map((c) => (
                    <option key={c.id} value={c.id}>
                      Copy #{c.copy_number} — {c.location || 'Central Stack'}
                    </option>
                  ))}
                </select>
              </div>
            )}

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
              disabled={!issueUsn.trim() || !issueCopyId}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-md shadow-brand-500/20 disabled:opacity-50"
            >
              Issue Copy (Mark as Taken)
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Direct Return & Renewal at Library Desk */}
      {activeTab === 'return' && (() => {
        const selectedReturnRecord = activeBorrowedRecords.find(
          (r) => r.copy_id === returnCopyId.trim()
        );
        const underRenewalLimit = selectedReturnRecord ? selectedReturnRecord.renewal_count < 2 : false;
        const canDirectRenew = Boolean(selectedReturnRecord) && underRenewalLimit;

        return (
          <div className="max-w-2xl mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-1">Direct Return &amp; Renewal</h3>
              <p className="text-xs text-slate-500">
                Select a borrowed book copy to return or renew it directly at the library desk. GPS and photo verification are only required when students renew online.
              </p>
            </div>

            {returnMsg && (
              <div
                className={`p-4 rounded-xl flex items-center space-x-2 text-sm ${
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
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  1. Select Borrowed Book Copy *
                </label>
                <select
                  value={returnCopyId}
                  onChange={(e) => setReturnCopyId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
                >
                  <option value="">-- Choose a Borrowed Book --</option>
                  {activeBorrowedRecords.map((r) => (
                    <option key={r.id} value={r.copy_id}>
                      {r.book_title} (Copy #{r.copy_number}) — USN: {r.user_usn || r.user_name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedReturnRecord && (
                <>
                  {/* Borrower Summary */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Loan Details
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        Due: {new Date(selectedReturnRecord.due_date).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 grid grid-cols-2 gap-2 bg-white p-3 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-slate-400 block">Borrower:</span>
                        <span className="font-bold text-slate-900">
                          {selectedReturnRecord.user_name} ({selectedReturnRecord.user_usn || 'No USN'})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Renewals Used:</span>
                        <span className="font-bold text-slate-900">
                          {selectedReturnRecord.renewal_count} / 2 {selectedReturnRecord.is_overdue ? '• OVERDUE' : '• On Time'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Condition Notes */}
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

                  {/* Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleReturn()}
                      className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md shadow-emerald-500/20"
                    >
                      Confirm &amp; Mark Returned
                    </button>

                    <button
                      type="button"
                      disabled={!canDirectRenew}
                      onClick={() => handleDirectRenew(selectedReturnRecord.id)}
                      className="py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-md shadow-brand-500/20 disabled:opacity-40"
                    >
                      {underRenewalLimit ? 'Renew Directly (+14 Days)' : 'Max Renewals Reached (2/2)'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* Tab 4: Overdue Reminders (Operations Agent + Human Approval) */}
      {activeTab === 'reminders' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-lg font-bold text-slate-900">AI Operations Agent — Overdue Reminder Drafts</h3>
              <p className="text-xs text-slate-500">
                Draft notices are prepared automatically for overdue books and require librarian approval before sending.
              </p>
            </div>
            <button
              onClick={generateOverdueDrafts}
              disabled={loadingReminders}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
            >
              {loadingReminders ? 'Scanning...' : 'Refresh Overdue Scan'}
            </button>
          </div>

          {reminderMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
              {reminderMsg}
            </div>
          )}

          {loadingReminders ? (
            <div className="py-12 text-center text-slate-400 text-sm">Scanning circulation records for overdue books...</div>
          ) : draftReminders.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              No pending overdue reminders right now.
            </div>
          ) : (
            <div className="space-y-4">
              {draftReminders.map((draft, idx) => (
                <div key={idx} className="p-4 rounded-2xl border border-rose-200 bg-rose-50/30 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 text-sm">{draft.proposed_subject}</span>
                      <span className="block text-xs text-slate-500">
                        To: {draft.user_name} ({draft.user_email}) • Copy #{draft.copy_number}
                      </span>
                    </div>
                    <button
                      onClick={() => approveAndSendReminder(draft, idx)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                    >
                      Approve & Send Notice
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-100 whitespace-pre-line">
                    {draft.proposed_body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
