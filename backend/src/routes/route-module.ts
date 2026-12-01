import type { Router } from 'express';

/**
 * Contract every feature module (auth, tasks, planner, ...) implements to be
 * mounted by the shared app bootstrap. Each team owns its own module file and
 * only adds one line to `src/routes/index.ts`.
 *
 * Example:
 *   export const tasksRouteModule: RouteModule = {
 *     name: 'tasks',
 *     basePath: '/tasks',          // mounted at /api/tasks
 *     router: tasksRouter,
 *   };
 */
export interface RouteModule {
  /** Unique, human-readable module name (used in logs and duplicate checks). */
  name: string;
  /** Path relative to the API prefix. Must start with "/". */
  basePath: `/${string}`;
  router: Router;
}

export const API_PREFIX = '/api';

export function assertValidRouteModules(modules: readonly RouteModule[]): void {
  const names = new Set<string>();
  const paths = new Set<string>();
  for (const mod of modules) {
    if (names.has(mod.name)) throw new Error(`Duplicate route module name: ${mod.name}`);
    if (paths.has(mod.basePath)) throw new Error(`Duplicate route module basePath: ${mod.basePath}`);
    names.add(mod.name);
    paths.add(mod.basePath);
  }
}
