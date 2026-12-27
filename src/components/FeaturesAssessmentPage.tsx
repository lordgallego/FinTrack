import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  Globe,
  KeyRound,
  Layers,
  Lock,
  ScanText,
  ServerOff,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Moon,
  Users,
  Wallet,
} from 'lucide-react';
import { ThemeMode } from '@/lib/themes';

interface FeaturesAssessmentPageProps {
  themeMode: ThemeMode;
  onToggleThemeMode: () => void;
  onExitToApp: () => void;
}

interface FeatureItem {
  title: string;
  badge: string;
  icon: React.ReactNode;
  summary: string;
  specs: string[];
}

interface SecurityControl {
  title: string;
  status: 'Enforced' | 'Verified' | 'Strong';
  scope: string;
  icon: React.ReactNode;
  details: string[];
}

interface HardeningNote {
  area: string;
  priority: 'Low' | 'Informational' | 'Recommended';
  currentState: string;
  recommendation: string;
}

const APP_FEATURES: FeatureItem[] = [
  {
    title: 'Client-Side OCR Receipt Scanner',
    badge: 'WASM · Zero API Keys',
    icon: <ScanText className="w-5 h-5" />,
    summary:
      '100% browser-local receipt and e-wallet screenshot scanner powered by lazy-loaded tesseract.js v7 (WebAssembly + Web Worker) with zero backend calls and zero third-party AI API keys.',
    specs: [
      '4-Stage Resilient Image Decoder: Detaches mobile files via ArrayBuffer + magic-byte MIME sniffing (JPEG, PNG, WebP, GIF, BMP, HEIC), then cascades through createImageBitmap (with auto-resize retry), Object URL, FileReader Data URL, and direct raw-Blob Leptonica WASM fallback.',
      'HTML5 Canvas Preprocessing: Clamps dimensions to mobile-safe RAM caps (≤ 1600×2400, ≤ 3.84 MP), gently upscales small screenshot crops (< 900px), adds 16px white border padding, detects dark-mode screenshots (average luminance < 128) for automatic RGB inversion, converts to grayscale, and applies a 1.35× contrast boost.',
      'Philippine Digital Receipt & E-Wallet Parser: Tuned for GCash, Maya, Grab/GrabFood, Foodpanda, Shopee, Lazada, GoTyme, MariBank, Landbank, BDO, BPI, and BIR thermal receipts. Normalizes OCR glitches (spaced decimals/commas, misread ₱ glyphs, O→0 decimals, VAT-inclusive totals), maps merchants to 11 expense categories, matches payment accounts, and displays Auto-filled verification badges with a raw OCR text viewer.',
    ],
  },
  {
    title: 'Joint Accounts & Partner Pairing',
    badge: 'Realtime · Multi-Workspace',
    icon: <Users className="w-5 h-5" />,
    summary:
      'Flexible shared finance workspaces allowing two users (e.g., spouses or partners) to pair by email and co-manage cards, bills, salaries, and expenses with equal permissions.',
    specs: [
      'Email Invitation Lifecycle: Send, accept, decline, or cancel pairing requests via atomic PostgreSQL RPCs with live invite badges in the Navbar and Profile.',
      'Supabase Realtime Partner Sync: Active joint workspaces subscribe to postgres_changes on accounts, transactions, recurring schedules, and membership changes.',
      'One-Tap Swap Account Switcher: Seamlessly toggle between Personal and Joint workspaces in both the Navbar and Profile with visual joint-context banners.',
      'Flexible Opt-Out & Safeguarded Delete: Either partner can opt out while the other retains full solo access (orphaned workspaces auto-delete when 0 members remain), or permanently delete the joint account behind typed DELETE confirmation.',
      'Personal ↔ Joint Cross-Workspace Transfers: Move funds directly between personal and shared accounts without exposing private personal account lists to partners.',
    ],
  },
  {
    title: 'Interchangeable Hero & Account Card Hub',
    badge: '20+ PH Banks & Wallets',
    icon: <Layers className="w-5 h-5" />,
    summary:
      'Customizable wallet overview placing Cash in the primary Hero slot by default while allowing Total Balance, Cash, and every bank/e-wallet card to swap positions freely.',
    specs: [
      '20+ Built-in Philippine Institutions: Cash, Landbank, GCash, Maya, MariBank, GoTyme, BDO, BPI, Metrobank, UnionBank, RCBC, Security Bank, Chinabank, PNB, EastWest, CIMB, Tonik, OwnBank, Coins.ph, plus Custom cards with local bundled logos.',
      'Three Interchange Modes: Inline Hero Swap Picker, two-tap Swap Mode, and HTML5 Drag-and-Drop across Hero and grid cards, persisted per workspace.',
      'Mobile Swipe Carousel & Overflow Tray: Snap-scrolling card deck on mobile, responsive 2/4-column grid on desktop, and a quick-access overflow dropdown for 5+ accounts.',
    ],
  },
  {
    title: 'Built-In Safe Expression Calculator',
    badge: 'Recursive-Descent Parser',
    icon: <Calculator className="w-5 h-5" />,
    summary:
      'Inline arithmetic calculator embedded directly into Add Entry, Log Salary, Account Transfer, and Edit Balance inputs for quick receipt item summation.',
    specs: [
      'Zero-eval() Recursive-Descent Evaluator: Custom tokenizer and parser supporting +, -, ×, ÷, parentheses, decimals, commas, and unary signs with live subtotal preview while typing.',
      'Touch-Friendly Collapsible Keypad: Large 44px+ buttons optimized for one-handed mobile expense entry.',
    ],
  },
  {
    title: 'Account-to-Account Transfers & Fee Presets',
    badge: 'Analytics-Clean',
    icon: <ArrowLeftRight className="w-5 h-5" />,
    summary:
      'Dedicated transfer flow for moving money between accounts within a workspace or across Personal and Joint workspaces without distorting income or spending charts.',
    specs: [
      'PH Transfer Fee Presets: Quick chips for Free, ₱10, ₱15 (InstaPay), ₱25, or custom fees, logged transparently as a separate fee expense when applicable.',
      'Full Balance-Reversing Delete: Deleting an internal transfer cleanly restores both source and destination balances with a confirmation preview.',
    ],
  },
  {
    title: 'Philippine Payroll & Deduction Calculator',
    badge: 'COS/JO · BIR TRAIN · SSS/GSIS',
    icon: <Wallet className="w-5 h-5" />,
    summary:
      'Tailored Philippine take-home pay calculator supporting government COS/JO, regular government, and private-sector payroll formulas.',
    specs: [
      'Statutory & Tax Rules: COS/JO withholding/percentage tax presets (0%, 5%, 8%, 13%, custom), Private SSS (5%), Regular Gov GSIS (9%), PhilHealth (2.5%), Pag-IBIG, and BIR TRAIN brackets.',
      'Flexible Schedules & Attendance Deductions: Supports standard 5×8 and compressed 4-day × 10-hour workweeks, custom monthly divisors, and per-minute late / full-day absence deductions.',
      '1-Click Payday Scheduling: Credits take-home salary directly or schedules future semi-monthly/monthly paydays into the Due Confirmation queue.',
    ],
  },
  {
    title: 'Recurring Bills & Due-Date Engine',
    badge: 'Automated Queue',
    icon: <CalendarClock className="w-5 h-5" />,
    summary:
      'Cycle-aware recurring bill and income scheduler that prompts confirmation on due dates before mutating any account balance.',
    specs: [
      'Flexible Cadence & Duration: Monthly, semi-monthly, weekly, quarterly, yearly, and one-time schedules with ongoing, fixed-installment count, or end-date limits plus variable min–max amount estimates.',
      'Due Confirmation Popup: Automatic queue supporting Confirm (with editable actual amount), Skip Cycle, Remind Later (snooze), and Undo Paid Cycle.',
      'Zero-Scroll Mobile Bill Cards: Full desktop table view on larger screens, automatically switching to structured mobile cards on narrow viewports.',
    ],
  },
  {
    title: 'Analytics, Telegram Bot & Installable PWA',
    badge: 'Offline-Ready Shell',
    icon: <BarChart3 className="w-5 h-5" />,
    summary:
      'Swipeable Hero Cash Flow Summary, spending breakdowns, Telegram bot expense ingestion, and installable mobile PWA support.',
    specs: [
      'Interactive Cash Flow Summary: Axis-locked swipe between Balance (with animated Rolling Odometer digits) and Period Summary (Today, Week, Month, 30 Days, Year, All Time, Custom) plus Category & Account Outflow charts.',
      'Telegram Chat ID Binding: Links a user’s Telegram ID to their Supabase profile for Activepieces/bot expense logging with original message badges.',
      'PWA & Theme Engine: Installable web manifest, network-first navigation + stale-while-revalidate Service Worker (sw.js), Light/Dark mode, and 6 accent color palettes.',
    ],
  },
];

