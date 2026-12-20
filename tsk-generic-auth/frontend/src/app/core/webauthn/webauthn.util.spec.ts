import {
  arrayBufferToBase64url, assertionToJson, attestationToJson, base64urlToArrayBuffer, toCreationOptions, toRequestOptions
} from './webauthn.util';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe('webauthn util', () => {
  it('round-trips base64url without padding', () => {
    const buf = bytes(251, 255, 0, 1);
    const text = arrayBufferToBase64url(buf);
    expect(text).not.toContain('=');
    expect(text).not.toContain('+');
    expect(new Uint8Array(base64urlToArrayBuffer(text))).toEqual(new Uint8Array(buf));
  });

  it('turns a passkey challenge into request options', () => {
    const challenge = {
      publicKey: {
        challenge: arrayBufferToBase64url(bytes(1, 2, 3)),
        rpId: 'localhost',
        allowCredentials: [{ type: 'public-key', id: arrayBufferToBase64url(bytes(9)) }],
        extensions: null
      }
    };
    const options = toRequestOptions(challenge);
    expect(options.rpId).toBe('localhost');
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(options.allowCredentials?.length).toBe(1);
    expect('extensions' in options).toBeFalse();
  });

  it('serializes an assertion with optional user handle', () => {
    const json = assertionToJson({
      id: 'cred', rawId: bytes(1), type: 'public-key', authenticatorData: bytes(2), clientDataJSON: bytes(3),
      signature: bytes(4), userHandle: null, clientExtensionResults: {}
    });
    expect(json.response.signature).toBe(arrayBufferToBase64url(bytes(4)));
    expect(json.response.userHandle).toBeUndefined();
    expect(json.clientExtensionResults).toEqual({});
  });

  it('turns an enrollment setup into creation options', () => {
    const setup = {
      publicKey: {
        challenge: arrayBufferToBase64url(bytes(7)),
        rp: { id: 'localhost', name: 'TSK' },
        user: { id: arrayBufferToBase64url(bytes(5, 6)), name: 'a@b.c', displayName: 'A' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        excludeCredentials: [{ type: 'public-key', id: arrayBufferToBase64url(bytes(8)) }],
        extensions: null
      }
    };
    const options = toCreationOptions(setup);
    expect(new Uint8Array(options.user.id as ArrayBuffer)).toEqual(new Uint8Array([5, 6]));
    expect(options.excludeCredentials?.length).toBe(1);
    expect('extensions' in options).toBeFalse();
  });

  it('serializes a new credential and keeps transports only when present', () => {
    const base = { id: 'c', rawId: bytes(1), type: 'public-key', attestationObject: bytes(2), clientDataJSON: bytes(3), clientExtensionResults: {} };
    expect(attestationToJson(base).response.transports).toBeUndefined();
    expect(attestationToJson({ ...base, transports: ['usb'] }).response.transports).toEqual(['usb']);
  });
});
