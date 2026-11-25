import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  supabaseUrl !== 'https://your-project-id.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// Trigger Google OAuth Login
export async function signInWithGoogle() {
  if (!isSupabaseConfigured || !supabase) {
    console.warn('Supabase is not configured yet. Running in local demo mode.');
    return { error: null, demo: true };
  }

  return await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}`,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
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

