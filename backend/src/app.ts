import cors, { type CorsOptions } from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createHealthRouter } from './routes/health.routes.js';
import { routeModules as defaultRouteModules } from './routes/index.js';
import { API_PREFIX, assertValidRouteModules, type RouteModule } from './routes/route-module.js';

export interface AppOptions {
  /** Allowed CORS origins. ["*"] allows any origin (without credentials). */
  corsOrigins?: string[];
  /** Feature route modules to mount under /api. Defaults to the shared registry. */
  routeModules?: readonly RouteModule[];
  /** Include internal error messages in 500 responses (never in production). */
  exposeInternalErrors?: boolean;
  jsonBodyLimit?: string;
}

function buildCorsOptions(origins: string[]): CorsOptions {
  if (origins.includes('*')) return { origin: true, credentials: false };
  const allowed = new Set(origins);
  return {
    origin: (origin, callback) => {
      // Non-browser clients (curl, server-to-server) send no Origin header.
      callback(null, origin === undefined || allowed.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  };
}

/** Builds the Express application without binding a port (used by server.ts and tests). */
export function createApp(options: AppOptions = {}): Express {
  const {
    corsOrigins = ['http://localhost:5173'],
    routeModules = defaultRouteModules,
    exposeInternalErrors = false,
    jsonBodyLimit = '1mb',
  } = options;

  assertValidRouteModules(routeModules);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors(buildCorsOptions(corsOrigins)));
  app.use(express.json({ limit: jsonBodyLimit }));

  app.use('/health', createHealthRouter());

  const api = express.Router();
  for (const mod of routeModules) api.use(mod.basePath, mod.router);
  app.use(API_PREFIX, api);

  app.use(notFoundHandler);
  app.use(createErrorHandler({ exposeInternalErrors }));

  return app;
}
