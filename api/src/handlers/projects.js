/**
 * Project CRUD handlers.
 *
 * @module api/src/handlers/projects
 */

import { HttpError, optionalString, requireString } from '../http.js';

/**
 * @param {object} context
 */
export function listProjects({ repos }) {
  return { status: 200, body: { data: repos.projects.list() } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function getProject({ repos }, params) {
  const project = repos.projects.getById(params.id);
  if (!project) {
    throw new HttpError(404, 'NOT_FOUND', 'Project not found');
  }
  return { status: 200, body: { data: project } };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createProject({ repos }, body) {
  const name = requireString(body.name, 'name', { max: 120 });
  const description = optionalString(body.description, 'description', { max: 2000 }) ?? '';
  const ownerId = requireString(body.ownerId, 'ownerId', { max: 80 });

  if (!repos.users.getById(ownerId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'ownerId must reference an existing user');
  }

  const project = repos.projects.create({ name, description, ownerId });
  return { status: 201, body: { data: project } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 * @param {Record<string, unknown>} body
 */
export function updateProject({ repos }, params, body) {
  if (!repos.projects.getById(params.id)) {
    throw new HttpError(404, 'NOT_FOUND', 'Project not found');
  }

  const name = body.name === undefined ? undefined : requireString(body.name, 'name', { max: 120 });
  const description =
    body.description === undefined
      ? undefined
      : optionalString(body.description, 'description', { max: 2000 }) ?? '';
  const ownerId =
    body.ownerId === undefined ? undefined : requireString(body.ownerId, 'ownerId', { max: 80 });

  if (ownerId && !repos.users.getById(ownerId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'ownerId must reference an existing user');
  }

  const project = repos.projects.update(params.id, { name, description, ownerId });
  return { status: 200, body: { data: project } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function deleteProject({ repos }, params) {
  const deleted = repos.projects.delete(params.id);
  if (!deleted) {
    throw new HttpError(404, 'NOT_FOUND', 'Project not found');
  }
  return { status: 204, body: undefined };
}
