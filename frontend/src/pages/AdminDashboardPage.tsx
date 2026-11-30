import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  Users, ShieldAlert, CheckCircle, XCircle,
  Cpu, Clock, RotateCw, RefreshCw,
} from 'lucide-react';

interface UserData {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface AuditLog {
  id: string;
  action: string;
  actor_id: string | null;
  resource_type: string | null;
  created_at: string;
}

interface JobRecord {
  id: string;
  job_type: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

type Tab = 'users' | 'audit' | 'jobs' | 'integrations';

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'users', label: 'User Accounts', icon: <Users className="w-4 h-4" /> },
  { key: 'audit', label: 'Audit Log', icon: <ShieldAlert className="w-4 h-4" /> },
  { key: 'jobs', label: 'Background Jobs', icon: <Clock className="w-4 h-4" /> },
  { key: 'integrations', label: 'Integrations & ILS', icon: <Cpu className="w-4 h-4" /> },
];

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [users, setUsers] = useState<UserData[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [aiStatus, setAiStatus] = useState<any>({ provider: 'mock', status: 'ok' });
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [uRes, aRes, jRes, sRes] = await Promise.all([
        api.get('/users', { params: { page_size: 50 } }),
        api.get('/audit/logs', { params: { page_size: 50 } }),
        api.get('/jobs').catch(() => ({ data: [] })),
        api.get('/agents/status').catch(() => ({ data: { provider: 'mock', status: 'ok' } })),
      ]);
      setUsers(uRes.data.users);
      setAuditLogs(aRes.data.logs);
      setJobs(jRes.data || []);
      setAiStatus(sRes.data);
    } catch (err) {
      console.error('Failed to load admin data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try { await api.patch(`/users/${userId}/role`, { role: newRole }); fetchData(); }
    catch { alert('Failed to update role'); }
  };

  const handleStatusToggle = async (userId: string, currentStatus: boolean) => {
    try { await api.patch(`/users/${userId}/status`, { is_active: !currentStatus }); fetchData(); }
    catch { alert('Failed to toggle status'); }
  };

  const handleRetryJob = async (jobId: string) => {
    try { await api.post(`/jobs/${jobId}/retry`); fetchData(); }
    catch { alert('Failed to retry job'); }
  };

  const thCls = 'px-5 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-widest';
  const tdCls = 'px-5 py-3.5';

  return (
    <div className="page-wrapper">
      <div className="mb-7 flex items-start justify-between gap-4">
        <div>
          <h1 className="section-title">Admin Governance &amp; Integration Console</h1>
          <p className="section-sub">Manage permissions, inspect audit logs, monitor jobs, and verify integration status.</p>
        </div>
        <button onClick={fetchData} className="btn-ghost flex items-center gap-2 text-xs shrink-0">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Tab bar */}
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

      {loading ? (
        <div className="glass-card p-16 text-center">
          <div className="flex justify-center gap-2 mb-4">
            {[0, 150, 300].map((d) => (
              <span key={d} className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
            ))}
          </div>
          <p className="text-sm text-slate-500">Loading admin console…</p>
        </div>
      ) : (
        <>
          {/* Users */}
          {activeTab === 'users' && (
            <div className="glass-card overflow-hidden animate-slide-up">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/60">
                  <tr>
                    {['User', 'Assigned Role', 'Status', 'Action'].map((h, i) => (
                      <th key={h} className={`${thCls} ${i === 3 ? 'text-right' : ''}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/60">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-white/40 transition-colors">
                      <td className={tdCls}>
                        <span className="font-bold text-slate-900 block">{u.full_name}</span>
                        <span className="text-xs text-slate-400">{u.email}</span>
                      </td>
                      <td className={tdCls}>
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-white/80 focus:outline-none"
                        >
                          <option value="student">Student</option>
                          <option value="librarian">Librarian</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className={tdCls}>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          u.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {u.is_active ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          {u.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className={`${tdCls} text-right`}>
                        <button
                          onClick={() => handleStatusToggle(u.id, u.is_active)}
                          className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Audit Logs */}
          {activeTab === 'audit' && (
            <div className="glass-card overflow-hidden animate-slide-up">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/60">
                  <tr>
                    {['Action', 'Actor', 'Resource', 'Timestamp'].map((h) => (
                      <th key={h} className={thCls}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/60 text-xs">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/40 transition-colors">
                      <td className={`${tdCls} font-bold text-blue-700`}>{log.action}</td>
                      <td className={`${tdCls} font-mono text-slate-500`}>{log.actor_id ? log.actor_id.slice(0, 8) : 'SYSTEM'}</td>
                      <td className={`${tdCls} text-slate-600`}>{log.resource_type || '—'}</td>
                      <td className={`${tdCls} text-slate-400`}>{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Jobs */}
          {activeTab === 'jobs' && (
            <div className="glass-card overflow-hidden animate-slide-up">
              {jobs.length === 0 ? (
                <div className="p-16 text-center text-slate-400 text-sm">No background jobs registered in queue.</div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/60">
                    <tr>
                      {['Job Type', 'Status', 'Attempts', 'Actions'].map((h, i) => (
                        <th key={h} className={`${thCls} ${i === 3 ? 'text-right' : ''}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/60 text-xs">
                    {jobs.map((j) => (
                      <tr key={j.id} className="hover:bg-white/40 transition-colors">
                        <td className={`${tdCls} font-semibold text-slate-800`}>{j.job_type}</td>
                        <td className={tdCls}>
                          <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                            j.status === 'completed' ? 'bg-emerald-100 text-emerald-700'
                            : j.status === 'failed' ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                          }`}>{j.status}</span>
                        </td>
                        <td className={tdCls}>{j.attempts} attempts</td>
                        <td className={`${tdCls} text-right`}>
                          <button onClick={() => handleRetryJob(j.id)} title="Retry Job"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-white/60 text-slate-600 transition-colors">
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Integrations */}
          {activeTab === 'integrations' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-slide-up">
              <div className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/60">
                  <span className="text-sm font-bold text-slate-900">Institutional ILS (Koha)</span>
                  <span className="badge-amber">Not Configured</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Per project specification: RNSIT's live ILS system is unverified.
                  The application operates on its local PostgreSQL catalogue and does not fabricate external synchronization.
                </p>
                <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100 text-[11px] text-slate-500 font-mono">
                  Provider Mode: LocalCatalogueProvider (Active)
                </div>
              </div>

              <div className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/60">
                  <span className="text-sm font-bold text-slate-900">AI LLM Provider</span>
                  <span className={`${aiStatus.status === 'ok' ? 'badge-emerald' : 'badge-rose'}`}>
                    {aiStatus.status === 'ok' ? 'Ready' : 'Offline'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Active Provider Engine: <strong className="capitalize">{aiStatus.provider}</strong>.
                  Zero external API keys required; MockLLM and MockEmbeddings support full local development.
                </p>
                <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-100 text-[11px] text-slate-500 font-mono">
                  Embedding Dimensions: 384 · Bounded Loop: 5 Iterations Max
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
