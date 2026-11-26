import {
  scanReceiptWithGemini,
  verifySupabaseAuthHeader,
} from '../server/receiptScanner';

declare const process: { env: Record<string, string | undefined> };

interface ServerlessRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: any;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const rawAuth = req.headers.authorization || req.headers.Authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

  const authCheck = await verifySupabaseAuthHeader(authHeader, process.env);
  if (!authCheck.ok) {
    return res.status(401).json({ error: authCheck.error || 'Unauthorized.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Missing request payload.' });
  }

  const result = await scanReceiptWithGemini(
    {
      imageBase64: String(body.imageBase64 || ''),
      mimeType: String(body.mimeType || ''),
      today: typeof body.today === 'string' ? body.today : undefined,
    },
    process.env
  );

  if (result.error || !result.data) {
    return res.status(result.status).json({ error: result.error || 'Failed to scan receipt.' });
  }

  return res.status(200).json({ data: result.data });
}
