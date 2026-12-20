/** One row of the profile table: the field, its value as text, and a rough type for the third column. */
export interface ProfileRow {
  key: string;
  display: string;
  type: string;
}

/** The fields every account has, shown first; custom fields (from the application's user class) follow. */
export const KNOWN_PROFILE_FIELDS = ['id', 'email', 'username', 'phone', 'status', 'createdAt', 'updatedAt', 'roles'];

export function formatProfileValue(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export function profileValueType(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return 'date';
  return typeof v;
}

export function toProfileRows(data: Record<string, unknown>): ProfileRow[] {
  const row = (key: string): ProfileRow => ({ key, display: formatProfileValue(data[key]), type: profileValueType(data[key]) });
  const known = KNOWN_PROFILE_FIELDS.filter(k => k in data).map(row);
  const custom = Object.keys(data).filter(k => !KNOWN_PROFILE_FIELDS.includes(k)).map(row);
  return [...known, ...custom];
}
