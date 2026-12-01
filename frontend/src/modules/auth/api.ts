import { request } from '../../shared/api/client';
import type { AuthResponse, User } from './types';

export const authApi = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  /**
   * BE-002 registration returns the created profile (201) without a token, so
   * the adapter signs in with the same credentials to start the session.
   */
  register: async (name: string, email: string, password: string) => {
    await request<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    return authApi.login(email, password);
  },
  /** BE-002 responds with `{ user }`. */
  me: async () => (await request<{ user: User }>('/api/auth/me')).user,
};
