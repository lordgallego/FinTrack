import React, { useState } from 'react';
import { X, Send, Copy, Check, ExternalLink, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { UserProfile } from '../types';

interface TelegramConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onUpdateTelegramId: (chatId: number) => void;
}

export const TelegramConnectModal: React.FC<TelegramConnectModalProps> = ({
  isOpen,
  onClose,
  user,
  onUpdateTelegramId,
}) => {
  const [chatIdInput, setChatIdInput] = useState<string>(
    user?.telegramChatId ? user.telegramChatId.toString() : '1321635071'
  );
  const [copied, setCopied] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const botUsername = import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'YourExpenseBot';
  const deepLink = `https://t.me/${botUsername}?start=${user?.id || 'demo-user-id'}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(deepLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveChatId = (e: React.FormEvent) => {
    e.preventDefault();
    const id = parseInt(chatIdInput, 10);
    if (!isNaN(id)) {
      onUpdateTelegramId(id);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-900 p-6 sm:p-7 shadow-2xl glass-panel relative">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2.5 rounded-2xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Telegram Bot Integration
            </h2>
            <p className="text-xs text-slate-400">
              Log expenses directly from your Telegram chats
            </p>
          </div>
        </div>

        <div className="space-y-5 mt-5">
          {/* Status Banner */}
          <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-semibold text-sky-200">
                Activepieces Webhook Ready
              </span>
              <p className="text-slate-300 mt-0.5">
                Incoming Telegram updates match your accounts (Landbank, Maribank, GoTyme, Cash) and are securely routed to Supabase.
              </p>
            </div>
          </div>

          {/* Quick Connect Method 1: Deep Link */}
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Option 1: One-Click Telegram Link
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Open your bot on Telegram. It automatically sends your user ID to pair with this web dashboard.
            </p>

            <div className="flex items-center gap-2 pt-1">
              <a
                href={deepLink}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <span>Open in Telegram</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Option 2: Manual Chat ID Link */}
          <form onSubmit={handleSaveChatId} className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider block">
              Option 2: Telegram Chat ID
            </span>
            <p className="text-xs text-slate-400">
              Your Telegram Chat ID from your webhook payload:
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value)}
                placeholder="e.g. 1321635071"
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-800 border border-white/10 text-white font-mono focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition"
              >
                Save ID
              </button>
            </div>

            {savedSuccess && (
              <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Linked Telegram Chat ID {chatIdInput} successfully!
              </div>
            )}
          </form>

          {/* Examples */}
          <div className="text-[11px] text-slate-400 space-y-1">
            <span className="font-semibold text-slate-300">Supported messages you can send:</span>
            <ul className="list-disc list-inside space-y-0.5 text-slate-400 pl-1">
              <li><code className="text-sky-300">Lunch 150 gotyme</code> (logs ₱150 expense)</li>
              <li><code className="text-sky-300">Set maribank to 15000</code> (updates balance)</li>
              <li><code className="text-sky-300">Salary 25000 landbank</code> (records income)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

