import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';

export const NATIVE_OAUTH_REDIRECT = 'com.gastotaka.app://auth-callback';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl !== 'https://your-project-id.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export interface AuthResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

// Canonical redirect origin (no trailing slash so it matches both exact origin and /** allowlists)
function getAuthRedirectUrl(): string {
  const configured = (import.meta.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return window.location.origin.replace(/\/+$/, '');
}

// Sign Up with Email & Password (credentials hashed & managed securely inside Supabase auth.users)
export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<AuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    };
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.fullName.trim();

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      data: {
        full_name: cleanName,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // If Supabase email confirmation is enabled, session will be null until verified
  const requiresEmailConfirmation = Boolean(data.user && !data.session);
  return { error: null, requiresEmailConfirmation };
}

// Sign In with Email & Password
export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: params.email.trim().toLowerCase(),
    password: params.password,
  });

  if (error) {
    return { error: error.message };
  }

  return { error: null };
}

// Trigger Google OAuth Login (Web: standard redirect; Native Android: Chrome Custom Tab + PKCE deep link)
export async function signInWithGoogle() {
  if (!isSupabaseConfigured || !supabase) {
    console.warn('Supabase is not configured yet.');
    return { error: new Error('Supabase is not configured.'), demo: true };
  }

  if (Capacitor.isNativePlatform()) {
    const res = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: NATIVE_OAUTH_REDIRECT,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (res.error) return res;

    if (res.data?.url) {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: res.data.url, presentationStyle: 'popover' });
    }
    return res;
  }

  // Always redirect back to the current origin so production URLs never bounce to a preview domain
  const redirectUrl = getAuthRedirectUrl();

  return await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectUrl,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  });
}

// Complete native Android OAuth deep-link callback
// Handles both Supabase login (com.gastotaka.app://auth-callback) and Gmail OAuth (com.gastotaka.app://gmail-connected)
export async function handleNativeOAuthCallbackUrl(url: string): Promise<{
  handled: boolean;
  error?: string;
  gmailCallback?: { ok: boolean; error?: string };
}> {
  if (!url || !url.startsWith('com.gastotaka.app://')) {
    return { handled: false };
  }

  try {
    const { Browser } = await import('@capacitor/browser');
    await Browser.close().catch(() => {});
  } catch {
    // Ignore if custom tab is already closed
  }

  try {
    const parsed = new URL(url);
    const searchParams = parsed.searchParams;

    if (url.startsWith('com.gastotaka.app://gmail-connected')) {
      const status = searchParams.get('status');
      const errMsg = searchParams.get('error');
      if (status === 'ok') {
        return { handled: true, gmailCallback: { ok: true } };
      }
      return {
        handled: true,
        gmailCallback: {
          ok: false,
          error: (errMsg || 'Gmail connection was cancelled.').replace(/\+/g, ' '),
        },
      };
    }

    if (!isSupabaseConfigured || !supabase) {
      return { handled: true, error: 'Supabase is not configured.' };
    }

    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));

    const errDesc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (errDesc) {
      return { handled: true, error: errDesc.replace(/\+/g, ' ') };
    }

    const code = searchParams.get('code');
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return { handled: true, error: error.message };
      return { handled: true };
    }

    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');
    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) return { handled: true, error: error.message };
      return { handled: true };
    }

    return { handled: true };
  } catch (err: any) {
    return { handled: true, error: err?.message || 'Unable to complete sign in.' };
  }
}

// Sign Out
export async function signOut() {
  if (!isSupabaseConfigured || !supabase) {
    return { error: null };
  }
  return await supabase.auth.signOut();
}
