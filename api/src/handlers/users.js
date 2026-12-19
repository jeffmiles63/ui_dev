/**
 * User CRUD handlers.
 *
 * @module api/src/handlers/users
 */

import { HttpError, requireString } from '../http.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {object} context
 */
export function listUsers({ repos }) {
  return { status: 200, body: { data: repos.users.list() } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function getUser({ repos }, params) {
  const user = repos.users.getById(params.id);
  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'User not found');
  }
  return { status: 200, body: { data: user } };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createUser({ repos }, body) {
  const email = requireEmail(body.email);
  const displayName = requireString(body.displayName, 'displayName', { max: 120 });

  if (repos.users.getByEmail(email)) {
    throw new HttpError(409, 'CONFLICT', 'A user with that email already exists');
  }

  const user = repos.users.create({ email, displayName });
  return { status: 201, body: { data: user } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 * @param {Record<string, unknown>} body
 */
export function updateUser({ repos }, params, body) {
  const current = repos.users.getById(params.id);
  if (!current) {
    throw new HttpError(404, 'NOT_FOUND', 'User not found');
  }

  const email = body.email === undefined ? undefined : requireEmail(body.email);
  const displayName =
    body.displayName === undefined
      ? undefined
      : requireString(body.displayName, 'displayName', { max: 120 });

  if (email && email !== current.email && repos.users.getByEmail(email)) {
    throw new HttpError(409, 'CONFLICT', 'A user with that email already exists');
  }

  const user = repos.users.update(params.id, { email, displayName });
  return { status: 200, body: { data: user } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function deleteUser({ repos }, params) {
  const deleted = repos.users.delete(params.id);
  if (!deleted) {
    throw new HttpError(404, 'NOT_FOUND', 'User not found');
  }
  return { status: 204, body: undefined };
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function requireEmail(value) {
  const email = requireString(value, 'email', { max: 254 }).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'email must be a valid address');
  }
  return email;
}
