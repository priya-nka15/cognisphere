import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  Users,
  ShieldAlert,
  BarChart3,
  Search,
  CheckCircle,
  XCircle,
  FileText,
  Cpu,
  Clock,
  RotateCw,
  AlertTriangle,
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

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'audit' | 'jobs' | 'integrations'>('users');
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

  useEffect(() => {
    fetchData();
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      await api.patch(`/users/${userId}/role`, { role: newRole });
      fetchData();
    } catch {
      alert('Failed to update role');
    }
  };

  const handleStatusToggle = async (userId: string, currentStatus: boolean) => {
    try {
      await api.patch(`/users/${userId}/status`, { is_active: !currentStatus });
      fetchData();
    } catch {
      alert('Failed to toggle status');
    }
  };

  const handleRetryJob = async (jobId: string) => {
    try {
      await api.post(`/jobs/${jobId}/retry`);
      fetchData();
    } catch {
      alert('Failed to retry job');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Admin Governance & Integration Console</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage user permissions, inspect audit logs, monitor background execution locks, and verify ILS/AI provider integration status.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-slate-200 mb-6">
        <button
          onClick={() => setActiveTab('users')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'users'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>User Accounts</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'audit'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Audit Log</span>
        </button>

        <button
          onClick={() => setActiveTab('jobs')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'jobs'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Background Jobs</span>
        </button>

        <button
          onClick={() => setActiveTab('integrations')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'integrations'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Integrations & ILS Status</span>
        </button>
      </div>

      {loading ? (
        <div className="p-16 text-center text-slate-400">Loading admin console...</div>
      ) : (
        <>
          {/* Tab 1: Users */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3.5">User</th>
                    <th className="px-6 py-3.5">Assigned Role</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <span className="font-semibold text-slate-900 block">{u.full_name}</span>
                        <span className="text-xs text-slate-400">{u.email}</span>
                      </td>
                      <td className="px-6 py-4">
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="student">Student</option>
                          <option value="librarian">Librarian</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.is_active ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          <span>{u.is_active ? 'Active' : 'Disabled'}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => handleStatusToggle(u.id, u.is_active)}
                          className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-100"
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

          {/* Tab 2: Audit Logs */}
          {activeTab === 'audit' && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3.5">Action</th>
                    <th className="px-6 py-3.5">Actor</th>
                    <th className="px-6 py-3.5">Resource</th>
                    <th className="px-6 py-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-semibold text-brand-700">{log.action}</td>
                      <td className="px-6 py-3.5 font-mono text-slate-500">{log.actor_id ? log.actor_id.slice(0, 8) : 'SYSTEM'}</td>
                      <td className="px-6 py-3.5 text-slate-600">{log.resource_type || '-'}</td>
                      <td className="px-6 py-3.5 text-slate-400">{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Tab 3: Background Jobs */}
          {activeTab === 'jobs' && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              {jobs.length === 0 ? (
                <div className="p-12 text-center text-slate-400">No background jobs registered in queue.</div>
              ) : (
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-3.5">Job Type</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Attempts</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {jobs.map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-semibold text-slate-800">{j.job_type}</td>
                        <td className="px-6 py-3.5">
                          <span className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                            j.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700'
                              : j.status === 'failed'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}>
                            {j.status}
                          </span>
                        </td>
                        <td className="px-6 py-3.5">{j.attempts} attempts</td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            onClick={() => handleRetryJob(j.id)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                            title="Retry Job"
                          >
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

          {/* Tab 4: Integrations */}
          {activeTab === 'integrations' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Koha ILS Status */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <span className="text-sm font-bold text-slate-900">Institutional ILS (Koha)</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    Not Configured
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Per project specification: RNSIT's live ILS system is unverified.
                  The application operates safely on its local PostgreSQL/SQLite catalogue and does not fabricate active external synchronization.
                </p>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-[11px] text-slate-500 font-mono">
                  Provider Mode: LocalCatalogueProvider (Active)
                </div>
              </div>

              {/* AI Provider Status */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <span className="text-sm font-bold text-slate-900">AI LLM Provider</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {aiStatus.status === 'ok' ? 'Ready' : 'Offline'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Active Provider Engine: <strong className="capitalize">{aiStatus.provider}</strong>.
                  Zero external API keys are required for startup; the MockLLM and MockEmbeddings drivers support full local development.
                </p>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-[11px] text-slate-500 font-mono">
                  Embedding Dimensions: 384 • Bounded Loop: 5 Iterations Max
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
