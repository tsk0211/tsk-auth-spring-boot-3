import { DEFAULT_RUNTIME_CONFIG, normalizeApiBase, toRuntimeConfig } from './runtime-config';
import { loadRuntimeConfig } from './runtime-config.loader';
import { isGatewayPath, withApiBase } from './api-base.interceptor';

describe('runtime config', () => {
  it('keeps an empty base as same origin', () => {
    expect(normalizeApiBase('')).toBe('');
    expect(normalizeApiBase('   ')).toBe('');
    expect(normalizeApiBase(undefined)).toBe('');
  });

  it('accepts an absolute http(s) URL and drops trailing slashes', () => {
    expect(normalizeApiBase('https://api.example.com/')).toBe('https://api.example.com');
    expect(normalizeApiBase(' https://example.com/gw// ')).toBe('https://example.com/gw');
  });

  it('refuses anything that is not a plain http(s) URL', () => {
    expect(normalizeApiBase('javascript:alert(1)')).toBe('');
    expect(normalizeApiBase('/relative')).toBe('');
    expect(normalizeApiBase('https://api.example.com/?x=1')).toBe('');
    expect(normalizeApiBase('https://user:pw@api.example.com')).toBe('');
  });

  it('builds settings from config.json and ignores unknown fields', () => {
    expect(toRuntimeConfig({ apiBaseUrl: 'https://api.example.com', other: 1 })).toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(toRuntimeConfig(null)).toEqual({ apiBaseUrl: '' });
  });

  it('falls back to same origin when config.json is missing or broken', async () => {
    const missing = await loadRuntimeConfig(() => Promise.resolve(new Response('', { status: 404 })));
    const broken = await loadRuntimeConfig(() => Promise.resolve(new Response('{not json', { status: 200 })));
    const failed = await loadRuntimeConfig(() => Promise.reject(new Error('offline')));
    expect(missing).toEqual(DEFAULT_RUNTIME_CONFIG);
    expect(broken).toEqual(DEFAULT_RUNTIME_CONFIG);
    expect(failed).toEqual(DEFAULT_RUNTIME_CONFIG);
  });

  it('reads the API base from config.json', async () => {
    const body = JSON.stringify({ apiBaseUrl: 'https://api.example.com' });
    const config = await loadRuntimeConfig(() => Promise.resolve(new Response(body, { status: 200 })));
    expect(config.apiBaseUrl).toBe('https://api.example.com');
  });
});

describe('API base for gateway paths', () => {
  it('prefixes gateway paths only', () => {
    expect(isGatewayPath('/v1/auth/providers')).toBeTrue();
    expect(isGatewayPath('/.well-known/jwks.json')).toBeTrue();
    expect(isGatewayPath('/assets/quality/library-quality.json')).toBeFalse();
    expect(withApiBase('https://api.example.com', '/api/agents')).toBe('https://api.example.com/api/agents');
    expect(withApiBase('https://api.example.com', 'config.json')).toBe('config.json');
  });

  it('leaves every URL alone when the base is empty', () => {
    expect(withApiBase('', '/v1/auth/providers')).toBe('/v1/auth/providers');
  });
});
