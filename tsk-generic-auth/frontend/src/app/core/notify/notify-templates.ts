import { describeViolation, readPasswordViolations } from '../../shared/password-policy/password-violations';

/** HTML builders for the SweetAlert2 dialogs. Every value from a server or a person is escaped here. */

const BUTTON_STYLE =
  'padding: 0.25rem 0.5rem; font-size: 0.75rem; border: 1px solid var(--border-color, #cbd5e1); border-radius: 4px; background: var(--bg-surface, #fff); cursor: pointer;';

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function qrHtml(dataUrl: string, secret: string): string {
  return `
        <div style="text-align: center;">
          <div style="margin-bottom: 1rem;">
            <img src="${dataUrl}" alt="TOTP QR Code" style="max-width: 200px; border-radius: 8px; border: 1px solid var(--border-color, #cbd5e1);"/>
          </div>
          <p style="margin: 0.5rem 0; font-size: 0.875rem;">Can't scan? Use manual setup key:</p>
          <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.25rem;">
            <code id="swal-secret-text" style="padding: 0.25rem 0.5rem; background: var(--code-bg, #f1f5f9); border: 1px solid var(--border-color, #cbd5e1); border-radius: 4px; font-weight: 600;">${escapeHtml(secret)}</code>
            <button id="swal-copy-secret-btn" type="button" style="${BUTTON_STYLE}">Copy</button>
          </div>
        </div>
      `;
}

export function codesHtml(codes: string[]): string {
  const codeList = codes.map(c => `<div>${escapeHtml(c)}</div>`).join('');
  return `
        <div style="text-align: left;">
          <p style="color: var(--danger, #dc2626); font-weight: 600; font-size: 0.875rem; margin-bottom: 0.5rem;">
            ⚠️ Save these codes now! They will not be displayed again.
          </p>
          <p style="font-size: 0.8125rem; margin-bottom: 0.75rem; color: var(--text-muted, #64748b);">
            Each backup code can only be used once to sign in if you lose access to your primary factor.
          </p>
          <div style="font-family: var(--font-mono, monospace); background: var(--code-bg, #f1f5f9); border: 1px solid var(--border-color, #cbd5e1); padding: 0.75rem; border-radius: 6px; display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem; font-size: 0.875rem; font-weight: 600;">
            ${codeList}
          </div>
          <div style="margin-top: 1rem; display: flex; gap: 0.5rem;">
            <button id="swal-copy-codes" type="button" style="flex: 1; ${BUTTON_STYLE}">Copy all</button>
            <button id="swal-download-codes" type="button" style="flex: 1; ${BUTTON_STYLE}">Download .txt</button>
          </div>
        </div>
      `;
}

/** What the error dialog shows: never tokens or passwords, only status, message, field errors and policy rules. */
export interface ApiErrorView {
  status: string;
  message: string;
  requestId: string;
  errors: Record<string, unknown> | null;
  copyText: string;
}

export function apiErrorView(error: any): ApiErrorView {
  const status = String(error?.status ?? 'Unknown Status');
  const message = error?.error?.message || error?.message || 'An error occurred while processing your request.';
  const requestId = error?.error?.requestId || error?.headers?.get?.('X-Request-Id') || 'N/A';
  const errors = error?.error?.errors && typeof error.error.errors === 'object' ? error.error.errors : null;
  const copyText = JSON.stringify({ status, message, requestId, errors }, null, 2);
  return { status, message: String(message), requestId: String(requestId), errors, copyText };
}

export function apiErrorHtml(error: any, view: ApiErrorView = apiErrorView(error)): string {
  let fieldErrorsHtml = '';
  if (view.errors) {
    const rows = Object.entries(view.errors).map(
      ([field, msg]) => `<li><strong>${escapeHtml(field)}:</strong> ${escapeHtml(String(msg))}</li>`
    ).join('');
    fieldErrorsHtml = `<div style="margin-top: 0.5rem; text-align: left;"><p style="font-weight: 600; margin-bottom: 0.25rem;">Field errors:</p><ul style="margin: 0; padding-left: 1.25rem; font-size: 0.8125rem;">${rows}</ul></div>`;
  }

  const violations = readPasswordViolations(error);
  let violationsHtml = '';
  if (violations.length) {
    const rows = violations.map(v => `<li><code>${escapeHtml(v.code)}</code> ${escapeHtml(describeViolation(v))}</li>`).join('');
    violationsHtml = `<div style="margin-top: 0.5rem; text-align: left;"><p style="font-weight: 600; margin-bottom: 0.25rem;">Password policy:</p><ul style="margin: 0; padding-left: 1.25rem; font-size: 0.8125rem;">${rows}</ul></div>`;
  }

  return `
        <div style="text-align: left;">
          <p style="margin-bottom: 0.5rem; color: var(--text-primary); font-size: 0.9375rem;">${escapeHtml(view.message)}</p>
          ${fieldErrorsHtml}
          ${violationsHtml}
          <div style="margin-top: 0.75rem; padding-top: 0.5rem; border-top: 1px solid var(--border-subtle, #e2e8f0); font-size: 0.75rem; color: var(--text-muted, #64748b); display: flex; justify-content: space-between; align-items: center;">
            <span>Request ID: <code>${escapeHtml(view.requestId)}</code></span>
            <button id="swal-copy-err-btn" type="button" style="${BUTTON_STYLE.replace('0.25rem 0.5rem', '0.2rem 0.5rem')}">Copy details</button>
          </div>
        </div>
      `;
}
