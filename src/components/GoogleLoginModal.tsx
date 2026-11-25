import React from 'react';
import { X, ShieldCheck, Sparkles } from 'lucide-react';
import { signInWithGoogle, isSupabaseConfigured } from '../lib/supabase';

interface GoogleLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUseDemoAccount: () => void;
}

export const GoogleLoginModal: React.FC<GoogleLoginModalProps> = ({
  isOpen,
  onClose,
  onUseDemoAccount,
}) => {
  if (!isOpen) return null;

  const handleGoogleClick = async () => {
    if (isSupabaseConfigured) {
      await signInWithGoogle();
    } else {
      // In demo mode, activate demo profile
      onUseDemoAccount();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-slate-900 p-6 sm:p-7 shadow-2xl glass-panel relative text-center">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Logo Icon */}
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xl ring-2 ring-white/10 bg-slate-950 p-2">
          <img
            src="/logo.png"
            alt="FinTrack Logo"
            className="w-full h-full object-contain rounded-xl"
          />
        </div>

        <h2 className="text-xl font-extrabold text-white tracking-tight">
          Welcome to FinTrack
        </h2>
        <p className="text-xs text-slate-400 mt-1 mb-6">
          Sign in exclusively with your Google account to access your Philippine accounts and Telegram sync.
        </p>

        {/* Google OAuth Button */}
        <button
          onClick={handleGoogleClick}
          className="w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm bg-white hover:bg-slate-100 text-slate-900 flex items-center justify-center gap-3 transition shadow-lg active:scale-98"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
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

        {!isSupabaseConfigured && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-left">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              Demo Mode Active
            </div>
            <p className="text-[10px] text-slate-300 mt-1">
              Clicking "Continue with Google" will load your interactive demo profile until you add your Supabase project keys in <code className="text-amber-200">.env</code>.
            </p>
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Protected with Supabase Row Level Security</span>
        </div>
      </div>
    </div>
  );
};

