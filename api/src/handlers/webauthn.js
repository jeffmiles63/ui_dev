/**
 * Mock WebAuthn Relying Party handlers aligned with `src/auth/passkey.js`.
 *
 * These endpoints issue challenges and persist mock credentials. They check
 * clientDataJSON type, challenge, and origin. They do not perform production
 * attestation or assertion signature verification unless MOCK_WEBAUTHN is
 * disabled, in which case verification is refused rather than skipped.
 *
 * @module api/src/handlers/webauthn
 */

import { HttpError, parseCookies, requireString } from '../http.js';
import {
  assertClientData,
  buildAuthenticationOptions,
  buildRegistrationOptions,
  createChallenge,
  createSessionToken,
  hashSessionToken,
  parseClientDataJSON,
  requireActiveChallenge,
} from '../webauthn.js';

const SESSION_COOKIE = 'uid_session';

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createRegistrationOptions(context, body) {
  const user = resolveUser(context.repos, body);
  const challenge = createChallenge();
  const expiresAt = new Date(Date.now() + context.config.challengeTtlMs).toISOString();

  context.repos.challenges.create({
    userId: user.id,
    challenge,
    ceremony: 'register',
    expiresAt,
  });

  const excludeCredentials = context.repos.credentials.listByUserId(user.id);
  return {
    status: 200,
    body: buildRegistrationOptions({
      config: context.config,
      user,
      challenge,
      excludeCredentials,
    }),
  };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function verifyRegistration(context, body) {
  assertMockOrRefuse(context.config);

  const credentialId = requireString(body.id ?? body.rawId, 'id', { max: 1024 });
  const response = requireObject(body.response, 'response');
  const clientData = parseClientDataJSON(response.clientDataJSON);
  const challengeRecord = requireActiveChallenge(
    context.repos.challenges,
    clientData.challenge,
    'register',
  );

  assertClientData(clientData, {
    expectedType: 'webauthn.create',
    expectedChallenge: challengeRecord.challenge,
    expectedOrigin: context.config.rpOrigin,
  });

  if (!challengeRecord.user_id || !context.repos.users.getById(challengeRecord.user_id)) {
    throw new HttpError(400, 'WEBAUTHN_USER_MISSING', 'Registration challenge is not bound to a user');
  }

  if (context.repos.credentials.getById(credentialId)) {
    throw new HttpError(409, 'CONFLICT', 'That credential is already registered');
  }

  const consumed = context.repos.challenges.consume(challengeRecord.challenge);
  if (!consumed) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_CONSUMED', 'WebAuthn challenge has already been used');
  }

  const publicKey =
    typeof response.publicKey === 'string' && response.publicKey
      ? response.publicKey
      : `mock:${credentialId}`;

  const credential = context.repos.credentials.create({
    id: credentialId,
    userId: challengeRecord.user_id,
    publicKey,
    signCount: 0,
    transports: Array.isArray(response.transports) ? response.transports : [],
  });

  const session = issueSession(context, credential.userId);
  return {
    status: 200,
    body: {
      data: {
        verified: true,
        mock: true,
        userId: credential.userId,
        credentialId: credential.id,
      },
    },
    headers: session.headers,
  };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createAuthenticationOptions(context, body) {
  const challenge = createChallenge();
  const expiresAt = new Date(Date.now() + context.config.challengeTtlMs).toISOString();

  let userId = null;
  let allowCredentials;

  if (body.userId || body.email) {
    const user = resolveUser(context.repos, body);
    userId = user.id;
    allowCredentials = context.repos.credentials.listByUserId(user.id);
    if (allowCredentials.length === 0) {
      throw new HttpError(400, 'WEBAUTHN_NO_CREDENTIALS', 'User has no registered passkeys');
    }
  }

  context.repos.challenges.create({
    userId,
    challenge,
    ceremony: 'login',
    expiresAt,
  });

  return {
    status: 200,
    body: buildAuthenticationOptions({
      config: context.config,
      challenge,
      allowCredentials,
    }),
  };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function verifyAuthentication(context, body) {
  assertMockOrRefuse(context.config);

  const credentialId = requireString(body.id ?? body.rawId, 'id', { max: 1024 });
  const response = requireObject(body.response, 'response');
  const clientData = parseClientDataJSON(response.clientDataJSON);
  const challengeRecord = requireActiveChallenge(
    context.repos.challenges,
    clientData.challenge,
    'login',
  );

  assertClientData(clientData, {
    expectedType: 'webauthn.get',
    expectedChallenge: challengeRecord.challenge,
    expectedOrigin: context.config.rpOrigin,
  });

  const credential = context.repos.credentials.getById(credentialId);
  if (!credential) {
    throw new HttpError(401, 'WEBAUTHN_UNKNOWN_CREDENTIAL', 'Unknown passkey credential');
  }
  if (challengeRecord.user_id && challengeRecord.user_id !== credential.userId) {
    throw new HttpError(401, 'WEBAUTHN_USER_MISMATCH', 'Credential does not belong to the expected user');
  }

  const consumed = context.repos.challenges.consume(challengeRecord.challenge);
  if (!consumed) {
    throw new HttpError(400, 'WEBAUTHN_CHALLENGE_CONSUMED', 'WebAuthn challenge has already been used');
  }

  context.repos.credentials.updateSignCount(credential.id, credential.signCount + 1);
  const session = issueSession(context, credential.userId);

  return {
    status: 200,
    body: {
      data: {
        verified: true,
        mock: true,
        userId: credential.userId,
        credentialId: credential.id,
      },
    },
    headers: session.headers,
  };
}

/**
 * Return the current mock session user, if any.
 *
 * @param {object} context
 * @param {import('node:http').IncomingMessage} req
 */
export function getSession(context, req) {
  const user = readSessionUser(context, req);
  if (!user) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'No active session');
  }
  return { status: 200, body: { data: user } };
}

