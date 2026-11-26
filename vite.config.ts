import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import {
  scanReceiptWithGemini,
  verifySupabaseAuthHeader,
} from './server/receiptScanner';

function receiptScannerDevPlugin(envMap: Record<string, string>): Plugin {
  return {
    name: 'gastotaka-receipt-scanner-dev',
    configureServer(server) {
      server.middlewares.use('/api/scan-receipt', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed.' }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          const MAX_BYTES = 5 * 1024 * 1024;

          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > MAX_BYTES) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Receipt image payload is too large.' }));
              return;
            }
            chunks.push(buf);
          }

          const rawBody = Buffer.concat(chunks).toString('utf8');
          const body = rawBody ? JSON.parse(rawBody) : {};

          const serverEnv = {
            GEMINI_API_KEY: envMap.GEMINI_API_KEY || process.env.GEMINI_API_KEY,
            GEMINI_MODEL: envMap.GEMINI_MODEL || process.env.GEMINI_MODEL,
            SUPABASE_URL:
              envMap.SUPABASE_URL ||
              envMap.VITE_SUPABASE_URL ||
              process.env.SUPABASE_URL ||
              process.env.VITE_SUPABASE_URL,
            SUPABASE_ANON_KEY:
              envMap.SUPABASE_ANON_KEY ||
              envMap.VITE_SUPABASE_ANON_KEY ||
              process.env.SUPABASE_ANON_KEY ||
              process.env.VITE_SUPABASE_ANON_KEY,
          };

          const rawAuth = req.headers.authorization;
          const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
          const authCheck = await verifySupabaseAuthHeader(authHeader, serverEnv);
          if (!authCheck.ok) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: authCheck.error || 'Unauthorized.' }));
            return;
          }

          const result = await scanReceiptWithGemini(
            {
              imageBase64: String(body.imageBase64 || ''),
              mimeType: String(body.mimeType || ''),
              today: typeof body.today === 'string' ? body.today : undefined,
            },
            serverEnv
          );

          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify(
              result.data ? { data: result.data } : { error: result.error || 'Scan failed.' }
            )
          );
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err?.message || 'Unexpected error scanning receipt.',
            })
          );
        }
      });
      void next;
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const getEnv = (key: string) => (fileEnv[key] || process.env[key] || '').trim();

  // Safely resolve only public Supabase URL & anon/publishable key across common Vite/Vercel/Supabase naming conventions.
  // Private keys (e.g. SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY) are intentionally NEVER exposed to the client bundle.
  const resolvedSupabaseUrl =
    getEnv('VITE_SUPABASE_URL') ||
    getEnv('NEXT_PUBLIC_SUPABASE_URL') ||
    getEnv('SUPABASE_URL');

  const resolvedSupabaseAnonKey =
    getEnv('VITE_SUPABASE_ANON_KEY') ||
    getEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    getEnv('VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY') ||
    getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
    getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY') ||
    getEnv('SUPABASE_ANON_KEY') ||
    getEnv('SUPABASE_PUBLISHABLE_KEY');

  return {
    plugins: [react(), receiptScannerDevPlugin(fileEnv)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(resolvedSupabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(resolvedSupabaseAnonKey),
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
