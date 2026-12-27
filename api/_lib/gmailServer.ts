import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: any;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: any) => void;
  send?: (body: any) => void;
  end: (chunk?: any) => void;
  setHeader: (name: string, value: string | string[]) => void;
  writeHead?: (statusCode: number, headers?: Record<string, string>) => void;
}

export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const DEFAULT_SITE_URL = 'https://gastotaka.vercel.app';
export const NATIVE_GMAIL_CALLBACK_URI = 'com.gastotaka.app://gmail-connected';

const ALLOWED_ORIGINS = new Set<string>([
  'https://gastotaka.vercel.app',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

export function getCanonicalSiteUrl(): string {
  const configured = (process.env.VITE_SITE_URL || process.env.SITE_URL || DEFAULT_SITE_URL)
    .trim()
    .replace(/\/+$/, '');
  return /^https?:\/\//i.test(configured) ? configured : DEFAULT_SITE_URL;
}

export function getGmailRedirectUri(): string {
  const explicit = (process.env.GOOGLE_GMAIL_REDIRECT_URI || '').trim();
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;
  return `${getCanonicalSiteUrl()}/api/gmail/callback`;
}

export function getHeaderValue(req: ApiRequest, key: string): string {
  const lower = key.toLowerCase();
  const raw = req.headers[lower] ?? req.headers[key];
  if (Array.isArray(raw)) return raw[0] || '';
  return typeof raw === 'string' ? raw : '';
}

export function getQueryValue(req: ApiRequest, key: string): string {
  const raw = req.query?.[key];
  if (Array.isArray(raw)) return raw[0] || '';
  return typeof raw === 'string' ? raw : '';
}

export function applyCors(req: ApiRequest, res: ApiResponse, methods = 'POST, OPTIONS'): boolean {
  const origin = getHeaderValue(req, 'origin').trim().replace(/\/+$/, '');
  const siteOrigin = getCanonicalSiteUrl();
  if (origin && (ALLOWED_ORIGINS.has(origin) || origin === siteOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function redirectResponse(res: ApiResponse, location: string): void {
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.writeHead === 'function') {
    res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  res.status(302).end();
}

export function parseJsonBody(req: ApiRequest): Record<string, any> {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body as Record<string, any>;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      'Gmail auto-tracking is not yet configured on the server (missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET).'
    );
  }
  return {
    clientId,
    clientSecret,
    redirectUri: getGmailRedirectUri(),
  };
}

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey) {
    throw new Error(
      'Server database credentials are missing (SUPABASE_URL/VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).'
    );
  }

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAdminClient;
}

export async function requireAuthenticatedUser(
  req: ApiRequest,
  res: ApiResponse
): Promise<{ user: User; admin: SupabaseClient } | null> {
  const authHeader = getHeaderValue(req, 'authorization');
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();

  if (!token) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return null;
  }

  let admin: SupabaseClient;
  try {
    admin = getSupabaseAdmin();
  } catch (err: any) {
    res.status(503).json({ error: err?.message || 'Server configuration incomplete.' });
    return null;
  }

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return null;
  }

  return { user: data.user, admin };
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<string> {
  const { clientId, clientSecret } = getGoogleOAuthConfig();

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const payload: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !payload.access_token) {
    const errMsg =
      payload?.error_description || payload?.error || `HTTP ${resp.status}`;
    throw new Error(`Failed to refresh Google token: ${errMsg}`);
  }
  return String(payload.access_token);
}

export async function revokeGoogleToken(token: string): Promise<void> {
  try {
    const body = new URLSearchParams({ token });
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
  } catch {
    // Best-effort revocation; local deletion still proceeds.
  }
}

export function isMissingTableError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}
