import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import {
  BarChart3,
  BookOpen,
  Library,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  TrendingUp,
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

  useEffect(() => {
    fetchAnalytics();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Library Analytics & Collection Intelligence</h1>
        <p className="text-sm text-slate-500 mt-1">
          Aggregated circulation statistics, subject borrowing volumes, and unfulfilled search gap recommendations.
        </p>
      </div>

      {loading ? (
        <div className="p-16 text-center text-slate-400">Aggregating library metrics...</div>
      ) : (
        <>
          {/* Top Counters */}
          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Catalogue Titles</span>
                  <div className="text-2xl font-bold text-slate-900">{stats.total_titles}</div>
                  <span className="text-[11px] text-slate-400">{stats.total_copies} total physical copies</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <Library className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Loans</span>
                  <div className="text-2xl font-bold text-slate-900">{stats.active_loans}</div>
                  <span className="text-[11px] text-emerald-600 font-semibold">{stats.available_copies} copies on shelves</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-rose-500 uppercase tracking-wider">Overdue Items</span>
                  <div className="text-2xl font-bold text-rose-600">{stats.overdue_loans}</div>
                  <span className="text-[11px] text-slate-400">Requiring reminder notices</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <RotateCcw className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Return Rate</span>
                  <div className="text-2xl font-bold text-emerald-600">{stats.return_rate_percentage}%</div>
                  <span className="text-[11px] text-slate-400">Historical compliance</span>
                </div>
              </div>
            </div>
          )}

          {/* Grid: Popular Subjects & AI Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Subject Distribution */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-brand-600" />
                <span>Top Borrowed Subjects</span>
              </h3>
              {subjects.length === 0 ? (
                <p className="text-xs text-slate-400">No borrowing records registered yet.</p>
              ) : (
                <div className="space-y-4">
                  {subjects.map((s, idx) => (
                    <div key={idx}>
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-700 mb-1">
                        <span>{s.subject}</span>
                        <span>{s.borrow_count} loans</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-brand-600 rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(15, s.borrow_count * 20))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI Collection Recommendations */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-brand-600" />
                <span>AI Collection Gap Recommendations</span>
              </h3>
              {recommendations.length === 0 ? (
                <p className="text-xs text-slate-400">No collection gaps detected from recent query logs.</p>
              ) : (
                <div className="space-y-3">
                  {recommendations.map((rec, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900 text-sm">{rec.topic_or_title}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                          {Math.round(rec.confidence_score * 100)}% Confidence
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{rec.recommended_action}</p>
                      <span className="text-[11px] text-slate-400 block italic">{rec.evidence}</span>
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