const SECURITY_CONTROLS: SecurityControl[] = [
  {
    title: 'Authentication & Credential Isolation',
    status: 'Enforced',
    scope: 'Supabase Auth · src/lib/supabase.ts · SignUpPage.tsx',
    icon: <KeyRound className="w-5 h-5" />,
    details: [
      'Zero passwords, hashes, or secret tokens exist in public tables; Supabase Auth manages credentials inside auth.users using bcrypt hashing and signed JWTs.',
      'OAuth 2.0 PKCE Flow enabled (flowType: "pkce", autoRefreshToken: true, detectSessionInUrl: true) to protect authorization code exchange against interception.',
      'Sign-up enforces a 5-point password policy (8+ characters, uppercase, lowercase, numeric digit, and special character) with strict email format validation.',
    ],
  },
  {
    title: 'PostgreSQL Row-Level Security (RLS) on All 10 Tables + Storage',
    status: 'Enforced',
    scope: 'supabase/schema.sql',
    icon: <Database className="w-5 h-5" />,
    details: [
      'Strict RLS enabled across profiles, accounts, transactions, recurring_items, joint_workspaces, joint_workspace_members, joint_pair_requests, gmail_connections, gmail_tokens, and gmail_processed_emails.',
      'Personal records (workspace_id IS NULL) are strictly isolated via auth.uid() = user_id across SELECT, INSERT, UPDATE, and DELETE policies; INSERT policies also pin auth.uid() = user_id inside joint workspaces to prevent actor spoofing.',
      'Joint pairing/workspace tables are read-only directly for authenticated clients; all mutations run exclusively through hardened SECURITY DEFINER RPCs with explicit PUBLIC/anon EXECUTE revokes.',
      'Avatar Storage bucket (storage.objects) enforces per-user folder isolation (auth.uid()::text = (storage.foldername(name))[1]), 2 MB size cap, and MIME allowlist (JPEG, PNG, WebP).',
    ],
  },
  {
    title: 'Gmail OAuth (gmail.readonly) & Encrypted Token Storage',
    status: 'Enforced',
    scope: 'api/_lib/gmailCrypto.ts · api/_lib/gmailServer.ts · api/gmail/*',
    icon: <Lock className="w-5 h-5" />,
    details: [
      'OAuth refresh tokens are encrypted server-side with HKDF-SHA256 + AES-256-GCM (v2, with v1 backward compatibility) and stored inside public.gmail_tokens with zero client RLS policies and anon/authenticated grants revoked.',
      'Web OAuth flows bind state to an HttpOnly __Host-gastotaka_gmail_nonce cookie (SameSite=Lax, Secure) with constant-time SHA-256 comparison to stop Connect-CSRF attacks.',
      'Sync claims (user_id, gmail_message_id) atomically before creating transactions/bills or deducting balances, validates message IDs, enforces a burst cooldown, and pins outbound fetch timeouts.',
    ],
  },
  {
    title: 'Capacitor 8 Android Native & Origin-Pinned OTA Security',
    status: 'Enforced',
    scope: 'AndroidManifest.xml · capacitor.config.ts · otaUpdater.ts',
    icon: <Smartphone className="w-5 h-5" />,
    details: [
      'AndroidManifest enforces allowBackup="false" and usesCleartextTraffic="false"; Capacitor sets allowMixedContent: false and webContentsDebuggingEnabled: false in production.',
      'Self-hosted OTA updates strictly require HTTPS, pin bundle ZIP URLs to the manifest origin, restrict APK fallback URLs to trusted GitHub/origin paths, and verify lowercase 64-char SHA-256 checksums before applying.',
    ],
  },
  {
    title: 'Anti-Enumeration & Hardened SECURITY DEFINER RPCs',
    status: 'Enforced',
    scope: 'supabase/schema.sql (Lines 89–749)',
    icon: <Lock className="w-5 h-5" />,
    details: [
      'Profile discovery is gated by can_view_profile(target_user_id): authenticated users can only query their own profile, active joint workspace co-members, or pending pairing counterparts.',
      'Multi-step state changes (send_joint_pair_request, respond_joint_pair_request, cancel_joint_pair_request, opt_out_joint_workspace, delete_joint_workspace, rename_joint_workspace) execute atomically server-side with row-level FOR UPDATE locking.',
      'All SECURITY DEFINER functions explicitly pin set search_path = public (or public, auth where required) to prevent PostgreSQL search_path hijacking.',
    ],
  },
  {
    title: 'Zero-Server / Zero-Key On-Device OCR Privacy',
    status: 'Verified',
    scope: 'src/lib/receiptImage.ts · src/utils/receiptParser.ts',
    icon: <ServerOff className="w-5 h-5" />,
    details: [
      'Receipt photos and e-wallet screenshots (which may contain sensitive names, transaction IDs, or partial account digits) are processed exclusively inside the user’s browser via WebAssembly.',
      'Zero receipt images are uploaded to any GastoTaka server or third-party AI API, and zero secret AI API keys exist in the client bundle or environment.',
      'No server-side proxy endpoints exist for OCR, eliminating API-key leakage, quota abuse, and server-side image retention risks.',
    ],
  },
  {
    title: 'Edge HTTP Security Headers & Strict CSP',
    status: 'Enforced',
    scope: 'vercel.json',
    icon: <Globe className="w-5 h-5" />,
    details: [
      'Strict-Transport-Security: max-age=63072000; includeSubDomains; preload (2-year HSTS enforcing HTTPS) plus upgrade-insecure-requests in CSP.',
      'Content-Security-Policy: Locks default-src to self, blocks framing (frame-ancestors "none"), disables plugins (object-src "none"), pins base-uri and form-action to self, and scopes WebAssembly strictly via wasm-unsafe-eval + blob: worker-src for Tesseract.',
      'Enforces X-Frame-Options: DENY, X-Content-Type-Options: nosniff, X-Permitted-Cross-Domain-Policies: none, Cross-Origin-Opener-Policy: same-origin-allow-popups, Referrer-Policy, and Permissions-Policy; /api/* responses additionally enforce Cache-Control: no-store and Referrer-Policy: no-referrer.',
    ],
  },
  {
    title: 'XSS Prevention, Media Sanitization & Destructive Gates',
    status: 'Strong',
    scope: 'src/lib/mathEval.ts · src/lib/themes.ts · ConfirmDialog.tsx',
    icon: <FileCheck2 className="w-5 h-5" />,
    details: [
      'Zero eval(), zero new Function(), and zero dangerouslySetInnerHTML anywhere in the codebase; all expression parsing uses a typed recursive-descent parser.',
      'Avatar sanitizer (processAvatarFile) blocks SVG uploads (preventing stored SVG XSS), enforces a 5 MB pre-upload cap, center-crops to 256×256 JPEG via HTML5 Canvas to strip EXIF metadata, and validates URLs via isSafeAvatarUrl (blocking javascript:, data:text/html, and SVG data URIs).',
      'Destructive actions (Joint Account Opt-Out and Permanent Delete) require explicit in-app confirmation modals with acknowledgement checkboxes and typed DELETE verification.',
    ],
  },
];

