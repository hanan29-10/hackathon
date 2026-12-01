import { Router } from 'express';
import type { RouteModule } from '../../routes/route-module.js';
import { authenticate } from '../auth/auth.middleware.js';
import { createTasksController } from './tasks.controller.js';
import { createTaskService } from './tasks.service.js';
import type { TaskStore } from './tasks.types.js';

/**
 * Builds the Tasks route module. Every route requires a valid JWT.
 *
 * It is not registered in routes/index.ts yet because the Prisma Client on main
 * has no Task or PlanItem model. README.md lists the activation steps.
 */
export function createTasksRouteModule(store: TaskStore): RouteModule {
  const controller = createTasksController(createTaskService(store));
  const router = Router();

  router.use(authenticate);

  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.getById);
  router.patch('/:id', controller.update);
  router.delete('/:id', controller.remove);

  return { name: 'tasks', basePath: '/tasks', router };
}
