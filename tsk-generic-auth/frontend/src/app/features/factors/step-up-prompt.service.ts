import { Injectable, inject } from '@angular/core';
import { NotifyService } from '../../core/notify.service';
import { FactorsApi } from './factors-api.service';

/** Factor types whose codes are sent on request rather than generated on the person's device. */
const SENT_CODE_TYPES = ['SMS', 'EMAIL'];

/**
 * Asks the person for a step-up code: a current code from any active factor, or a backup code. When their only
 * factors are sent by SMS or email, a code is sent first so there is something to type.
 */
@Injectable({ providedIn: 'root' })
export class StepUpPrompt {
  private factorsApi = inject(FactorsApi);
  private notify = inject(NotifyService);

  /** The code, or null when the person cancelled. */
  async ask(message: string): Promise<string | null> {
    const active = this.factorsApi.factors().filter(f => f.status === 'ACTIVE');
    const generated = active.some(f => !SENT_CODE_TYPES.includes(f.type));
    const sendable = active.find(f => SENT_CODE_TYPES.includes(f.type));
    if (!generated && sendable) {
      try {
        await this.factorsApi.challenge(sendable.id);
        this.notify.toast('info', `A code was sent to your ${sendable.type} factor (see the server log if delivery is not configured).`);
      } catch { /* the person can still type a backup code */ }
    }
    return this.notify.codePrompt(`${message} Enter a current factor code or a backup code.`);
  }

  /** Adding a factor needs a step-up only when one is already active: undefined when none is needed. */
  async forEnrollment(): Promise<string | null | undefined> {
    if (!this.factorsApi.hasActiveFactor()) return undefined;
    return this.ask('You already have a second factor, so adding another needs a step-up.');
  }
}