const HARDENING_NOTES: HardeningNote[] = [
  {
    area: 'Self-Host Tesseract WASM & Language Model',
    priority: 'Recommended',
    currentState:
      'CSP allowlists https://cdn.jsdelivr.net and https://tessdata.projectnaptha.com to lazy-load Tesseract worker scripts and eng.traineddata on demand.',
    recommendation:
      'Bundle tesseract-core WASM and eng.traineddata inside /public/tesseract/ so CSP script-src and connect-src can drop both external origins and enable 100% offline OCR.',
  },
  {
    area: 'Pair-Request Email Existence Feedback',
    priority: 'Low',
    currentState:
      'send_joint_pair_request returns an explicit message when an invited email is not registered so spouses can easily spot typos.',
    recommendation:
      'If opened to broad public self-registration, add per-user RPC rate limiting or return a neutral confirmation message to prevent authenticated email enumeration.',
  },
  {
    area: 'Optional TOTP Multi-Factor Authentication (MFA)',
    priority: 'Recommended',
    currentState:
      'Authentication relies on Supabase Auth email/password or Google OAuth (PKCE) with persistent SPA JWT refresh tokens.',
    recommendation:
      'Expose Supabase Auth TOTP/Authenticator enrollment in Profile Preferences for users who want an extra authentication factor on shared devices.',
  },
  {
    area: 'CSP style-src unsafe-inline',
    priority: 'Informational',
    currentState:
      'style-src permits unsafe-inline for runtime CSS custom properties, dynamic bank accent colors, and slide transform styling; script-src does NOT allow unsafe-inline.',
    recommendation:
      'Acceptable for React/Tailwind SPAs with strict script-src; maintain zero dangerouslySetInnerHTML and audit third-party packages regularly via npm audit.',
  },
];

