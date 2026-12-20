/** Conversions between the JSON the library speaks (base64url strings) and the browser's WebAuthn API (ArrayBuffers). */

export function base64urlToArrayBuffer(b64: string): ArrayBuffer {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

export function arrayBufferToBase64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * The options for `navigator.credentials.get` from a server challenge. Accepts the `{ publicKey: {...} }` shape
 * (what `POST /sessions/passkeys` returns) or the inner object alone.
 */
export function toRequestOptions(challenge: any): PublicKeyCredentialRequestOptions {
  const pk = challenge?.publicKey ?? challenge ?? {};
  const options: PublicKeyCredentialRequestOptions = {
    ...pk,
    challenge: base64urlToArrayBuffer(String(pk.challenge ?? '')),
    allowCredentials: (pk.allowCredentials ?? []).map((c: any) => ({ ...c, id: base64urlToArrayBuffer(c.id) }))
  };
  // The server may send extensions or hints the browser does not know; null values are not accepted by every browser.
  for (const key of Object.keys(options) as (keyof PublicKeyCredentialRequestOptions)[]) {
    if (options[key] === null) delete options[key];
  }
  return options;
}

/** The JSON form of an assertion, as the library parses it (WebAuthn Level 3 `toJSON` shape). */
export interface AssertionJson {
  id: string;
  rawId: string;
  type: string;
  response: { authenticatorData: string; clientDataJSON: string; signature: string; userHandle?: string };
  clientExtensionResults: Record<string, unknown>;
}

/** Plain-data view of an assertion credential, so the conversion can be tested without a browser authenticator. */
export interface AssertionParts {
  id: string;
  rawId: ArrayBuffer;
  type: string;
  authenticatorData: ArrayBuffer;
  clientDataJSON: ArrayBuffer;
  signature: ArrayBuffer;
  userHandle: ArrayBuffer | null;
  clientExtensionResults: Record<string, unknown>;
}

export function assertionToJson(parts: AssertionParts): AssertionJson {
  const json: AssertionJson = {
    id: parts.id,
    rawId: arrayBufferToBase64url(parts.rawId),
    type: parts.type,
    response: {
      authenticatorData: arrayBufferToBase64url(parts.authenticatorData),
      clientDataJSON: arrayBufferToBase64url(parts.clientDataJSON),
      signature: arrayBufferToBase64url(parts.signature)
    },
    clientExtensionResults: parts.clientExtensionResults ?? {}
  };
  if (parts.userHandle) json.response.userHandle = arrayBufferToBase64url(parts.userHandle);
  return json;
}

/**
 * The options for `navigator.credentials.create` from the library's enrollment setup (`{ publicKey: {...} }`, as
 * Yubico's `toCredentialsCreateJson` writes it, or the inner object alone).
 */
export function toCreationOptions(setup: any): PublicKeyCredentialCreationOptions {
  const pk = setup?.publicKey ?? setup ?? {};
  const options: PublicKeyCredentialCreationOptions = {
    ...pk,
    challenge: base64urlToArrayBuffer(String(pk.challenge ?? '')),
    user: { ...pk.user, id: base64urlToArrayBuffer(String(pk.user?.id ?? '')) },
    excludeCredentials: (pk.excludeCredentials ?? []).map((c: any) => ({ ...c, id: base64urlToArrayBuffer(c.id) }))
  };
  for (const key of Object.keys(options) as (keyof PublicKeyCredentialCreationOptions)[]) {
    if (options[key] === null) delete options[key];
  }
  return options;
}

/** The JSON form of a new credential, as the library parses it (`parseRegistrationResponseJson`). */
export interface AttestationJson {
  id: string;
  rawId: string;
  type: string;
  response: { attestationObject: string; clientDataJSON: string; transports?: string[] };
  clientExtensionResults: Record<string, unknown>;
}

/** Plain-data view of a new credential, so the conversion can be tested without an authenticator. */
export interface AttestationParts {
  id: string;
  rawId: ArrayBuffer;
  type: string;
  attestationObject: ArrayBuffer;
  clientDataJSON: ArrayBuffer;
  transports?: string[];
  clientExtensionResults: Record<string, unknown>;
}

export function attestationToJson(parts: AttestationParts): AttestationJson {
  const json: AttestationJson = {
    id: parts.id,
    rawId: arrayBufferToBase64url(parts.rawId),
    type: parts.type,
    response: {
      attestationObject: arrayBufferToBase64url(parts.attestationObject),
      clientDataJSON: arrayBufferToBase64url(parts.clientDataJSON)
    },
    clientExtensionResults: parts.clientExtensionResults ?? {}
  };
  if (parts.transports?.length) json.response.transports = parts.transports;
  return json;
}
