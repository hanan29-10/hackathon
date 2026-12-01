import { Router, type RequestHandler } from 'express';
import type { RouteModule } from '../../routes/route-module.js';
import { createTasksController, type GetUserId } from './tasks.controller.js';
import { createTaskService } from './tasks.service.js';
import type { TaskStore } from './tasks.types.js';

/** All dependencies are required, so the routes cannot be created without Auth or storage. */
export interface TasksModuleDependencies {
  /** The real database implementation. */
  store: TaskStore;
  /** The Auth team's middleware. It must reject unauthenticated requests. */
  authenticate: RequestHandler;
  getUserId: GetUserId;
}

/**
 * Builds the Tasks route module. It is not registered yet because the Prisma and
 * Auth implementations are not available. The shared API prefix must be /api for
 * the final path to be /api/tasks.
 */
export function createTasksRouteModule({
  store,
  authenticate,
  getUserId,
}: TasksModuleDependencies): RouteModule {
  const controller = createTasksController(createTaskService(store), getUserId);
  const router = Router();

  router.use(authenticate);

  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.getById);
  router.patch('/:id', controller.update);
  router.delete('/:id', controller.remove);

  return { name: 'tasks', basePath: '/tasks', router };
}
