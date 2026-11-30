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
} from 'lucide-react';

interface UserData {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

interface AuditLog {
  id: string;
  action: string;
  actor_id: string | null;
  resource_type: string | null;
  resource_id: string | null;
  created_at: string;
}

interface SearchAnalytics {
  total_searches: number;
  zero_result_searches: number;
  top_successful_queries: Array<{ query: string; count: number; avg_results: number }>;
  top_zero_result_queries: Array<{ query: string; count: number; avg_results: number }>;
}

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'audit' | 'analytics'>('users');
  const [users, setUsers] = useState<UserData[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [analytics, setAnalytics] = useState<SearchAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users', { params: { page_size: 50 } });
      setUsers(res.data.users);
    } catch (err) {
      console.error('Failed to load users', err);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const res = await api.get('/audit/logs', { params: { page_size: 50 } });
      setAuditLogs(res.data.logs);
    } catch (err) {
      console.error('Failed to load audit logs', err);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await api.get('/search/analytics');
      setAnalytics(res.data);
    } catch (err) {
      console.error('Failed to load search analytics', err);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchUsers(), fetchAuditLogs(), fetchAnalytics()]).finally(() =>
      setLoading(false)
    );
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      await api.patch(`/users/${userId}/role`, { role: newRole });
      fetchUsers();
    } catch (err) {
      alert('Failed to update user role');
    }
  };

  const handleStatusToggle = async (userId: string, currentStatus: boolean) => {
    try {
      await api.patch(`/users/${userId}/status`, { is_active: !currentStatus });
      fetchUsers();
    } catch (err) {
      alert('Failed to update user status');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Admin Console & Governance</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage system users, inspect immutable security audit logs, and analyze catalogue discovery gaps.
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
          <span>User Management</span>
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
          <span>Audit Logs</span>
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center space-x-2 ${
            activeTab === 'analytics'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Search Discovery & Gaps</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400">Loading console data...</div>
      ) : (
        <>
          {/* Tab 1: Users */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-3.5">User</th>
                      <th className="px-6 py-3.5">Current Role</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Joined</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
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
                        <td className="px-6 py-4 text-xs text-slate-500">
                          {new Date(u.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleStatusToggle(u.id, u.is_active)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50 text-slate-700"
                          >
                            {u.is_active ? 'Disable' : 'Enable'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 2: Audit Logs */}
          {activeTab === 'audit' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-3.5">Action</th>
                      <th className="px-6 py-3.5">Actor ID</th>
                      <th className="px-6 py-3.5">Resource</th>
                      <th className="px-6 py-3.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-mono">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3 font-semibold text-brand-700 font-sans">{log.action}</td>
                        <td className="px-6 py-3 text-slate-500">{log.actor_id ? log.actor_id.slice(0, 8) : 'SYSTEM'}</td>
                        <td className="px-6 py-3 text-slate-600 font-sans">
                          {log.resource_type ? `${log.resource_type} (${log.resource_id?.slice(0, 8)})` : '-'}
                        </td>
                        <td className="px-6 py-3 text-slate-400 font-sans">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Search Analytics */}
          {activeTab === 'analytics' && analytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Total Discovery Queries Logged
                  </span>
                  <div className="text-3xl font-bold text-slate-900 mt-1">{analytics.total_searches}</div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <span className="text-xs font-semibold text-rose-500 uppercase tracking-wider">
                    Unsuccessful / Zero-Result Queries
                  </span>
                  <div className="text-3xl font-bold text-rose-600 mt-1">
                    {analytics.zero_result_searches}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center space-x-2">
                    <Search className="w-4 h-4 text-emerald-600" />
                    <span>Top Successful Search Terms</span>
                  </h3>
                  <div className="space-y-3">
                    {analytics.top_successful_queries.map((q, idx) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <span className="font-medium text-slate-800">{q.query}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                          {q.count} queries
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center space-x-2">
                    <FileText className="w-4 h-4 text-rose-600" />
                    <span>Collection Gaps (Zero Results)</span>
                  </h3>
                  <div className="space-y-3">
                    {analytics.top_zero_result_queries.map((q, idx) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <span className="font-medium text-slate-800">{q.query}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold">
                          {q.count} misses
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
