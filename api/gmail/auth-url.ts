import {
  getEncryptionSecret,
  signOAuthState,
  verifyOAuthState,
} from '../_lib/gmailCrypto.js';
import {
  ApiRequest,
  ApiResponse,
  GMAIL_READONLY_SCOPE,
  applyCors,
  buildOAuthNonceCookie,
  getGoogleOAuthConfig,
  getHeaderValue,
  isMissingTableError,
  parseJsonBody,
  requireAuthenticatedUser,
} from '../_lib/gmailServer.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const auth = await requireAuthenticatedUser(req, res);
  if (!auth) return;

  try {
    const { clientId, redirectUri } = getGoogleOAuthConfig();
    const secret = getEncryptionSecret();

    // Ensure schema exists before sending user through Google consent
    const { error: schemaCheckErr } = await auth.admin
      .from('gmail_connections')
      .select('user_id')
      .eq('user_id', auth.user.id)
      .maybeSingle();

    if (schemaCheckErr && isMissingTableError(schemaCheckErr)) {
      res.status(503).json({
        error:
          'Gmail tables are not created yet. Run the updated supabase/schema.sql in your Supabase SQL Editor first.',
        schemaMissing: true,
      });
      return;
    }

    const body = parseJsonBody(req);
    const origin = getHeaderValue(req, 'origin').trim().replace(/\/+$/, '');
    const isNativeOrigin =
      origin === 'https://localhost' || origin === 'capacitor://localhost';
    const platform: 'web' | 'android' =
      body.platform === 'android' && isNativeOrigin ? 'android' : 'web';
    const workspaceId: string | null =
      typeof body.workspaceId === 'string' && body.workspaceId.trim()
        ? body.workspaceId.trim()
        : null;

    const state = signOAuthState(
      {
        userId: auth.user.id,
        platform,
        workspaceId,
      },
      secret
    );

    if (platform === 'web') {
      const { nonce } = verifyOAuthState(state, secret);
      res.setHeader(
        'Set-Cookie',
        buildOAuthNonceCookie(nonce, redirectUri.startsWith('https://'))
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: `${GMAIL_READONLY_SCOPE} email`,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });

    const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    res.status(200).json({ url, redirectUri });
  } catch (err: any) {
    res.status(503).json({
      error: err?.message || 'Unable to start Gmail connection.',
    });
  }
}