export const FeaturesAssessmentPage: React.FC<FeaturesAssessmentPageProps> = ({
  themeMode,
  onToggleThemeMode,
  onExitToApp,
}) => {
  // Keep this internal assessment page unlisted by search engines while active
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'GastoTaka — Features & Security Assessment';

    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const createdMeta = !meta;
    const prevContent = meta?.getAttribute('content') || '';

    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';

    return () => {
      document.title = prevTitle;
      if (createdMeta && meta) {
        meta.remove();
      } else if (meta) {
        meta.content = prevContent;
      }
    };
  }, []);

  return (
    <div className="min-h-screen w-full max-w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-clip transition-colors duration-200">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-white/10 glass-panel pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/gastotaka-logo.png"
              alt="GastoTaka Logo"
              className="w-8 h-8 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/15 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                GastoTaka
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                Technical &amp; Security Assessment
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleThemeMode}
              title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 transition cursor-pointer"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
            <button
              type="button"
              onClick={onExitToApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Open App</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-12">
        {/* Hero Overview */}
        <section className="p-6 sm:p-8 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950 shadow-sm dark:shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-accent/15 text-accent border border-accent/25">
              <Cpu className="w-3.5 h-3.5" />
              <span>Unlisted Direct-URL Audit (/features)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
              <Smartphone className="w-3.5 h-3.5" />
              <span>React 18 · TypeScript · Vite 5 · Supabase · Tesseract.js v7</span>
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
              GastoTaka Website Capabilities &amp; Cybersecurity Assessment
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
              A codebase-verified inventory of GastoTaka’s core application capabilities, Philippine
              finance workflows, client-side WebAssembly OCR architecture, database tenant isolation,
              edge HTTP hardening, and remaining security recommendations.
            </p>
          </div>

          {/* Snapshot Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Receipt OCR Engine
              </div>
              <div className="text-lg sm:text-xl font-black text-accent mt-1">100% Client-Side</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Tesseract.js WASM · Zero API keys
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Database Isolation
              </div>
              <div className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                10 / 10 Tables RLS
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                + Storage bucket user-folder RLS
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Edge Hardening
              </div>
              <div className="text-lg sm:text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                8 Security Headers
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                2-yr HSTS · CSP · COOP · DENY Framing
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Unsafe Sinks Audit
              </div>
              <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1">
                0 eval / innerHTML
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Safe parser · EXIF-stripped avatars
              </div>
            </div>
          </div>
        </section>

        {/* PART 1: APPLICATION FEATURES */}
        <section className="space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-accent">
              Part 1 · Functional Architecture
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Application Features Assessment
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              All production modules currently implemented in the GastoTaka web application.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {APP_FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/65 shadow-sm flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-accent/15 text-accent flex items-center justify-center shrink-0 border border-accent/20">
                      {feature.icon}
                    </div>
                    <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      {feature.title}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 shrink-0">
                    {feature.badge}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {feature.summary}
                </p>

                <ul className="space-y-2 pt-1 border-t border-slate-100 dark:border-white/10">
                  {feature.specs.map((spec) => (
                    <li
                      key={spec}
                      className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* PART 2: CYBERSECURITY ASSESSMENT */}
        <section className="space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Part 2 · Security Posture &amp; Controls
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Cybersecurity Assessment
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Defense-in-depth controls verified across authentication, PostgreSQL RLS, edge headers,
              media pipelines, and client-side privacy boundaries.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {SECURITY_CONTROLS.map((ctrl) => (
              <article
                key={ctrl.title}
                className="p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/65 shadow-sm flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/25">
                      {ctrl.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                        {ctrl.title}
                      </h3>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {ctrl.scope}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25 shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{ctrl.status}</span>
                  </span>
                </div>

                <ul className="space-y-2 pt-1 border-t border-slate-100 dark:border-white/10">
                  {ctrl.details.map((detail) => (
                    <li
                      key={detail}
                      className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {/* Honest Hardening Roadmap / Residual Observations */}
          <div className="p-5 sm:p-6 rounded-3xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.06] space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Residual Observations &amp; Hardening Roadmap
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Transparent architectural trade-offs and optional next-level security upgrades.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {HARDENING_NOTES.map((note) => (
                <div
                  key={note.area}
                  className="p-4 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-amber-200/70 dark:border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {note.area}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                        note.priority === 'Recommended'
                          ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : note.priority === 'Low'
                          ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {note.priority}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong className="text-slate-800 dark:text-slate-200">Current:</strong>{' '}
                    {note.currentState}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-800 dark:text-slate-200">Next Step:</strong>{' '}
                    {note.recommendation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <footer className="pt-4 pb-8 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>GastoTaka Internal Technical &amp; Cybersecurity Assessment</span>
          <span className="font-mono text-[11px]">Route: /features (noindex, unlisted)</span>
        </footer>
      </main>
    </div>
  );
};
