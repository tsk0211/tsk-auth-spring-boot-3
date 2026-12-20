import { Injectable } from '@angular/core';
import {
  AssertionJson, AttestationJson, assertionToJson, attestationToJson, toCreationOptions, toRequestOptions
} from './webauthn.util';

/**
 * Runs the browser side of a passkey sign-in. Abstract so a page can be tested, or run on a platform without
 * `navigator.credentials`, by providing another implementation for this class.
 */
@Injectable({ providedIn: 'root', useFactory: () => new BrowserPasskeyCeremony() })
export abstract class PasskeyCeremony {
  /** Whether this browser can do WebAuthn at all. */
  abstract isSupported(): boolean;

  /** Asks the authenticator to sign the server's challenge; resolves with the assertion as JSON. */
  abstract getAssertion(challenge: unknown): Promise<AssertionJson>;

  /** Asks the authenticator for a new credential from the server's enrollment setup; resolves with it as JSON. */
  abstract createCredential(setup: unknown): Promise<AttestationJson>;
}

/** The WebAuthn implementation of {@link PasskeyCeremony}: `navigator.credentials.get`. */
export class BrowserPasskeyCeremony extends PasskeyCeremony {
  isSupported(): boolean {
    return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;
  }

  async getAssertion(challenge: unknown): Promise<AssertionJson> {
    const credential = (await navigator.credentials.get({ publicKey: toRequestOptions(challenge) })) as PublicKeyCredential | null;
    if (!credential) throw new Error('No passkey was chosen.');
    const response = credential.response as AuthenticatorAssertionResponse;
    return assertionToJson({
      id: credential.id,
      rawId: credential.rawId,
      type: credential.type,
      authenticatorData: response.authenticatorData,
      clientDataJSON: response.clientDataJSON,
      signature: response.signature,
      userHandle: response.userHandle,
      clientExtensionResults: credential.getClientExtensionResults() as Record<string, unknown>
    });
  }

  async createCredential(setup: unknown): Promise<AttestationJson> {
    const credential = (await navigator.credentials.create({ publicKey: toCreationOptions(setup) })) as PublicKeyCredential | null;
    if (!credential) throw new Error('No credential was created.');
    const response = credential.response as AuthenticatorAttestationResponse;
    return attestationToJson({
      id: credential.id,
      rawId: credential.rawId,
      type: credential.type,
      attestationObject: response.attestationObject,
      clientDataJSON: response.clientDataJSON,
      transports: typeof response.getTransports === 'function' ? response.getTransports() : undefined,
      clientExtensionResults: credential.getClientExtensionResults() as Record<string, unknown>
    });
  }
}
