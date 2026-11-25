import React, { useState, useEffect } from 'react';
import { X, Send, Copy, Check, ExternalLink } from 'lucide-react';
import { UserProfile } from '@/types';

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
  const [chatIdInput, setChatIdInput] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setChatIdInput(user?.telegramChatId ? user.telegramChatId.toString() : '');
      setSavedSuccess(false);
    }
  }, [isOpen, user?.telegramChatId]);

  if (!isOpen) return null;

  const botUsername = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'YourExpenseBot').replace(
    /[^A-Za-z0-9_]/g,
    ''
  );
  const deepLink = `https://t.me/${botUsername}?start=${encodeURIComponent(user?.id || '')}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(deepLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveChatId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = chatIdInput.trim();
    if (!/^\d{5,15}$/.test(cleaned)) return;
    const id = Number(cleaned);
    if (Number.isSafeInteger(id) && id > 0) {
      onUpdateTelegramId(id);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-2">
          <div className="p-2.5 rounded-2xl bg-sky-100 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-500/20">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Telegram Sync
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Log expenses directly from Telegram messages
            </p>
          </div>
        </div>

        <div className="space-y-4 mt-5">
          {/* Option 1: Deep Link */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
              Quick Link
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open the bot in Telegram to pair your account automatically.
            </p>

            <div className="flex items-center gap-2 pt-1">
              <a
                href={deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <span>Open in Telegram</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Option 2: Manual Chat ID */}
          <form
            onSubmit={handleSaveChatId}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 space-y-3"
          >
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
              Manual Chat ID
            </span>

            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter your Telegram Chat ID"
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border border-transparent dark:border-white/10 transition cursor-pointer"
              >
                Save
              </button>
            </div>

            {savedSuccess && (
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Saved Telegram Chat ID.
              </div>
            )}
          </form>

          {/* Examples */}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Example messages:</span>
            <ul className="list-disc list-inside space-y-0.5 pl-1">
              <li>
                <code className="text-sky-600 dark:text-sky-300">Lunch 150 gcash</code>
              </li>
              <li>
                <code className="text-sky-600 dark:text-sky-300">Set maribank to 15000</code>
              </li>
              <li>
                <code className="text-sky-600 dark:text-sky-300">Salary 25000 landbank</code>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
