import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeftRight, Bell, Camera, Check, RefreshCw, Smartphone } from 'lucide-react';
import { UserProfile } from '@/types';
import {
  THEME_PALETTES,
  ThemeMode,
  ThemePalette,
  isSafeAvatarUrl,
  processAvatarFile,
} from '@/lib/themes';
import { OtaUpdatePreference } from '@/lib/otaUpdater';
import { ActionButton } from '@/components/ui/ActionButton';

interface ProfilePanelProps {
  user: UserProfile;
  themeMode: ThemeMode;
  themePalette: ThemePalette;
  hasJointAccount?: boolean;
  isViewingJoint?: boolean;
  onSwapAccount?: () => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeThemePalette: (palette: ThemePalette) => void;
  onOpenTelegramModal: () => void;
  onSignOut: () => void;
  isNativeAndroid?: boolean;
  appBundleVersion?: string;
  otaPreference?: OtaUpdatePreference;
  isCheckingUpdate?: boolean;
  onChangeOtaPreference?: (pref: OtaUpdatePreference) => void;
  onCheckForUpdates?: () => void;
  mobileNotificationsEnabled?: boolean;
  onToggleMobileNotifications?: (enabled: boolean) => void;
  onSendTestNotification?: () => void;
  onSaveProfile: (updates: {
    fullName: string;
    avatarBlob?: Blob | null;
    avatarDataUrl?: string | null;
    removeAvatar?: boolean;
    themeMode: ThemeMode;
    themePalette: ThemePalette;
  }) => Promise<void>;
}

export const ProfilePanel: React.FC<ProfilePanelProps> = ({
  user,
  themeMode,
  themePalette,
  hasJointAccount = false,
  isViewingJoint = false,
  onSwapAccount,
  onChangeThemeMode,
  onChangeThemePalette,
  onOpenTelegramModal,
  onSignOut,
  isNativeAndroid = false,
  appBundleVersion = '1.0.0',
  otaPreference = 'ask',
  isCheckingUpdate = false,
  onChangeOtaPreference,
  onCheckForUpdates,
  mobileNotificationsEnabled = true,
  onToggleMobileNotifications,
  onSendTestNotification,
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
  const lastUserIdRef = useRef<string>(user.id);

  useEffect(() => {
    if (lastUserIdRef.current !== user.id) {
      lastUserIdRef.current = user.id;
      setFullName(user.fullName);
      setPreviewUrl(isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl || null : null);
      setPendingBlob(null);
      setPendingDataUrl(null);
      setRemoveAvatar(false);
    }
  }, [user]);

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
      setPendingBlob(null);
      setPendingDataUrl(null);
      setRemoveAvatar(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-2xl space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Profile &amp; Preferences
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your photo, display name, theme, and connected integrations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasJointAccount && onSwapAccount && (
            <button
              type="button"
              onClick={onSwapAccount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isViewingJoint ? 'Swap to Personal' : 'Swap Account'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTelegramModal}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition cursor-pointer"
          >
            {user.telegramChatId ? 'Telegram Linked' : 'Connect Telegram'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 transition cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Avatar & Identity */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
            <div className="relative shrink-0">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={fullName}
                  className="w-20 h-20 rounded-2xl object-cover ring-2 ring-accent/35 shadow-sm bg-slate-200 dark:bg-slate-800"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-accent/15 text-accent font-extrabold text-2xl flex items-center justify-center ring-2 ring-accent/25">
                  {initials}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Change photo"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-md flex items-center justify-center transition hover:scale-105 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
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
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="inline-profile-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Display Name
            </label>
            <input
              id="inline-profile-name"
              type="text"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
          </div>
        </div>

        {/* Right: Appearance & Themes */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Appearance Mode */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Appearance
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {(['light', 'dark'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeThemeMode(mode)}
                    className={`px-4 py-3 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${themeMode === mode
                      ? 'border-accent bg-accent/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                  >
                    <div>
                      <div className="text-xs font-bold capitalize">{mode} Mode</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {mode === 'light' ? 'Clean daylight surface' : 'Low-glare dark canvas'}
                      </div>
                    </div>
                    {themeMode === mode && <Check className="w-4 h-4 text-accent" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Theme */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Accent Theme
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {THEME_PALETTES.map((p) => {
                  const selected = themePalette === p.id;
                  const dotColor = themeMode === 'dark' ? p.swatchDark : p.swatch;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeThemePalette(p.id)}
                      className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${selected
                        ? 'border-accent bg-accent/10'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/20 flex items-center justify-center"
                        style={{ backgroundColor: dotColor }}
                      >
                        {selected && (
                          <Check
                            className={`w-2.5 h-2.5 ${p.id === 'slate' && themeMode === 'dark'
                              ? 'text-slate-950'
                              : 'text-white'
                              }`}
                          />
                        )}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <ActionButton
              type="submit"
              disabled={isSaving}
              icon="save"
              label={isSaving ? 'Saving...' : 'Save Changes'}
              mobileLabel={isSaving ? 'Saving...' : 'Save'}
              size="sm"
              className="w-full sm:w-auto"
            />
          </div>
        </div>
      </form>

      {/* Native Android App Updates Preferences (hidden on Web so Vercel site stays uncluttered) */}
      {isNativeAndroid && (
        <div className="pt-5 border-t border-slate-200/80 dark:border-white/10 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  App Updates (In-App OTA)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  Current bundle: v{appBundleVersion}
                </div>
              </div>
            </div>

            {onCheckForUpdates && (
              <button
                type="button"
                disabled={isCheckingUpdate}
                onClick={onCheckForUpdates}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/10 transition disabled:opacity-50 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdate ? 'Checking...' : 'Check for Updates'}</span>
              </button>
            )}
          </div>

          {onChangeOtaPreference && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'ask',
                    title: 'Ask me',
                    desc: 'Prompt Install Now or Later',
                  },
                  {
                    id: 'auto',
                    title: 'Auto-install',
                    desc: 'Download silently when online',
                  },
                  {
                    id: 'manual',
                    title: 'Manual only',
                    desc: 'Never prompt on login',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeOtaPreference(opt.id)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    otaPreference === opt.id
                      ? 'border-accent bg-accent/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{opt.title}</span>
                    {otaPreference === opt.id && <Check className="w-3.5 h-3.5 text-accent" />}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Native Android Notifications Controls */}
          {onToggleMobileNotifications && (
            <div className="pt-4 mt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Mobile Alerts &amp; Reminders
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Budget Alerts (9:00 AM &amp; 3:00 PM) · Daily Reminder (8:00 PM)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onSendTestNotification && mobileNotificationsEnabled && (
                  <button
                    type="button"
                    onClick={onSendTestNotification}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition cursor-pointer"
                  >
                    Send Test
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={mobileNotificationsEnabled}
                  onClick={() => onToggleMobileNotifications(!mobileNotificationsEnabled)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    mobileNotificationsEnabled
                      ? 'bg-accent text-accent-fg border-accent shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                >
                  {mobileNotificationsEnabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
