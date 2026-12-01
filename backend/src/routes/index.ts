import type { RouteModule } from './route-module.js';
import { prisma } from '../prisma.js';
import { authenticate } from '../modules/auth/auth.middleware.js';
import { authRouteModule } from '../modules/auth/auth.routes.js';
import { userSettingsRouteModule } from '../modules/user-settings/user-settings.routes.js';
import { createTasksRouteModule } from '../modules/tasks/tasks.routes.js';
import { createPrismaTaskStore } from '../modules/tasks/tasks.prisma-store.js';
import { createPlannerRouteModule } from '../modules/planner/planner.routes.js';
import { createPlannerService } from '../modules/planner/planner.service.js';
import { createPrismaPlannerRepository } from '../modules/planner/planner.repository.js';
import { createPlanAdvisor } from '../modules/planner/advisor.js';

/**
 * Central route registry (the only one). Every module is mounted under API_PREFIX (/api):
 *   /api/auth      BE-002 (Hanan)
 *   /api/users     BE-006 (Hanan)
 *   /api/tasks     BE-003 (Shaima), backed by the BE-001 Prisma schema (Baya)
 *   /api/planner   BE-005 (Sara), reusing the BE-004 engine
 * All protected modules use the same JWT middleware and the same Prisma client.
 */
export const routeModules: RouteModule[] = [
  authRouteModule,
  userSettingsRouteModule,
  // Activation exactly as documented in src/modules/tasks/README.md (Shaima, BE-003).
  createTasksRouteModule(createPrismaTaskStore(prisma)),
  createPlannerRouteModule({
    service: createPlannerService({
      repository: createPrismaPlannerRepository(prisma),
      // No AI provider is approved yet: deterministic, clearly labelled fallback only.
      advisor: createPlanAdvisor({ provider: null }),
    }),
    authenticate,
  }),
];
