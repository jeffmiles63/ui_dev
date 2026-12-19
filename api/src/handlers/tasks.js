/**
 * Task CRUD handlers.
 *
 * @module api/src/handlers/tasks
 */

import { HttpError, requireString } from '../http.js';

const TASK_STATUSES = new Set(['todo', 'in_progress', 'done']);

/**
 * @param {object} context
 * @param {URLSearchParams} query
 */
export function listTasks({ repos }, query) {
  const projectId = query.get('projectId') ?? undefined;
  if (projectId && !repos.projects.getById(projectId)) {
    throw new HttpError(404, 'NOT_FOUND', 'Project not found');
  }
  return { status: 200, body: { data: repos.tasks.list({ projectId }) } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function getTask({ repos }, params) {
  const task = repos.tasks.getById(params.id);
  if (!task) {
    throw new HttpError(404, 'NOT_FOUND', 'Task not found');
  }
  return { status: 200, body: { data: task } };
}

/**
 * @param {object} context
 * @param {Record<string, unknown>} body
 */
export function createTask({ repos }, body) {
  const projectId = requireString(body.projectId, 'projectId', { max: 80 });
  const title = requireString(body.title, 'title', { max: 200 });
  const status = body.status === undefined ? 'todo' : requireStatus(body.status);
  const assigneeId = readAssigneeId(repos, body.assigneeId);

  if (!repos.projects.getById(projectId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'projectId must reference an existing project');
  }

  const task = repos.tasks.create({ projectId, title, status, assigneeId });
  return { status: 201, body: { data: task } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 * @param {Record<string, unknown>} body
 */
export function updateTask({ repos }, params, body) {
  if (!repos.tasks.getById(params.id)) {
    throw new HttpError(404, 'NOT_FOUND', 'Task not found');
  }

  const title = body.title === undefined ? undefined : requireString(body.title, 'title', { max: 200 });
  const status = body.status === undefined ? undefined : requireStatus(body.status);
  const projectId =
    body.projectId === undefined ? undefined : requireString(body.projectId, 'projectId', { max: 80 });
  const assigneeId =
    body.assigneeId === undefined ? undefined : readAssigneeId(repos, body.assigneeId);

  if (projectId && !repos.projects.getById(projectId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'projectId must reference an existing project');
  }

  const task = repos.tasks.update(params.id, { title, status, assigneeId, projectId });
  return { status: 200, body: { data: task } };
}

/**
 * @param {object} context
 * @param {Record<string, string>} params
 */
export function deleteTask({ repos }, params) {
  const deleted = repos.tasks.delete(params.id);
  if (!deleted) {
    throw new HttpError(404, 'NOT_FOUND', 'Task not found');
  }
  return { status: 204, body: undefined };
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function requireStatus(value) {
  const status = requireString(value, 'status', { max: 32 });
  if (!TASK_STATUSES.has(status)) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'status must be one of: todo, in_progress, done',
    );
  }
  return status;
}

/**
 * @param {object} repos
 * @param {unknown} value
 * @returns {string|null}
 */
function readAssigneeId(repos, value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const assigneeId = requireString(value, 'assigneeId', { max: 80 });
  if (!repos.users.getById(assigneeId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'assigneeId must reference an existing user');
  }
  return assigneeId;
}
