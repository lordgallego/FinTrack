import { createClient } from '@supabase/supabase-js';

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
      emailRedirectTo: `${window.location.origin}`,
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

// Trigger Google OAuth Login
export async function signInWithGoogle() {
  if (!isSupabaseConfigured || !supabase) {
    console.warn('Supabase is not configured yet.');
    return { error: new Error('Supabase is not configured.'), demo: true };
  }

  // Always redirect back to the current origin root so production URLs never bounce to a preview path
  const redirectUrl = new URL('/', window.location.origin).toString();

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

// Sign Out
export async function signOut() {
  if (!isSupabaseConfigured || !supabase) {
    return { error: null };
  }
  return await supabase.auth.signOut();
}
