import express from 'express';
import serverless from 'serverless-http';
import { apiErrorHandler, apiRouter } from '../../server/api.ts';
import { checkDatabaseHealth, databaseProvider } from '../../server/database-provider.ts';

const app = express();

app.use(express.json());
app.get(['/health', '/api/health'], async (_req, res) => {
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
app.use(apiErrorHandler);

export const handler = serverless(app);
