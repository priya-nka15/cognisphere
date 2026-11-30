import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  BookOpen, Library, BookMarked, Users, LogOut,
  User as UserIcon, Sparkles, GraduationCap, Bot,
  BarChart3, Menu, X,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout, isLibrarian, isAdmin } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const isActive = (path: string) => location.pathname === path;

  const navLink = (to: string, label: string, icon: React.ReactNode) => (
    <Link
      to={to}
      onClick={() => setMobileOpen(false)}
      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
        isActive(to)
          ? 'bg-blue-500/10 text-blue-700 font-semibold shadow-sm'
          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
      }`}
    >
      <span className={isActive(to) ? 'text-blue-500' : 'text-slate-400'}>{icon}</span>
      <span>{label}</span>
    </Link>
  );

  const roleBadge = {
    admin: 'bg-purple-100 text-purple-700',
    librarian: 'bg-amber-100 text-amber-700',
    student: 'bg-emerald-100 text-emerald-700',
  }[user.role] ?? 'bg-slate-100 text-slate-700';

  return (
    <header className="sticky top-0 z-50 bg-white/70 backdrop-blur-xl border-b border-white/80 shadow-glass">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">

          {/* Logo */}
          <Link to="/catalogue" className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-500 to-cyan-400 flex items-center justify-center shadow-nova">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="font-black text-base text-slate-900 tracking-tight">Open Library Studio</span>
              <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest">RNSIT · Smart Library</span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {navLink('/catalogue', 'Catalogue', <BookOpen className="w-4 h-4" />)}
            {navLink('/smart-search', 'Smart Search', <Sparkles className="w-4 h-4" />)}
            {navLink('/assistant', 'Assistant', <Bot className="w-4 h-4" />)}
            {navLink('/studio', 'Learning Studio', <GraduationCap className="w-4 h-4" />)}
            {navLink('/my-loans', 'My Loans', <BookMarked className="w-4 h-4" />)}
            {isLibrarian && navLink('/circulation', 'Circulation', <Library className="w-4 h-4" />)}
            {isLibrarian && navLink('/analytics', 'Analytics', <BarChart3 className="w-4 h-4" />)}
            {isAdmin && navLink('/admin', 'Admin', <Users className="w-4 h-4" />)}
          </nav>

          {/* Right: User pill + logout */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-white/60 backdrop-blur-sm border border-white/70 rounded-full shadow-sm text-xs text-slate-700">
              <UserIcon className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-medium max-w-[120px] truncate">{user.full_name}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${roleBadge}`}>
                {user.role}
              </span>
            </div>

            <button
              onClick={() => logout()}
              title="Sign out"
              className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>

            {/* Mobile hamburger */}
            <button
              className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden pb-4 pt-2 border-t border-slate-100 flex flex-col gap-1 animate-fade-in">
            {navLink('/catalogue', 'Catalogue', <BookOpen className="w-4 h-4" />)}
            {navLink('/smart-search', 'Smart Search', <Sparkles className="w-4 h-4" />)}
            {navLink('/assistant', 'Assistant', <Bot className="w-4 h-4" />)}
            {navLink('/studio', 'Learning Studio', <GraduationCap className="w-4 h-4" />)}
            {navLink('/my-loans', 'My Loans', <BookMarked className="w-4 h-4" />)}
            {isLibrarian && navLink('/circulation', 'Circulation', <Library className="w-4 h-4" />)}
            {isLibrarian && navLink('/analytics', 'Analytics', <BarChart3 className="w-4 h-4" />)}
            {isAdmin && navLink('/admin', 'Admin', <Users className="w-4 h-4" />)}
          </div>
        )}
      </div>
    </header>
  );
};
