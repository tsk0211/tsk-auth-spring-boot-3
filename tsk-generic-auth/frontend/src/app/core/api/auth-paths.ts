/** Base path the gateway serves the tsk-auth library under. */
export const AUTH_BASE = '/v1/auth';

/** Joins a library path (for example `/accounts/abc`) onto {@link AUTH_BASE}. */
export function authPath(path: string): string {
  return `${AUTH_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Encodes one path segment taken from user input or a server response. */
export function seg(value: string | number): string {
  return encodeURIComponent(String(value));
}
