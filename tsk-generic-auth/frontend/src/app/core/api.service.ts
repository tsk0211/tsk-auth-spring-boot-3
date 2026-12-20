import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { RUNTIME_CONFIG } from './config/runtime-config';
import { withApiBase } from './config/api-base.interceptor';

export interface RequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, any>;
  body?: any;
  withCredentials?: boolean;
}

export interface ApiResponse<T = any> {
  status: number;
  body: T;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private http = inject(HttpClient);
  /** Empty: same origin. Otherwise the gateway's own URL, read from config.json at start-up. */
  private readonly baseUrl = inject(RUNTIME_CONFIG).apiBaseUrl;

  async get<T = any>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.get<T>(this.resolveUrl(endpoint), {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  async post<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.post<T>(this.resolveUrl(endpoint), body ?? options?.body ?? {}, {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  async put<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.put<T>(this.resolveUrl(endpoint), body ?? options?.body ?? {}, {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  async patch<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.patch<T>(this.resolveUrl(endpoint), body ?? options?.body ?? {}, {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  async delete<T = any>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.delete<T>(this.resolveUrl(endpoint), {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        body: options?.body,
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  /** GET a text body (a CSV or NDJSON download, for example) instead of parsing it as JSON. */
  async getText(endpoint: string, options?: RequestOptions): Promise<ApiResponse<string>> {
    const res = await firstValueFrom(
      this.http.get(this.resolveUrl(endpoint), {
        headers: this.buildHeaders(options?.headers),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
        responseType: 'text',
      })
    );
    return { status: res.status, body: (res.body ?? '') as string };
  }

  /** POST as application/x-www-form-urlencoded (for example the OAuth2 token endpoint). Empty fields are left out. */
  async postForm<T = any>(endpoint: string, fields: Record<string, any>, options?: RequestOptions): Promise<ApiResponse<T>> {
    const res = await firstValueFrom(
      this.http.post<T>(this.resolveUrl(endpoint), toFormBody(fields), {
        headers: this.buildHeaders({ ...(options?.headers ?? {}), 'Content-Type': 'application/x-www-form-urlencoded' }),
        params: this.buildParams(options?.params),
        withCredentials: options?.withCredentials ?? true,
        observe: 'response',
      })
    );
    return { status: res.status, body: res.body as T };
  }

  resolveUrl(endpoint: string): string {
    if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
      return endpoint;
    }
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return withApiBase(this.baseUrl, cleanEndpoint);
  }

  private buildHeaders(headers?: Record<string, string>): HttpHeaders {
    let httpHeaders = new HttpHeaders();
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        httpHeaders = httpHeaders.set(k, v);
      }
    }
    return httpHeaders;
  }

  private buildParams(params?: Record<string, any>): HttpParams {
    let httpParams = new HttpParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          httpParams = httpParams.set(k, String(v));
        }
      }
    }
    return httpParams;
  }
}

/** Encodes fields as an application/x-www-form-urlencoded body, leaving out empty values. */
export function toFormBody(fields: Record<string, any>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(fields ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  return params.toString();
}
