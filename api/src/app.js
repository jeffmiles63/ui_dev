/**
 * HTTP application for the mock API: CORS, routing, and JSON error handling.
 *
 * @module api/src/app
 */

import { loadConfig } from './config.js';
import { closeDatabase, openDatabase } from './db/index.js';
import { createRepositories } from './db/repositories.js';
import { getHealth } from './handlers/health.js';
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from './handlers/projects.js';
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
} from './handlers/tasks.js';
import {
  createUser,
  deleteUser,
  getUser,
  listUsers,
  updateUser,
} from './handlers/users.js';
import {
  createAuthenticationOptions,
  createRegistrationOptions,
  deleteSession,
  getSession,
  verifyAuthentication,
  verifyRegistration,
} from './handlers/webauthn.js';
import { HttpError, readJson, sendError, sendJson } from './http.js';

/**
 * Create a request listener and supporting resources.
 *
 * @param {Partial<ReturnType<typeof loadConfig>>} [overrides]
 * @returns {Promise<{
 *   config: ReturnType<typeof loadConfig>,
 *   db: import('node:sqlite').DatabaseSync,
 *   handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>,
 *   close: () => void
 * }>}
 */
export async function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const db = openDatabase(config.dbPath);
  const repos = createRepositories(db);
  const context = { config, db, repos };

  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   */
  async function handler(req, res) {
    const corsHeaders = buildCorsHeaders(req, config);

    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, corsHeaders);
        res.end();
        return;
      }

      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const result = await dispatch(context, req, url);
      if (result.status === 204) {
        res.writeHead(204, { ...corsHeaders, ...(result.headers ?? {}) });
        res.end();
        return;
      }
      sendJson(res, result.status, result.body, { ...corsHeaders, ...(result.headers ?? {}) });
    } catch (error) {
      if (!(error instanceof HttpError)) {
        console.error(error);
      }
      sendError(res, error, corsHeaders);
    }
  }

  return {
    config,
    db,
    handler,
    close() {
      closeDatabase(db);
    },
  };
}

/**
 * @param {object} context
 * @param {import('node:http').IncomingMessage} req
 * @param {URL} url
 */
async function dispatch(context, req, url) {
  const { method } = req;
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (method === 'GET' && path === '/health') {
    return getHealth(context);
  }

  if (method === 'GET' && path === '/users') {
    return listUsers(context);
  }
  if (method === 'POST' && path === '/users') {
    return createUser(context, await readJson(req));
  }

  const userMatch = matchPath(path, '/users/:id');
  if (userMatch) {
    if (method === 'GET') return getUser(context, userMatch);
    if (method === 'PATCH') return updateUser(context, userMatch, await readJson(req));
    if (method === 'DELETE') return deleteUser(context, userMatch);
  }

  if (method === 'GET' && path === '/projects') {
    return listProjects(context);
  }
  if (method === 'POST' && path === '/projects') {
    return createProject(context, await readJson(req));
  }

  const projectMatch = matchPath(path, '/projects/:id');
  if (projectMatch) {
    if (method === 'GET') return getProject(context, projectMatch);
    if (method === 'PATCH') return updateProject(context, projectMatch, await readJson(req));
    if (method === 'DELETE') return deleteProject(context, projectMatch);
  }

  if (method === 'GET' && path === '/tasks') {
    return listTasks(context, url.searchParams);
  }
  if (method === 'POST' && path === '/tasks') {
    return createTask(context, await readJson(req));
  }

  const taskMatch = matchPath(path, '/tasks/:id');
  if (taskMatch) {
    if (method === 'GET') return getTask(context, taskMatch);
    if (method === 'PATCH') return updateTask(context, taskMatch, await readJson(req));
    if (method === 'DELETE') return deleteTask(context, taskMatch);
  }

  if (method === 'POST' && path === '/webauthn/register/options') {
    return createRegistrationOptions(context, await readJson(req));
  }
  if (method === 'POST' && path === '/webauthn/register/verify') {
    return verifyRegistration(context, await readJson(req));
  }
  if (method === 'POST' && path === '/webauthn/login/options') {
    return createAuthenticationOptions(context, await readJson(req));
  }
  if (method === 'POST' && path === '/webauthn/login/verify') {
    return verifyAuthentication(context, await readJson(req));
  }
  if (method === 'GET' && path === '/webauthn/session') {
    return getSession(context, req);
  }
  if (method === 'DELETE' && path === '/webauthn/session') {
    return deleteSession(context, req);
  }

  throw new HttpError(404, 'NOT_FOUND', `No route for ${method} ${path}`);
}

/**
 * @param {string} path
 * @param {string} pattern
 * @returns {Record<string, string>|null}
 */
function matchPath(path, pattern) {
  const pathParts = path.split('/').filter(Boolean);
  const patternParts = pattern.split('/').filter(Boolean);
  if (pathParts.length !== patternParts.length) {
    return null;
  }

  /** @type {Record<string, string>} */
  const params = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const patternPart = patternParts[i];
    const pathPart = pathParts[i];
    if (patternPart.startsWith(':')) {
      params[patternPart.slice(1)] = decodeURIComponent(pathPart);
    } else if (patternPart !== pathPart) {
      return null;
    }
  }
  return params;
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {ReturnType<typeof loadConfig>} config
 * @returns {Record<string, string>}
 */
function buildCorsHeaders(req, config) {
  const requestOrigin = req.headers.origin;
  const allowOrigin =
    !requestOrigin || requestOrigin === config.allowedOrigin
      ? config.allowedOrigin
      : config.allowedOrigin;

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    Vary: 'Origin',
  };
}
