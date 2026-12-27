import crypto from 'node:crypto';

export interface SignedOAuthStatePayload {
  userId: string;
  platform: 'web' | 'android';
  workspaceId: string | null;
  exp: number;
  nonce: string;
}

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const LEGACY_CIPHER_PREFIX = 'v1';
const CIPHER_PREFIX = 'v2';
const HKDF_SALT = Buffer.from('gastotaka-gmail-salt-v2', 'utf8');

/**
 * Resolves the server secret used for AES-256-GCM token encryption and HMAC OAuth state signing.
 * Uses GMAIL_TOKEN_ENCRYPTION_KEY when explicitly set, falling back to a domain-separated
 * derivation from GOOGLE_CLIENT_SECRET + SUPABASE_SERVICE_ROLE_KEY so Vercel deployments work
 * smoothly out of the box while still remaining completely server-side.
 */
export function getEncryptionSecret(): string {
  const explicit = (process.env.GMAIL_TOKEN_ENCRYPTION_KEY || '').trim();
  if (explicit.length >= 16) return explicit;

  const googleSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (googleSecret && serviceKey) {
    return `${googleSecret}::gastotaka-gmail::${serviceKey}`;
  }
  if (googleSecret) {
    return `gastotaka-gmail::${googleSecret}`;
  }
  throw new Error(
    'Missing GMAIL_TOKEN_ENCRYPTION_KEY (or GOOGLE_CLIENT_SECRET / SUPABASE_SERVICE_ROLE_KEY) in server environment.'
  );
}

function deriveLegacyV1Key(secret: string, purpose: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`${purpose}:${secret}`, 'utf8')
    .digest();
}

function deriveHkdfV2Key(secret: string, purpose: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(secret, 'utf8'),
      HKDF_SALT,
      Buffer.from(purpose, 'utf8'),
      32
    )
  );
}

/**
 * Constant-time string comparator using fixed-length SHA-256 digests so timing
 * cannot leak either length or prefix matches.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(String(a || ''), 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(String(b || ''), 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function encryptSecret(plaintext: string, secret = getEncryptionSecret()): string {
  const key = deriveHkdfV2Key(secret, 'gastotaka-gmail-token-aes256-v2');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(encoded: string, secret = getEncryptionSecret()): string {
  const parts = String(encoded || '').split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted secret format.');
  }
  const [version, ivB64, tagB64, cipherB64] = parts;

  let key: Buffer;
  if (version === CIPHER_PREFIX) {
    key = deriveHkdfV2Key(secret, 'gastotaka-gmail-token-aes256-v2');
  } else if (version === LEGACY_CIPHER_PREFIX) {
    key = deriveLegacyV1Key(secret, 'gastotaka-gmail-token-aes256');
  } else {
    throw new Error('Invalid encrypted secret format.');
  }

  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(cipherB64, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function signOAuthState(
  input: {
    userId: string;
    platform: 'web' | 'android';
    workspaceId?: string | null;
    ttlMs?: number;
  },
  secret = getEncryptionSecret()
): string {
  const payload: SignedOAuthStatePayload = {
    userId: input.userId,
    platform: input.platform,
    workspaceId: input.workspaceId ?? null,
    exp: Date.now() + (input.ttlMs ?? STATE_TTL_MS),
    nonce: crypto.randomBytes(12).toString('base64url'),
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const key = deriveLegacyV1Key(secret, 'gastotaka-gmail-oauth-state-hmac');
  const sigB64 = crypto
    .createHmac('sha256', key)
    .update(payloadB64, 'utf8')
    .digest('base64url');

  return `${payloadB64}.${sigB64}`;
}

export function verifyOAuthState(
  stateToken: string,
  secret = getEncryptionSecret()
): SignedOAuthStatePayload {
  const parts = String(stateToken || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Malformed OAuth state token.');
  }

  const [payloadB64, sigB64] = parts;
  const key = deriveLegacyV1Key(secret, 'gastotaka-gmail-oauth-state-hmac');
  const expectedSigB64 = crypto
    .createHmac('sha256', key)
    .update(payloadB64, 'utf8')
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new Error('Invalid OAuth state signature.');
  }

  let parsed: SignedOAuthStatePayload;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid OAuth state payload.');
  }

  if (!parsed?.userId || typeof parsed.exp !== 'number') {
    throw new Error('Incomplete OAuth state payload.');
  }
  if (Date.now() > parsed.exp) {
    throw new Error('OAuth state token has expired. Please try connecting Gmail again.');
  }

  return {
    userId: String(parsed.userId),
    platform: parsed.platform === 'android' ? 'android' : 'web',
    workspaceId: parsed.workspaceId ? String(parsed.workspaceId) : null,
    exp: parsed.exp,
    nonce: String(parsed.nonce || ''),
  };
}
