import { Injectable } from '@angular/core';
import Swal, { SweetAlertOptions, SweetAlertResult } from 'sweetalert2';
import { apiErrorHtml, apiErrorView, codesHtml, escapeHtml, qrHtml } from './notify/notify-templates';
import { bindCopyButton, bindDownloadButton } from './notify/notify-dom';

export interface ConfirmOptions {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

export interface PromptOptions {
  title: string;
  label?: string;
  input?: 'text' | 'password' | 'email';
  inputValue?: string;
  placeholder?: string;
  validator?: (value: string) => string | null;
}

export interface CodePromptOptions {
  title: string;
  length?: number;
  text?: string;
}

export interface ShowQrOptions {
  dataUrl: string;
  secret: string;
  otpauth: string;
}

export interface ProgressOptions {
  title: string;
  steps?: string[] | string;
  current?: number;
  total?: number;
}

export interface InfoOptions {
  title: string;
  text?: string;
  html?: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotifyService {
  private baseCustomClass(danger = false) {
    return {
      popup: 'swal-custom-popup',
      title: 'swal-custom-title',
      htmlContainer: 'swal-custom-html',
      confirmButton: danger ? 'swal-custom-confirm-danger' : 'swal-custom-confirm',
      cancelButton: 'swal-custom-cancel',
      input: 'swal-custom-input'
    };
  }

  toast(kindOrText: 'success' | 'error' | 'info' | 'warning' | string, textOrKind?: string): void {
    let icon: 'success' | 'error' | 'info' | 'warning' = 'info';
    let text = '';
    const knownKinds = ['success', 'error', 'info', 'warning'];

    if (knownKinds.includes(kindOrText)) {
      icon = kindOrText as any;
      text = textOrKind || '';
    } else {
      text = kindOrText;
      icon = (knownKinds.includes(textOrKind || '') ? textOrKind : 'info') as any;
    }

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: icon,
      text: text,
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      customClass: this.baseCustomClass()
    });
  }

  async confirm(optionsOrText: ConfirmOptions | string, text?: string): Promise<boolean> {
    const opts: ConfirmOptions = typeof optionsOrText === 'string'
      ? { title: 'Confirm', text: optionsOrText }
      : optionsOrText;
    const result: SweetAlertResult = await Swal.fire({
      title: opts.title,
      text: opts.text,
      icon: opts.danger ? 'warning' : 'question',
      showCancelButton: true,
      confirmButtonText: opts.confirmText || 'Confirm',
      cancelButtonText: opts.cancelText || 'Cancel',
      focusCancel: !!opts.danger,
      customClass: this.baseCustomClass(opts.danger)
    });
    return !!result.isConfirmed;
  }

  async prompt(optionsOrTitle: PromptOptions | string): Promise<string | null> {
    const opts: PromptOptions = typeof optionsOrTitle === 'string'
      ? { title: optionsOrTitle }
      : optionsOrTitle;
    const result: SweetAlertResult<string> = await Swal.fire({
      title: opts.title,
      text: opts.label,
      input: opts.input || 'text',
      inputValue: opts.inputValue || '',
      inputPlaceholder: opts.placeholder || '',
      showCancelButton: true,
      customClass: this.baseCustomClass(),
      inputValidator: (val: string) => {
        if (opts.validator) { return opts.validator(val); }
        if (!val || !val.trim()) { return 'This field is required'; }
        return null;
      }
    });
    if (result.isConfirmed && result.value !== undefined) { return result.value; }
    return null;
  }

