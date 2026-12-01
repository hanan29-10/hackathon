/**
 * Backend errors use the shared envelope
 * `{ error: { code, message, details?: [{ path, message }] } }`.
 */
export function errorMessage(body: unknown, status: number): string {
  const error = (body as { error?: { message?: unknown; details?: unknown } })
    ?.error;
  const message =
    typeof error?.message === 'string'
      ? error.message
      : typeof (body as { message?: unknown })?.message === 'string'
        ? (body as { message: string }).message
        : `Request failed (${status})`;
  const first = Array.isArray(error?.details) ? error.details[0] : undefined;
  return first && typeof first.message === 'string'
    ? `${message}: ${first.path ? `${first.path} - ` : ''}${first.message}`
    : message;
}
