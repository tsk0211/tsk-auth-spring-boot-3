import { InjectionToken } from '@angular/core';

/**
 * Settings read when the page loads, not when it is built, so one build runs anywhere. The container writes them to
 * `config.json` from its environment (see `docker/40-runtime-config.sh`); `ng serve` uses `public/config.json`.
 */
export interface RuntimeConfig {
  /**
   * Where the gateway is, for example `https://api.example.com`. Empty means the same origin as the page: the
   * container's nginx (or the dev-server proxy) forwards the API paths to the gateway.
   */
  apiBaseUrl: string;
}

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = Object.freeze({ apiBaseUrl: '' });

let current: RuntimeConfig = DEFAULT_RUNTIME_CONFIG;

/** Called once by `main.ts`, before the application starts. */
export function setRuntimeConfig(config: RuntimeConfig): void {
  current = Object.freeze({ ...config });
}

export function currentRuntimeConfig(): RuntimeConfig {
  return current;
}

/** The loaded settings; tests can provide their own value. */
export const RUNTIME_CONFIG = new InjectionToken<RuntimeConfig>('RUNTIME_CONFIG', {
  providedIn: 'root',
  factory: () => currentRuntimeConfig()
});

/**
 * Reads an API base URL: blank stays blank (same origin); otherwise only an absolute http(s) URL with no query or
 * fragment is accepted, and trailing slashes are removed. Anything else falls back to same origin.
 */
export function normalizeApiBase(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value) return '';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return '';
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.search || url.hash || url.username) return '';
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/** Builds settings from the parsed `config.json`; unknown fields are ignored. */
export function toRuntimeConfig(raw: unknown): RuntimeConfig {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return { apiBaseUrl: normalizeApiBase(source['apiBaseUrl']) };
}
