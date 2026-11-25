import React from 'react';
import { ShieldCheck, Send, Lock, Sparkles, Building2, Smartphone, Landmark, Wallet } from 'lucide-react';
import { signInWithGoogle } from '../lib/supabase';

interface LoginPageProps {
  onLogin?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const handleGoogleSignIn = async () => {
    if (onLogin) {
      onLogin();
    } else {
      await signInWithGoogle();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-emerald-500 selection:text-slate-950 relative overflow-hidden">
      {/* Background ambient gradient glow */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Top minimal header */}
      <header className="max-w-7xl w-full mx-auto px-6 py-6 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="FinTrack Logo"
            className="w-10 h-10 rounded-xl object-contain shadow-lg ring-1 ring-white/10 bg-slate-900"
          />
          <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
            FinTrack
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 bg-white/[0.03] border border-white/10 px-3 py-1.5 rounded-full">
          <Lock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Private & Encrypted</span>
        </div>
      </header>

      {/* Main Hero & Login Box */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 flex flex-col items-center justify-center relative z-10">
        <div className="w-full max-w-md p-8 sm:p-10 rounded-3xl border border-white/10 bg-slate-900/80 glass-panel shadow-2xl relative text-center">
          
          {/* Logo badge */}
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-2xl ring-2 ring-white/10 bg-slate-950 p-3">
            <img
              src="/logo.png"
              alt="FinTrack Logo"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Personal Finance Hub
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-2 mb-8 leading-relaxed">
            Track expenses across your Philippine accounts and Telegram bot with real-time AI parsing.
          </p>

          {/* Exclusive Google Sign-In Button */}
          <button
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-5 rounded-2xl font-bold text-sm bg-white hover:bg-slate-100 text-slate-900 flex items-center justify-center gap-3 transition-all duration-200 shadow-xl shadow-white/5 active:scale-98 group cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          {/* Security guarantee */}
          <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Strict Row-Level Security • Private Account Isolation</span>
          </div>

          {/* Supported Accounts Pills */}
          <div className="mt-8 pt-6 border-t border-white/5">
            <div className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-3">
              Supported Accounts
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300">
                <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold text-xs">Landbank</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300">
                <Landmark className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span className="font-semibold text-xs">MariBank</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300">
                <Smartphone className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span className="font-semibold text-xs">GoTyme</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300">
                <Wallet className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="font-semibold text-xs">Cash</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl w-full mx-auto px-6 py-6 text-center text-xs text-slate-400 relative z-10">
        FinTrack Philippines • Google Authentication & Activepieces Enabled
      </footer>
    </div>
  );
};