  async codePrompt(optionsOrTitle: CodePromptOptions | string): Promise<string | null> {
    const opts: CodePromptOptions = typeof optionsOrTitle === 'string'
      ? { title: optionsOrTitle }
      : optionsOrTitle;
    const result: SweetAlertResult<string> = await Swal.fire({
      title: opts.title,
      text: opts.text || (opts.length ? `Enter the ${opts.length}-digit code` : 'Enter the code'),
      input: 'text',
      inputAttributes: {
        inputmode: 'numeric',
        pattern: '[0-9]*',
        autocomplete: 'one-time-code',
        maxlength: opts.length ? String(opts.length) : '20'
      },
      showCancelButton: true,
      confirmButtonText: 'Verify',
      customClass: this.baseCustomClass(),
      inputValidator: (val: string) => {
        if (!val || !val.trim()) { return 'Code cannot be empty'; }
        const cleaned = val.trim();
        if (opts.length && cleaned.length !== opts.length) { return `Code must be exactly ${opts.length} digits`; }
        return null;
      }
    });
    if (result.isConfirmed && result.value !== undefined) { return result.value.trim(); }
    return null;
  }

  async showQr(options: ShowQrOptions): Promise<void> {
    await Swal.fire({
      title: 'Scan QR Code',
      html: qrHtml(options.dataUrl, options.secret),
      confirmButtonText: 'Continue to verification',
      showCancelButton: true,
      customClass: this.baseCustomClass(),
      didOpen: () => bindCopyButton('swal-copy-secret-btn', options.secret, 'Copy')
    });
  }

  async showCodes(codes: string[]): Promise<void> {
    const textContent = codes.join('\n');
    await Swal.fire({
      title: 'Backup Verification Codes',
      html: codesHtml(codes),
      confirmButtonText: 'I have saved my backup codes',
      customClass: this.baseCustomClass(),
      didOpen: () => {
        bindCopyButton('swal-copy-codes', textContent, 'Copy all');
        bindDownloadButton('swal-download-codes', textContent, 'backup-codes.txt');
      }
    });
  }

  /** Shows status, message, field errors and password-policy rules of a failed call; never tokens or secrets. */
  async showApiError(error: any, title?: string): Promise<void> {
    const view = apiErrorView(error);
    await Swal.fire({
      title: title ? `${escapeHtml(title)} (${escapeHtml(view.status)})` : `Error: HTTP ${escapeHtml(view.status)}`,
      html: apiErrorHtml(error, view),
      icon: 'error',
      confirmButtonText: 'Dismiss',
      customClass: this.baseCustomClass(),
      didOpen: () => bindCopyButton('swal-copy-err-btn', view.copyText, 'Copy details')
    });
  }

  progress(optionsOrSteps: ProgressOptions | string[]): Promise<void> {
    const opts: ProgressOptions = Array.isArray(optionsOrSteps)
      ? { title: 'Running…', steps: optionsOrSteps }
      : optionsOrSteps;
    let subtitle = '';
    if (opts.current !== undefined && opts.total !== undefined) {
      subtitle = `Step ${opts.current} of ${opts.total}`;
    }
    if (opts.steps) {
      const stepStr = Array.isArray(opts.steps) ? opts.steps.join(' → ') : opts.steps;
      subtitle = subtitle ? `${subtitle} — ${stepStr}` : stepStr;
    }
    return Swal.fire({
      title: opts.title,
      text: subtitle,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: this.baseCustomClass(),
      didOpen: () => { Swal.showLoading(); }
    }).then(() => {});
  }

  async info(optionsOrText: InfoOptions | string): Promise<void> {
    const opts: InfoOptions = typeof optionsOrText === 'string'
      ? { title: 'Info', text: optionsOrText }
      : optionsOrText;
    const swalOpts: SweetAlertOptions = {
      title: opts.title,
      icon: 'info',
      confirmButtonText: 'OK',
      customClass: this.baseCustomClass()
    };
    if (opts.text) { swalOpts.text = opts.text; }
    else if (opts.html) { swalOpts.html = opts.html; }
    await Swal.fire(swalOpts);
  }

  loading(title = 'Loading...'): void {
    Swal.fire({
      title,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: this.baseCustomClass(),
      didOpen: () => { Swal.showLoading(); }
    });
  }

  close(): void {
    Swal.close();
  }
}
