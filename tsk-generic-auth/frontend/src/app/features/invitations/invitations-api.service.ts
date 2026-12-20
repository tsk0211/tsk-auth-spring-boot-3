import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { authPath } from '../../core/api/auth-paths';

/** `POST /admin/invitations` answers 201 with the link, shown once; the code goes to the person by email. */
export interface InvitationCreated {
  userId: string;
  email: string;
  invitationLink: string;
  expiresAt: string;
  codeEmailed: boolean;
  message: string;
}

/** Account invitations from `auth-mailer`: an admin invites, the person accepts with the link token, code and a password. */
@Injectable({ providedIn: 'root' })
export class InvitationsApi {
  private api = inject(ApiService);

  /** Needs identity:user-create. 400 invalid_email, 409 email_unavailable. */
  async invite(email: string, name?: string): Promise<InvitationCreated> {
    const body: { email: string; name?: string } = { email };
    if (name) body.name = name;
    return (await this.api.post<InvitationCreated>(authPath('/admin/invitations'), body)).body as InvitationCreated;
  }

  /** Public. 200 accepted; 400 invalid_invitation, invalid_request or weak_password; 410 invitation_expired. */
  async accept(token: string, code: string, password: string): Promise<{ accepted: boolean; message: string }> {
    return (await this.api.post<any>(authPath('/invitations/confirmations'), { token, code, password })).body;
  }
}
