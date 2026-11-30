import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { BookOpen, KeyRound, Mail, AlertCircle, Zap } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e?: React.FormEvent, customEmail?: string, customPass?: string) => {
    if (e) e.preventDefault();
    setError(null);
    setSubmitting(true);
    const loginEmail = customEmail || email;
    const loginPassword = customPass || password;
    try {
      const res = await api.post('/auth/login', { email: loginEmail, password: loginPassword });
      const { access_token, user } = res.data;
      login(access_token, user);
      navigate('/catalogue');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    handleLogin(undefined, demoEmail, demoPass);
  };

  return (
    <div className="min-h-screen nova-hero-bg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative orbs */}
      <div className="orb w-96 h-96 bg-blue-400 top-[-100px] right-[-80px]" />
      <div className="orb w-72 h-72 bg-cyan-300 bottom-[-60px] left-[-60px]" />

      <div className="relative max-w-md w-full animate-slide-up">
        {/* Card */}
        <div className="glass-card overflow-hidden">
          {/* Header gradient */}
          <div className="bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-400 p-8 text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-white/5" />
            <div className="relative">
              <div className="w-14 h-14 bg-white/15 backdrop-blur-sm rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/30 shadow-glass">
                <BookOpen className="w-7 h-7 text-white" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">Open Library Studio</h1>
              <p className="text-blue-100 text-xs mt-1.5 font-semibold uppercase tracking-widest">
                RNS Institute of Technology · Smart Library
              </p>
            </div>
          </div>

          {/* Form */}
          <div className="p-8">
            {error && (
              <div className="mb-5 p-4 rounded-xl bg-rose-50/80 border border-rose-200 flex items-start gap-3 text-rose-700 text-sm backdrop-blur-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">
                  Institutional Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@rnsit.ac.in"
                    className="input-nova pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-2">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="input-nova pl-10"
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-nova w-full text-center">
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Authenticating…
                  </span>
                ) : (
                  'Sign In to Studio'
                )}
              </button>
            </form>

            {/* Quick Demo */}
            <div className="mt-8 pt-6 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
                <Zap className="w-3.5 h-3.5 text-blue-400" />
                <span>Quick Demo Sign-in</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Student', email: 'student1@rnsit.ac.in', pass: 'StudentPassword@123', cls: 'hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700' },
                  { label: 'Librarian', email: 'librarian@rnsit.ac.in', pass: 'LibrarianPassword@123', cls: 'hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700' },
                  { label: 'Admin', email: 'admin@rnsit.ac.in', pass: 'AdminPassword@123', cls: 'hover:bg-purple-50 hover:border-purple-200 hover:text-purple-700' },
                ].map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => fillDemo(d.email, d.pass)}
                    className={`py-2 px-2.5 rounded-lg border border-slate-200 bg-white/60 text-xs font-semibold text-slate-700 transition-colors ${d.cls}`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-slate-500">
              Need an account?{' '}
              <Link to="/register" className="text-blue-600 hover:text-blue-700 font-semibold">
                Register here
              </Link>
            </p>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 mt-5 font-medium">
          Powered by Open Library Studio · RNSIT © 2026
        </p>
      </div>
    </div>
  );
};
