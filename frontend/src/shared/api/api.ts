import { authApi } from '../../modules/auth/api';
import { demoMode } from '../../modules/auth/demoSession';
import { plannerApi } from '../../modules/planner/api';
import { tasksApi } from '../../modules/tasks/api';

const realApi = { ...authApi, ...tasksApi, ...plannerApi };
export const api: typeof realApi = new Proxy(realApi, {
  get(target, property: keyof typeof realApi) {
    if (import.meta.env.DEV && demoMode) {
      return async (...args: unknown[]) => {
        const { demoApi } = await import('../../mocks/demo');
        return Reflect.apply(demoApi[property], demoApi, args);
      };
    }
    return target[property].bind(target);
  },
});
