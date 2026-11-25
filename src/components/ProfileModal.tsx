import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Camera,
  Trash2,
  Sun,
  Moon,
  Check,
  Palette,
  User as UserIcon,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { UserProfile } from '@/types';
import {
  THEME_PALETTES,
  ThemeMode,
  ThemePalette,
  isSafeAvatarUrl,
  processAvatarFile,
} from '@/lib/themes';

interface ProfileModalProps {
  isOpen: boolean;
  user: UserProfile;
  themeMode: ThemeMode;
  themePalette: ThemePalette;
  onClose: () => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeThemePalette: (palette: ThemePalette) => void;
  onSaveProfile: (updates: {
    fullName: string;
    avatarBlob?: Blob | null;
    avatarDataUrl?: string | null;
    removeAvatar?: boolean;
    themeMode: ThemeMode;
    themePalette: ThemePalette;
  }) => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  user,
  themeMode,
  themePalette,
  onClose,
  onChangeThemeMode,
  onChangeThemePalette,
  onSaveProfile,
}) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl || null : null
  );
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingDataUrl, setPendingDataUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setFullName(user.fullName);
    setPreviewUrl(isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl || null : null);
    setPendingBlob(null);
    setPendingDataUrl(null);
    setRemoveAvatar(false);
    setError(null);
  }, [isOpen, user]);

  if (!isOpen) return null;

  const initials = (fullName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { blob, dataUrl } = await processAvatarFile(file);
      setPendingBlob(blob);
      setPendingDataUrl(dataUrl);
      setPreviewUrl(dataUrl);
      setRemoveAvatar(false);
    } catch (err: any) {
      setError(err?.message || 'Unable to process image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setPreviewUrl(null);
    setPendingBlob(null);
    setPendingDataUrl(null);
    setRemoveAvatar(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      setError('Display name must be between 2 and 80 characters.');
      return;
    }

    setIsSaving(true);
    try {
      await onSaveProfile({
        fullName: trimmed,
        avatarBlob: pendingBlob,
        avatarDataUrl: pendingDataUrl,
        removeAvatar,
        themeMode,
        themePalette,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Profile &amp; Appearance
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
          Customize your profile photo, display name, mode, and color theme
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Profile Photo Section */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
            <div className="relative shrink-0">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={fullName}
                  className="w-20 h-20 rounded-2xl object-cover ring-2 ring-accent/40 shadow-md bg-slate-200 dark:bg-slate-800"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-accent/15 text-accent font-extrabold text-2xl flex items-center justify-center ring-2 ring-accent/30">
                  {initials || <UserIcon className="w-8 h-8" />}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Change photo"
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg shadow-lg flex items-center justify-center transition cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {fullName || 'Your Name'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-accent transition cursor-pointer"
                >
                  {previewUrl ? 'Change Photo' : 'Upload Photo'}
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                JPG, PNG, or WebP up to 5 MB
              </p>
            </div>
          </div>

          {/* Display Name */}
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
          </div>

          {/* Appearance Mode: Light vs Dark */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Appearance
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onChangeThemeMode('light')}
                className={`p-3.5 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${
                  themeMode === 'light'
                    ? 'border-accent bg-accent/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-600">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Light</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Bright &amp; crisp
                    </div>
                  </div>
                </div>
                {themeMode === 'light' && <Check className="w-4 h-4 text-accent" />}
              </button>

              <button
                type="button"
                onClick={() => onChangeThemeMode('dark')}
                className={`p-3.5 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${
                  themeMode === 'dark'
                    ? 'border-accent bg-accent/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-slate-800 text-indigo-300">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Dark</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Easy on eyes
                    </div>
                  </div>
                </div>
                {themeMode === 'dark' && <Check className="w-4 h-4 text-accent" />}
              </button>
            </div>
          </div>

          {/* Color Themes */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              <Palette className="w-3.5 h-3.5 text-accent" />
              <span>Color Theme</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {THEME_PALETTES.map((p) => {
                const selected = themePalette === p.id;
                const dotColor = themeMode === 'dark' ? p.swatchDark : p.swatch;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeThemePalette(p.id)}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                      selected
                        ? 'border-accent bg-accent/10'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full shrink-0 ring-2 ring-black/10 dark:ring-white/20 flex items-center justify-center"
                      style={{ backgroundColor: dotColor }}
                    >
                      {selected && (
                        <Check
                          className={`w-3 h-3 ${
                            p.id === 'slate' && themeMode === 'dark'
                              ? 'text-slate-950'
                              : 'text-white'
                          }`}
                        />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {p.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg flex items-center justify-center gap-2 transition shadow-md cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Profile</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
