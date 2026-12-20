/**
 * Reads the password-policy rejections the library returns with a 400 (PasswordPolicy / @StrongPassword):
 * `{ success: false, message, errors: { field: message }, violations: [{ code, message }] }`.
 */
export interface PasswordViolation {
  code: string;
  message: string;
}

/** The stable codes of the built-in policy, mapped to the text this UI shows. Unknown codes fall back to the server text. */
export const PASSWORD_VIOLATION_TEXT: Readonly<Record<string, string>> = {
  PASSWORD_TOO_SHORT: 'Too short for the configured minimum length.',
  PASSWORD_TOO_LONG: 'Too long (the limit is counted in UTF-8 bytes).',
  PASSWORD_TOO_SIMPLE: 'Mix more kinds of characters: lower case, upper case, digits, symbols.',
  PASSWORD_TOO_COMMON: 'This password is on the common-password list.',
  PASSWORD_CONTAINS_IDENTITY: 'It must not contain your email or username.'
};

/** The violations carried by an HTTP error (or its body); an empty list when there are none. */
export function readPasswordViolations(error: unknown): PasswordViolation[] {
  const source = error as { error?: unknown; violations?: unknown } | null | undefined;
  const body = (source && typeof source === 'object' && 'error' in source ? source.error : source) as
    | { violations?: unknown }
    | null
    | undefined;
  const raw = body && typeof body === 'object' ? body.violations : undefined;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is { code?: unknown; message?: unknown } => !!v && typeof v === 'object')
    .map(v => ({ code: String(v.code ?? ''), message: String(v.message ?? '') }))
    .filter(v => v.code !== '' || v.message !== '');
}

/** The text to show for one violation: this UI's wording for a known code, else the server's message. */
export function describeViolation(violation: PasswordViolation): string {
  return PASSWORD_VIOLATION_TEXT[violation.code] ?? (violation.message || violation.code);
}
