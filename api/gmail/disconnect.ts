import { decryptSecret } from '../_lib/gmailCrypto.js';
import {
  ApiRequest,
  ApiResponse,
  applyCors,
  isMissingTableError,
  requireAuthenticatedUser,
  revokeGoogleToken,
} from '../_lib/gmailServer.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const auth = await requireAuthenticatedUser(req, res);
  if (!auth) return;

  const { user, admin } = auth;

  try {
    const { data: tok, error: tokReadErr } = await admin
      .from('gmail_tokens')
      .select('encrypted_refresh_token')
      .eq('user_id', user.id)
      .maybeSingle();

    if (tokReadErr && isMissingTableError(tokReadErr)) {
      res.status(200).json({ ok: true });
      return;
    }

    if (tok?.encrypted_refresh_token) {
      try {
        const refreshToken = decryptSecret(String(tok.encrypted_refresh_token));
        await revokeGoogleToken(refreshToken);
      } catch {
        // Proceed with deleting local rows even if revocation or decryption fails
      }
    }

    await Promise.all([
      admin.from('gmail_tokens').delete().eq('user_id', user.id),
      admin.from('gmail_connections').delete().eq('user_id', user.id),
    ]);

    res.status(200).json({ ok: true });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || 'Unable to disconnect Gmail.',
    });
  }
}
