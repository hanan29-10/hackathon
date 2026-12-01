// Must stay first: loads backend/.env for local runs before Prisma reads DATABASE_URL.
// It never overrides variables already set by the host (e.g. Render).
import 'dotenv/config';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

const env = loadEnv();

const app = createApp({
  corsOrigins: env.CORS_ORIGINS,
  exposeInternalErrors: env.NODE_ENV !== 'production',
});

const server = app.listen(env.PORT, () => {
  console.log(`[server] TaskFlow API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`[server] ${signal} received, shutting down`);
  server.close((err) => {
    if (err) {
      console.error('[server] Error during shutdown', err);
      process.exit(1);
    }
    process.exit(0);
  });
  // Force exit if connections do not drain in time.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
