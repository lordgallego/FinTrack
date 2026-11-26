import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'default';
  confirmTextRequired?: string;
  confirmCheckboxLabel?: string;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  isProcessing?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  dialog,
  isProcessing = false,
  onClose,
  onConfirm,
}) => {
  const [typedText, setTypedText] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    setTypedText('');
    setIsChecked(false);
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [dialog, isProcessing, onClose]);

  if (!dialog) return null;

  const variant = dialog.variant || 'danger';
  const textMatches =
    !dialog.confirmTextRequired ||
    typedText.trim().toUpperCase() === dialog.confirmTextRequired.trim().toUpperCase();
  const checkboxSatisfied = !dialog.confirmCheckboxLabel || isChecked;
  const canConfirm = !isProcessing && textMatches && checkboxSatisfied;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => {
        if (!isProcessing) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative animate-in zoom-in-95 duration-150"
      >
        <button
          type="button"
          disabled={isProcessing}
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              variant === 'danger'
                ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : variant === 'warning'
                ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-accent/15 text-accent'
            }`}
          >
            {variant === 'danger' ? (
              <Trash2 className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0 pr-4">
            <h3
              id="confirm-dialog-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {dialog.title}
            </h3>
            <p
              id="confirm-dialog-desc"
              className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed"
            >
              {dialog.message}
            </p>
          </div>
        </div>

        {dialog.confirmCheckboxLabel && (
          <label className="mt-4 flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(e) => setIsChecked(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-accent"
            />
            <span className="leading-relaxed">{dialog.confirmCheckboxLabel}</span>
          </label>
        )}

        {dialog.confirmTextRequired && (
          <div className="mt-4 space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Type{' '}
              <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">
                {dialog.confirmTextRequired}
              </span>{' '}
              to confirm
            </label>
            <input
              type="text"
              autoFocus
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={dialog.confirmTextRequired}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm font-mono font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500"
            />
          </div>
        )}

        <div className="flex gap-2.5 mt-6">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer disabled:opacity-50"
          >
            {dialog.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              variant === 'danger'
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : variant === 'warning'
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-accent hover:bg-accent-hover text-accent-fg'
            }`}
          >
            {isProcessing ? 'Working...' : dialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
