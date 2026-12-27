import {
  encryptSecret,
  timingSafeStringEqual,
  verifyOAuthState,
} from '../_lib/gmailCrypto.js';
import {
  ApiRequest,
  ApiResponse,
  GMAIL_READONLY_SCOPE,
  NATIVE_GMAIL_CALLBACK_URI,
  clearOAuthNonceCookie,
  getCanonicalSiteUrl,
  getGoogleOAuthConfig,
  getQueryValue,
  getSupabaseAdmin,
  readOAuthNonceCookie,
  redirectResponse,
} from '../_lib/gmailServer.js';

function buildReturnUrl(
  platform: 'web' | 'android',
  result: { ok: true; email?: string } | { ok: false; error: string }
): string {
  if (platform === 'android') {
    const params = new URLSearchParams();
    if (result.ok) {
      params.set('status', 'ok');
      if (result.email) params.set('email', result.email);
    } else {
      params.set('status', 'error');
      params.set('error', result.error.slice(0, 220));
    }
    return `${NATIVE_GMAIL_CALLBACK_URI}?${params.toString()}`;
  }

  const base = getCanonicalSiteUrl();
  const params = new URLSearchParams();
  if (result.ok) {
    params.set('gmail_connected', '1');
  } else {
    params.set('gmail_error', result.error.slice(0, 220));
  }
  return `${base}/?${params.toString()}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const stateParam = getQueryValue(req, 'state');
  const code = getQueryValue(req, 'code');
  const oauthError = getQueryValue(req, 'error');
  const oauthErrorDesc = getQueryValue(req, 'error_description');

  let platform: 'web' | 'android' = 'web';
  let userId = '';
  let workspaceId: string | null = null;
  let stateNonce = '';

  try {
    const verified = verifyOAuthState(stateParam);
    platform = verified.platform;
    userId = verified.userId;
    workspaceId = verified.workspaceId;
    stateNonce = verified.nonce;
  } catch (err: any) {
    redirectResponse(
      res,
      buildReturnUrl('web', {
        ok: false,
        error: err?.message || 'Invalid or expired Gmail OAuth state.',
      })
    );
    return;
  }

  // Bind web OAuth callbacks to the same browser session via HttpOnly nonce cookie (Connect-CSRF defense)
  if (platform === 'web') {
    const isHttps = getCanonicalSiteUrl().startsWith('https://');
    const cookieNonce = readOAuthNonceCookie(req);
    res.setHeader('Set-Cookie', clearOAuthNonceCookie(isHttps));
    if (!cookieNonce || !stateNonce || !timingSafeStringEqual(cookieNonce, stateNonce)) {
      redirectResponse(
        res,
        buildReturnUrl('web', {
          ok: false,
          error:
            'OAuth session cookie expired or mismatched. Please connect Gmail again from the same browser.',
        })
      );
      return;
    }
  }

  if (oauthError) {
    redirectResponse(
      res,
      buildReturnUrl(platform, {
        ok: false,
        error: oauthErrorDesc || `Google authorization denied (${oauthError}).`,
      })
    );
    return;
  }

  if (!code) {
    redirectResponse(
      res,
      buildReturnUrl(platform, {
        ok: false,
        error: 'Google did not return an authorization code.',
      })
    );
    return;
  }

  try {
    const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig();
    const admin = getSupabaseAdmin();

    // 1. Exchange authorization code for tokens
    const tokenBody = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const tokenPayload: any = await tokenResp.json().catch(() => ({}));
    if (!tokenResp.ok || !tokenPayload.access_token) {
      throw new Error(
        tokenPayload?.error_description ||
          tokenPayload?.error ||
          'Failed to exchange Google authorization code.'
      );
    }

    const accessToken = String(tokenPayload.access_token);
    const refreshToken =
      typeof tokenPayload.refresh_token === 'string' && tokenPayload.refresh_token.trim()
        ? tokenPayload.refresh_token.trim()
        : null;
    const grantedScopes = String(tokenPayload.scope || GMAIL_READONLY_SCOPE);

    // 2. Ensure we have a refresh token (either newly issued or already stored)
    let encryptedRefreshToken: string | null = null;
    if (refreshToken) {
      encryptedRefreshToken = encryptSecret(refreshToken);
    } else {
      const { data: existingTok } = await admin
        .from('gmail_tokens')
        .select('encrypted_refresh_token')
        .eq('user_id', userId)
        .maybeSingle();
      if (existingTok?.encrypted_refresh_token) {
        encryptedRefreshToken = String(existingTok.encrypted_refresh_token);
      }
    }

    if (!encryptedRefreshToken) {
      throw new Error(
        'Google did not issue a refresh token. Remove GastoTaka from your Google Account permissions and reconnect.'
      );
    }

    // 3. Resolve connected Gmail address
    let gmailAddress = '';
    const profileResp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (profileResp.ok) {
      const profileJson: any = await profileResp.json().catch(() => ({}));
      gmailAddress = String(profileJson?.emailAddress || '').trim().toLowerCase();
    }
    if (!gmailAddress) {
      const userInfoResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      });
      if (userInfoResp.ok) {
        const infoJson: any = await userInfoResp.json().catch(() => ({}));
        gmailAddress = String(infoJson?.email || '').trim().toLowerCase();
      }
    }
    if (!gmailAddress) {
      throw new Error(
        'Could not read your Gmail profile address. Confirm the Gmail API is enabled in Google Cloud Console.'
      );
    }

    // 4. Store encrypted refresh token in server-only table
    const nowIso = new Date().toISOString();
    const { error: tokenUpsertErr } = await admin.from('gmail_tokens').upsert(
      {
        user_id: userId,
        encrypted_refresh_token: encryptedRefreshToken,
        scopes: grantedScopes,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    if (tokenUpsertErr) throw tokenUpsertErr;

    // 5. Store connection metadata while preserving existing user preferences
    const { data: existingConn } = await admin
      .from('gmail_connections')
      .select(
        'sync_enabled, auto_apply_receipts, auto_create_bills, default_account_name, target_workspace_id'
      )
      .eq('user_id', userId)
      .maybeSingle();

    const connPayload = {
      user_id: userId,
      gmail_address: gmailAddress,
      sync_enabled: existingConn ? existingConn.sync_enabled !== false : true,
      auto_apply_receipts: existingConn ? existingConn.auto_apply_receipts !== false : true,
      auto_create_bills: existingConn ? existingConn.auto_create_bills !== false : true,
      default_account_name: existingConn?.default_account_name ?? null,
      target_workspace_id: existingConn ? existingConn.target_workspace_id : workspaceId,
      last_error: null,
      updated_at: nowIso,
    };

    const { error: connUpsertErr } = await admin
      .from('gmail_connections')
      .upsert(connPayload, { onConflict: 'user_id' });
    if (connUpsertErr) throw connUpsertErr;

    redirectResponse(res, buildReturnUrl(platform, { ok: true, email: gmailAddress }));
  } catch (err: any) {
    redirectResponse(
      res,
      buildReturnUrl(platform, {
        ok: false,
        error: err?.message || 'Failed to finish connecting Gmail.',
      })
    );
  }
}
