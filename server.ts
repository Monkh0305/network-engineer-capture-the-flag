import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiErrorHandler, apiRouter } from './server/api.ts';
import { databaseProvider, checkDatabaseHealth } from './server/database-provider.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

const allowedOrigins = new Set(
  (process.env.APP_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
    return;
  }
  next();
});

app.use(express.json());
app.get('/health', async (_req, res) => {
  const database = await checkDatabaseHealth();
  const healthy = database.status === 'up';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'network-engineer-ctf',
    database: { provider: databaseProvider, ...database },
    timestamp: new Date().toISOString(),
  });
});
app.use(apiRouter);

// Serve static assets from dist
app.use(express.static(path.join(__dirname, 'dist')));

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// Generic JSON errors (e.g. malformed request bodies from express.json()); never a stack trace.
app.use(apiErrorHandler);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Network Engineer CTF server running on http://0.0.0.0:${PORT}`);
});
