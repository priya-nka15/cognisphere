import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  BookOpen, Library, AlertTriangle, RotateCcw,
  Sparkles, TrendingUp, RefreshCw,
} from 'lucide-react';

interface DashboardStats {
  total_titles: number;
  total_copies: number;
  available_copies: number;
  active_loans: number;
  overdue_loans: number;
  return_rate_percentage: number;
}

interface SubjectCount {
  subject: string;
  borrow_count: number;
}

interface Recommendation {
  topic_or_title: string;
  category: string;
  evidence: string;
  recommended_action: string;
  confidence_score: number;
}

export const AnalyticsPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [subjects, setSubjects] = useState<SubjectCount[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const [statsRes, subjRes, intelRes] = await Promise.all([
        api.get('/analytics/dashboard'),
        api.get('/analytics/subjects'),
        api.get('/agents/collection-intelligence').catch(() => ({ data: { recommendations: [] } })),
      ]);
      setStats(statsRes.data);
      setSubjects(subjRes.data);
      setRecommendations(intelRes.data?.recommendations || []);
    } catch (err) {
      console.error('Failed to load analytics', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAnalytics(); }, []);

  const statCards = stats ? [
    { label: 'Catalogue Titles', value: stats.total_titles, sub: `${stats.total_copies} total copies`, icon: <BookOpen className="w-6 h-6" />, color: 'text-blue-500', bg: 'bg-blue-50' },
    { label: 'Active Loans', value: stats.active_loans, sub: `${stats.available_copies} on shelves`, icon: <Library className="w-6 h-6" />, color: 'text-amber-500', bg: 'bg-amber-50' },
    { label: 'Overdue Items', value: stats.overdue_loans, sub: 'Requiring reminders', icon: <AlertTriangle className="w-6 h-6" />, color: 'text-rose-500', bg: 'bg-rose-50', valColor: 'text-rose-600' },
    { label: 'Return Rate', value: `${stats.return_rate_percentage}%`, sub: 'Historical compliance', icon: <RotateCcw className="w-6 h-6" />, color: 'text-emerald-500', bg: 'bg-emerald-50', valColor: 'text-emerald-600' },
  ] : [];

  const maxBorrow = Math.max(...subjects.map((s) => s.borrow_count), 1);

  return (
    <div className="page-wrapper">
      <div className="mb-7 flex items-start justify-between gap-4">
        <div>
          <h1 className="section-title">Library Analytics &amp; Collection Intelligence</h1>
          <p className="section-sub">Aggregated circulation statistics, subject volumes, and AI gap recommendations.</p>
        </div>
        <button onClick={fetchAnalytics} className="btn-ghost flex items-center gap-2 text-xs shrink-0">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="glass-card p-16 text-center">
          <div className="flex justify-center gap-2 mb-4">
            {[0, 150, 300].map((d) => (
              <span key={d} className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
            ))}
          </div>
          <p className="text-sm text-slate-500">Aggregating library metrics…</p>
        </div>
      ) : (
        <>
          {/* Stats */}
          {stats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              {statCards.map((c) => (
                <div key={c.label} className="glass-card p-5 flex items-center gap-4 hover:shadow-nova transition-shadow duration-200">
                  <div className={`w-12 h-12 rounded-xl ${c.bg} flex items-center justify-center ${c.color} shrink-0`}>
                    {c.icon}
                  </div>
                  <div>
                    <span className="stat-label">{c.label}</span>
                    <div className={`stat-number text-2xl ${c.valColor ?? 'text-slate-900'}`}>{c.value}</div>
                    <span className="text-[11px] text-slate-400">{c.sub}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Subject Distribution */}
            <div className="glass-card p-6">
              <h3 className="text-base font-black text-slate-900 mb-5 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-500" />
                Top Borrowed Subjects
              </h3>
              {subjects.length === 0 ? (
                <p className="text-xs text-slate-400">No borrowing records registered yet.</p>
              ) : (
                <div className="space-y-4">
                  {subjects.map((s, idx) => (
                    <div key={idx}>
                      <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                        <span>{s.subject}</span>
                        <span className="badge-blue">{s.borrow_count} loans</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100/80 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-700"
                          style={{ width: `${Math.min(100, Math.max(10, (s.borrow_count / maxBorrow) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI Recommendations */}
            <div className="glass-card p-6">
              <h3 className="text-base font-black text-slate-900 mb-5 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-500" />
                AI Collection Gap Recommendations
              </h3>
              {recommendations.length === 0 ? (
                <p className="text-xs text-slate-400">No collection gaps detected from recent query logs.</p>
              ) : (
                <div className="space-y-3">
                  {recommendations.map((rec, idx) => (
                    <div key={idx} className="p-4 rounded-xl bg-blue-50/60 border border-blue-100/60 space-y-1.5">
                      <div className="flex justify-between items-start gap-2">
                        <span className="font-bold text-slate-900 text-sm leading-snug">{rec.topic_or_title}</span>
                        <span className="badge-amber shrink-0">{Math.round(rec.confidence_score * 100)}% Conf.</span>
                      </div>
                      <p className="text-xs text-slate-600">{rec.recommended_action}</p>
                      <span className="text-[11px] text-slate-400 italic block">{rec.evidence}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
