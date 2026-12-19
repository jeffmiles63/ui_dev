/**
 * Zero-dependency browser WebAuthn / passkey helper.
 *
 * Uses the standard `navigator.credentials.create` and `navigator.credentials.get`
 * APIs so it can be imported from vanilla JavaScript or any UI framework.
 * Challenge generation, origin checks, and signature verification belong on the
 * backend Relying Party; this module only prepares options and serializes
 * authenticator responses.
 *
 * @module src/auth/passkey
 */

/**
 * @typedef {ArrayBuffer|ArrayBufferView} BufferSourceLike
 */

/**
 * Convert binary data to a base64url string (no padding).
 *
 * @param {BufferSourceLike|Uint8Array} buffer Bytes to encode.
 * @returns {string} Base64url text.
 */
export function base64urlEncode(buffer) {
  const bytes = toUint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decode a base64url (or standard base64) string to bytes.
 *
 * @param {string} value Base64url or base64 text.
 * @returns {Uint8Array} Decoded bytes.
 */
export function base64urlDecode(value) {
  if (typeof value !== 'string') {
    throw new TypeError('base64urlDecode expects a string');
  }

  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const remainder = normalized.length % 4;
  const padded = remainder === 0 ? normalized : normalized + '='.repeat(4 - remainder);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Whether this environment can run a WebAuthn ceremony.
 *
 * @returns {boolean} `true` when `PublicKeyCredential` and credential APIs exist.
 */
export function isPasskeySupported() {
  return (
    typeof globalThis.PublicKeyCredential === 'function' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials === 'object' &&
    navigator.credentials !== null &&
    typeof navigator.credentials.create === 'function' &&
    typeof navigator.credentials.get === 'function'
  );
}

/**
 * Whether a user-verifying platform authenticator is available.
 *
 * @returns {Promise<boolean>} Resolves `false` when WebAuthn or the platform
 *   authenticator probe is unavailable.
 */
export async function isPlatformAuthenticatorAvailable() {
  if (!isPasskeySupported()) {
    return false;
  }

  const probe = globalThis.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable;
  if (typeof probe !== 'function') {
    return false;
  }

  try {
    return Boolean(await probe.call(globalThis.PublicKeyCredential));
  } catch {
    return false;
  }
}

/**
 * Create a passkey with `navigator.credentials.create`.
 *
 * @param {object} options Creation options from the Relying Party. JSON
 *   (base64url) and already-decoded `PublicKeyCredentialCreationOptions` are
 *   both accepted. A `{ publicKey: ... }` wrapper is also accepted.
 * @param {CredentialCreationOptions} [credentialOptions] Extra options such as
 *   `signal` that are merged into the `navigator.credentials.create` call.
 * @returns {Promise<object>} JSON-serialized attestation credential for the RP.
 */
export async function registerPasskey(options, credentialOptions = {}) {
  assertPasskeySupport();
  const publicKey = decodeCreationOptions(unwrapPublicKey(options));
  const credential = await navigator.credentials.create({
    ...credentialOptions,
    publicKey,
  });

  if (!credential) {
    throw new Error('Passkey registration was cancelled or returned no credential');
  }

  return serializeAttestation(credential);
}

/**
 * Authenticate with a passkey using `navigator.credentials.get`.
 *
 * @param {object} options Request options from the Relying Party. JSON
 *   (base64url) and already-decoded `PublicKeyCredentialRequestOptions` are
 *   both accepted. A `{ publicKey: ... }` wrapper is also accepted.
 * @param {CredentialRequestOptions} [credentialOptions] Extra options such as
 *   `signal` or `mediation` that are merged into the `navigator.credentials.get`
 *   call.
 * @returns {Promise<object>} JSON-serialized assertion credential for the RP.
 */
export async function authenticateWithPasskey(options, credentialOptions = {}) {
  assertPasskeySupport();
  const publicKey = decodeRequestOptions(unwrapPublicKey(options));
  const credential = await navigator.credentials.get({
    ...credentialOptions,
    publicKey,
  });

  if (!credential) {
    throw new Error('Passkey authentication was cancelled or returned no credential');
  }

  return serializeAssertion(credential);
}

/**
 * @param {unknown} value
 * @returns {Uint8Array}
 */
function toUint8Array(value) {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  throw new TypeError('Expected an ArrayBuffer or typed array');
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isBufferSource(value) {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

/**
 * Decode a base64url string unless the value is already binary.
 *
 * @param {unknown} value
 * @returns {Uint8Array|unknown}
 */
function decodeIfNeeded(value) {
  if (typeof value === 'string') {
    return base64urlDecode(value);
  }
  if (isBufferSource(value)) {
    return toUint8Array(value);
  }
  return value;
}

/**
 * @param {object} options
 * @returns {object}
 */
function unwrapPublicKey(options) {
  if (!options || typeof options !== 'object') {
    throw new TypeError('WebAuthn options must be an object from the Relying Party');
  }
  if (options.publicKey && typeof options.publicKey === 'object') {
    return options.publicKey;
  }
  return options;
}

/**
 * @param {Array<{id: unknown, type?: string, transports?: string[]}>|undefined} list
 * @returns {PublicKeyCredentialDescriptor[]|undefined}
 */
function decodeCredentialDescriptors(list) {
  if (!Array.isArray(list)) {
    return undefined;
  }

  return list.map((descriptor) => ({
    ...descriptor,
    type: descriptor.type || 'public-key',
    id: decodeIfNeeded(descriptor.id),
  }));
}

/**
 * @param {object} options
 * @returns {PublicKeyCredentialCreationOptions}
 */
function decodeCreationOptions(options) {
  if (!options.challenge) {
    throw new TypeError('Registration options must include a challenge from the Relying Party');
  }
  if (!options.user || options.user.id == null) {
    throw new TypeError('Registration options must include a user with an id');
  }

  return {
    ...options,
    challenge: decodeIfNeeded(options.challenge),
    user: {
      ...options.user,
      id: decodeIfNeeded(options.user.id),
    },
    excludeCredentials: decodeCredentialDescriptors(options.excludeCredentials),
  };
}

/**
 * @param {object} options
 * @returns {PublicKeyCredentialRequestOptions}
 */
function decodeRequestOptions(options) {
  if (!options.challenge) {
    throw new TypeError('Authentication options must include a challenge from the Relying Party');
  }

  return {
    ...options,
    challenge: decodeIfNeeded(options.challenge),
    allowCredentials: decodeCredentialDescriptors(options.allowCredentials),
  };
}

/**
 * @param {PublicKeyCredential} credential
 * @returns {object}
 */
function serializeAttestation(credential) {
  const response = credential.response;
  const serialized = {
    id: credential.id,
    rawId: base64urlEncode(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? null,
    clientExtensionResults:
      typeof credential.getClientExtensionResults === 'function'
        ? credential.getClientExtensionResults()
        : {},
    response: {
      clientDataJSON: base64urlEncode(response.clientDataJSON),
      attestationObject: base64urlEncode(response.attestationObject),
    },
  };

  if (typeof response.getTransports === 'function') {
    serialized.response.transports = response.getTransports();
  }
  if (typeof response.getPublicKeyAlgorithm === 'function') {
    serialized.response.publicKeyAlgorithm = response.getPublicKeyAlgorithm();
  }
  if (typeof response.getPublicKey === 'function') {
    const publicKey = response.getPublicKey();
    if (publicKey) {
      serialized.response.publicKey = base64urlEncode(publicKey);
    }
  }
  if (typeof response.getAuthenticatorData === 'function') {
    const authenticatorData = response.getAuthenticatorData();
    if (authenticatorData) {
      serialized.response.authenticatorData = base64urlEncode(authenticatorData);
    }
  }

  return serialized;
}

/**
 * @param {PublicKeyCredential} credential
 * @returns {object}
 */
function serializeAssertion(credential) {
  const response = credential.response;
  return {
    id: credential.id,
    rawId: base64urlEncode(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? null,
    clientExtensionResults:
      typeof credential.getClientExtensionResults === 'function'
        ? credential.getClientExtensionResults()
        : {},
    response: {
      clientDataJSON: base64urlEncode(response.clientDataJSON),
      authenticatorData: base64urlEncode(response.authenticatorData),
      signature: base64urlEncode(response.signature),
      userHandle: response.userHandle ? base64urlEncode(response.userHandle) : null,
    },
  };
}

/**
 * @throws {Error} When WebAuthn is unavailable.
 */
function assertPasskeySupport() {
  if (!isPasskeySupported()) {
    throw new Error('WebAuthn / passkeys are not supported in this environment');
  }
}