/**
 * Clear the current mock session.
 *
 * @param {object} context
 * @param {import('node:http').IncomingMessage} req
 */
export function deleteSession(context, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    context.repos.sessions.deleteByTokenHash(
      hashSessionToken(token, context.config.sessionSecret),
    );
  }

  return {
    status: 204,
    body: undefined,
    headers: {
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
    },
  };
}

/**
 * @param {object} repos
 * @param {Record<string, unknown>} body
 */
function resolveUser(repos, body) {
  if (body.userId) {
    const userId = requireString(body.userId, 'userId', { max: 80 });
    const user = repos.users.getById(userId);
    if (!user) {
      throw new HttpError(404, 'NOT_FOUND', 'User not found');
    }
    return user;
  }

  if (body.email) {
    const email = requireString(body.email, 'email', { max: 254 }).toLowerCase();
    const user = repos.users.getByEmail(email);
    if (!user) {
      throw new HttpError(404, 'NOT_FOUND', 'User not found');
    }
    return user;
  }

  throw new HttpError(400, 'VALIDATION_ERROR', 'userId or email is required');
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {Record<string, unknown>}
 */
function requireObject(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${field} is required`);
  }
  return value;
}

/**
 * @param {ReturnType<import('../config.js').loadConfig>} config
 */
function assertMockOrRefuse(config) {
  if (!config.mockWebauthn) {
    throw new HttpError(
      501,
      'WEBAUTHN_VERIFICATION_UNAVAILABLE',
      'Production WebAuthn signature verification is not implemented in this mock RP. Set MOCK_WEBAUTHN=true for local prototypes.',
    );
  }
}

/**
 * @param {object} context
 * @param {string} userId
 */
function issueSession(context, userId) {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + context.config.sessionTtlMs).toISOString();
  context.repos.sessions.create({
    userId,
    tokenHash: hashSessionToken(token, context.config.sessionSecret),
    expiresAt,
  });

  const maxAge = Math.floor(context.config.sessionTtlMs / 1000);
  return {
    token,
    headers: {
      'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`,
    },
  };
}

/**
 * @param {object} context
 * @param {import('node:http').IncomingMessage} req
 */
function readSessionUser(context, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) {
    return undefined;
  }

  const session = context.repos.sessions.getByTokenHash(
    hashSessionToken(token, context.config.sessionSecret),
  );
  if (!session || Date.parse(session.expires_at) <= Date.now()) {
    return undefined;
  }

  return context.repos.users.getById(session.user_id);
}
