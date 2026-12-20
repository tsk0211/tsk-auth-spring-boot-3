import { DEFAULT_RUNTIME_CONFIG, RuntimeConfig, toRuntimeConfig } from './runtime-config';

/** The file the container writes at start-up, next to `index.html`. */
export const RUNTIME_CONFIG_FILE = 'config.json';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Loads `config.json` before Angular starts. A missing or broken file is not fatal: the app then uses the defaults
 * (same origin), which is what the dev server and the proxy set-up need anyway.
 */
export async function loadRuntimeConfig(fetcher: Fetcher = (i, init) => fetch(i, init)): Promise<RuntimeConfig> {
  try {
    const response = await fetcher(RUNTIME_CONFIG_FILE, { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) return DEFAULT_RUNTIME_CONFIG;
    return toRuntimeConfig(await response.json());
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}
