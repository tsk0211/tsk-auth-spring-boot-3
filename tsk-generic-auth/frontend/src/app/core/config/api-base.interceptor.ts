import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { RUNTIME_CONFIG } from './runtime-config';

/** Paths the gateway serves. Everything else (the page's own files, `assets/…`, `config.json`) stays on the UI's host. */
export const GATEWAY_PATH_PREFIXES: readonly string[] = [
  '/v1/', '/api/', '/app/', '/dev/', '/oauth/', '/oauth2/', '/login/', '/.well-known/'
];

/** True for a root-relative URL that the gateway answers. */
export function isGatewayPath(url: string): boolean {
  return GATEWAY_PATH_PREFIXES.some(prefix => url.startsWith(prefix));
}

/** Prefixes the API base to a gateway path; any other URL is returned unchanged. */
export function withApiBase(apiBaseUrl: string, url: string): string {
  return apiBaseUrl && isGatewayPath(url) ? `${apiBaseUrl}${url}` : url;
}

/**
 * Sends gateway paths to `apiBaseUrl` when the UI and the gateway are on different hosts, with cookies
 * (`withCredentials`), because the refresh cookie lives on the gateway's host. Same origin: does nothing.
 */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  const { apiBaseUrl } = inject(RUNTIME_CONFIG);
  const url = withApiBase(apiBaseUrl, req.url);
  return url === req.url ? next(req) : next(req.clone({ url, withCredentials: true }));
};
