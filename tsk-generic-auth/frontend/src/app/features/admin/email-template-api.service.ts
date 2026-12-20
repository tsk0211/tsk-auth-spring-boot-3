import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath, seg } from '../../core/api/auth-paths';

/** The OWNER's email template editor (auth-mailer). Every path is under this base. */
export const EMAIL_TEMPLATES_PATH = '/admin/email/templates';

export interface TemplateRow {
  key: string;
  description?: string;
  publishedVersion?: number | null;
  draftVersion?: number | null;
  hasBuiltIn: boolean;
}

export interface TemplateContent {
  subject?: string;
  html?: string;
  text?: string;
}

/** `GET …/{key}`: the schema, the built-in, live and draft wording, and the version history. */
export interface TemplateDetail {
  schema?: unknown;
  builtIn?: TemplateContent | null;
  published?: (TemplateContent & { version?: number }) | null;
  draft?: (TemplateContent & { version?: number }) | null;
  versions?: { version: number; status: string; updatedAt?: string; updatedBy?: string; publishedAt?: string }[];
}

/**
 * Errors: 404 `{error: unknown_template | nothing_to_do | no_template_to_preview}`, 422
 * `{error: "invalid_template", problems}`, 429 `{error: "wait_a_moment"}` (tests). Needs system:ownership.
 */
@Injectable({ providedIn: 'root' })
export class EmailTemplatesApi {
  private api = inject(ApiService);

  async list(): Promise<TemplateRow[]> {
    const body = (await this.api.get<any>(this.path())).body;
    return Array.isArray(body) ? body : [];
  }

  async schema(): Promise<unknown> {
    return (await this.api.get<any>(this.path('/schema'))).body;
  }

  async get(key: string): Promise<TemplateDetail> {
    return (await this.api.get<TemplateDetail>(this.path(`/${seg(key)}`))).body ?? {};
  }

  async saveDraft(key: string, content: TemplateContent): Promise<unknown> {
    return (await this.api.put<any>(this.path(`/${seg(key)}/draft`), content)).body;
  }

  async deleteDraft(key: string): Promise<void> {
    await this.api.delete(this.path(`/${seg(key)}/draft`));
  }

  /** Renders with sample data: the given wording, or the saved draft when none is given. */
  async preview(key: string, content?: TemplateContent): Promise<{ subject: string; html: string; text: string }> {
    return (await this.api.post<any>(this.path(`/${seg(key)}/previews`), content ?? null)).body;
  }

  /** Mails the sample to the OWNER's own address. */
  async test(key: string): Promise<void> {
    await this.api.post(this.path(`/${seg(key)}/tests`), {});
  }

  /** Publishes the draft, or rolls back to `version`. */
  async publish(key: string, version?: number): Promise<unknown> {
    return (await this.api.put<any>(this.path(`/${seg(key)}/published`), version ? { version } : {})).body;
  }

  /** Back to the built-in wording. */
  async revert(key: string): Promise<void> {
    await this.api.delete(this.path(`/${seg(key)}/published`));
  }

  private path(suffix = ''): string {
    return authPath(EMAIL_TEMPLATES_PATH + suffix);
  }
}
