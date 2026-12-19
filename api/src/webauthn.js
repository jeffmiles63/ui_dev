/**
 * Mock WebAuthn Relying Party helpers.
 *
 * Production RPs must verify attestation and assertion signatures, RP ID hash,
 * flags, and sign counts with a vetted WebAuthn library. This module issues
 * CSPRNG challenges, binds them to a ceremony, and checks clientDataJSON
 * origin/challenge/type. When `mockWebauthn` is enabled it stores a mock
 * public key instead of parsing authenticator attestation.
 *
 * @module api/src/webauthn
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';

const CHALLENGE_BYTES = 32;

/**
 * Encode bytes as unpadded base64url.
 *
 * @param {Buffer|Uint8Array} bytes
 * @returns {string}
 */
export function base64urlEncode(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

/**
 * Decode base64url or standard base64 text.
 *
 * @param {string} value
 * @returns {Buffer}
 */
export function base64urlDecode(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Expected a base64url string');
  }
  return Buffer.from(value, 'base64url');
}

/**
 * Create a cryptographically random WebAuthn challenge.
 *
 * @returns {string} Base64url challenge.
 */
export function createChallenge() {
  return base64urlEncode(randomBytes(CHALLENGE_BYTES));
}

/**
 * Hash a session token for storage.
 *
 * @param {string} token
 * @param {string} secret
 * @returns {string}
 */
export function hashSessionToken(token, secret) {
  return createHmac('sha256', secret).update(token).digest('hex');
}

/**
 * Mint a mock session token.
 *
 * @returns {string}
 */
export function createSessionToken() {
  return base64urlEncode(randomBytes(32));
}

/**
 * Parse `clientDataJSON` from a WebAuthn credential response.
 *
 * @param {unknown} clientDataJSON
 * @returns {{ type: string, challenge: string, origin: string }}
 */
export function parseClientDataJSON(clientDataJSON) {
  if (typeof clientDataJSON !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'response.clientDataJSON is required');
  }

  let parsed;
  try {
    parsed = JSON.parse(base64urlDecode(clientDataJSON).toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_CLIENT_DATA', 'clientDataJSON could not be parsed');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new HttpError(400, 'INVALID_CLIENT_DATA', 'clientDataJSON must be a JSON object');
  }

  return {
    type: parsed.type,
    challenge: parsed.challenge,
    origin: parsed.origin,
  };
}

/**
 * Confirm clientDataJSON matches the expected ceremony, challenge, and origin.
 *
 * @param {{ type: string, challenge: string, origin: string }} clientData
 * @param {{ expectedType: string, expectedChallenge: string, expectedOrigin: string }} expected
 */
export function assertClientData(clientData, expected) {
  if (clientData.type !== expected.expectedType) {
    throw new HttpError(400, 'WEBAUTHN_TYPE_MISMATCH', 'Unexpected WebAuthn ceremony type');
  }
  if (clientData.origin !== expected.expectedOrigin) {
    throw new HttpError(400, 'WEBAUTHN_ORIGIN_MISMATCH', 'WebAuthn origin does not match the Relying Party');
  }
  if (!safeEqual(clientData.challenge, expected.expectedChallenge)) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_MISMATCH', 'WebAuthn challenge does not match');
  }
}

/**
 * Load a stored challenge and ensure it is usable for this ceremony.
 *
 * @param {ReturnType<import('./db/repositories.js').createRepositories>['challenges']} challenges
 * @param {string} challenge
 * @param {'register'|'login'} ceremony
 */
export function requireActiveChallenge(challenges, challenge, ceremony) {
  challenges.deleteExpired();
  const record = challenges.getByChallenge(challenge);
  if (!record) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_UNKNOWN', 'Unknown or expired WebAuthn challenge');
  }
  if (record.ceremony !== ceremony) {
    throw new HttpError(400, 'WEBAUTHN_CEREMONY_MISMATCH', 'Challenge was issued for a different ceremony');
  }
  if (record.consumed_at) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_CONSUMED', 'WebAuthn challenge has already been used');
  }
  if (Date.parse(record.expires_at) <= Date.now()) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_EXPIRED', 'WebAuthn challenge has expired');
  }
  return record;
}

/**
 * Build registration options for `src/auth/passkey.js`.
 *
 * @param {object} params
 * @param {ReturnType<import('./config.js').loadConfig>} params.config
 * @param {{ id: string, email: string, displayName: string }} params.user
 * @param {string} params.challenge
 * @param {Array<{ id: string, transports: string[] }>} params.excludeCredentials
 */
export function buildRegistrationOptions({ config, user, challenge, excludeCredentials }) {
  return {
    challenge,
    rp: {
      id: config.rpId,
      name: config.rpName,
    },
    user: {
      id: base64urlEncode(Buffer.from(user.id, 'utf8')),
      name: user.email,
      displayName: user.displayName,
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    timeout: 60_000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'required',
    },
    excludeCredentials: excludeCredentials.map((credential) => ({
      type: 'public-key',
      id: credential.id,
      transports: credential.transports,
    })),
  };
}

/**
 * Build authentication options for `src/auth/passkey.js`.
 *
 * @param {object} params
 * @param {ReturnType<import('./config.js').loadConfig>} params.config
 * @param {string} params.challenge
 * @param {Array<{ id: string, transports: string[] }>} [params.allowCredentials]
 */
export function buildAuthenticationOptions({ config, challenge, allowCredentials }) {
  const options = {
    challenge,
    rpId: config.rpId,
    timeout: 60_000,
    userVerification: 'required',
  };

  if (allowCredentials) {
    options.allowCredentials = allowCredentials.map((credential) => ({
      type: 'public-key',
      id: credential.id,
      transports: credential.transports,
    }));
  }

  return options;
}

/**
 * SHA-256 helper used when documenting RP ID hash checks.
 *
 * @param {string} rpId
 * @returns {Buffer}
 */
export function rpIdHash(rpId) {
  return createHash('sha256').update(rpId).digest();
}

/**
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') {
    return false;
  }
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  if (leftBytes.length !== rightBytes.length) {
    return false;
  }
  return timingSafeEqual(leftBytes, rightBytes);
}
