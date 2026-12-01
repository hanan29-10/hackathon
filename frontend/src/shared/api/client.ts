import { errorMessage } from './errorMessage';
let token: string | null = null;
export function setToken(value: string | null) {
  token = value;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(
      `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')}${path}`,
      {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
      },
    );
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      if (response.status === 401)
        window.dispatchEvent(new Event('auth-expired'));
      throw new ApiError(errorMessage(body, response.status), response.status);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(
      'Unable to reach TaskFlow. Check the backend connection and try again.',
    );
  } finally {
    clearTimeout(timeout);
  }
}
