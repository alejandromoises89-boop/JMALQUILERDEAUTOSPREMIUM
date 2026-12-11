import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;

function isUnsafeSupabaseKey(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload?.role === 'service_role') return true;
    } catch {
      return false;
    }
  }
  return false;
}

function getSafePublicSupabaseConfig() {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const rawAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const supabaseAnonKey = isUnsafeSupabaseKey(rawAnonKey) ? '' : rawAnonKey;
  return { supabaseUrl, supabaseAnonKey };
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    const { supabaseUrl, supabaseAnonKey } = getSafePublicSupabaseConfig();
    const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
    res.json({
      ok: true,
      storageBackend: supabaseConfigured ? 'supabase' : 'local',
    });
  });

  // Expose ONLY public Supabase browser settings (never private or service-role keys)
  app.get('/api/public/config', (_req, res) => {
    const { supabaseUrl, supabaseAnonKey } = getSafePublicSupabaseConfig();
    res.json({
      supabaseUrl: supabaseUrl || undefined,
      supabaseAnonKey: supabaseAnonKey || undefined,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      if (!fs.existsSync(indexHtmlPath)) {
        return res.status(503).send('Build estático no encontrado.');
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JM Alquiler ready on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
