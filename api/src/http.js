/**
 * HTTP helpers for JSON request parsing, success payloads, and error shapes.
 *
 * @module api/src/http
 */

const MAX_BODY_BYTES = 1_000_000;

/**
 * Application error with an HTTP status and stable machine-readable code.
 */
export class HttpError extends Error {
  /**
   * @param {number} status HTTP status code.
   * @param {string} code Stable error code, for example `NOT_FOUND`.
   * @param {string} message Human-readable explanation.
   * @param {unknown} [details] Optional structured details.
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Write a JSON response.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 */
export function sendJson(res, status, body, headers = {}) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

/**
 * Write a JSON error using the API's standard `{ error: { code, message } }` shape.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {unknown} error
 * @param {Record<string, string>} [headers]
 */
export function sendError(res, error, headers = {}) {
  const status = error instanceof HttpError ? error.status : 500;
  const code = error instanceof HttpError ? error.code : 'INTERNAL_ERROR';
  const message =
    error instanceof HttpError ? error.message : 'Internal server error';

  /** @type {{ error: { code: string, message: string, details?: unknown } }} */
  const body = { error: { code, message } };
  if (error instanceof HttpError && error.details !== undefined) {
    body.error.details = error.details;
  }

  sendJson(res, status, body, headers);
}

/**
 * Read and parse a JSON request body.
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<Record<string, unknown>>}
 */
export async function readJson(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'INVALID_JSON', 'Request body must be a JSON object');
    }
    return parsed;
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }
}

/**
 * Require a non-empty string field.
 *
 * @param {unknown} value
 * @param {string} field
 * @param {{ min?: number, max?: number }} [options]
 * @returns {string}
 */
export function requireString(value, field, options = {}) {
  const min = options.min ?? 1;
  const max = options.max ?? 200;

  if (typeof value !== 'string' || value.trim().length < min) {
    throw new HttpError(400, 'VALIDATION_ERROR', `${field} is required`);
  }

  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      `${field} must be at most ${max} characters`,
    );
  }

  return trimmed;
}

/**
 * Optional string field. Empty or missing values become `undefined`.
 *
 * @param {unknown} value
 * @param {string} field
 * @param {{ max?: number }} [options]
 * @returns {string|undefined}
 */
export function optionalString(value, field, options = {}) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return requireString(value, field, { min: 1, max: options.max ?? 2000 });
}

/**
 * Parse cookies from a request.
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {Record<string, string>}
 */
export function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) {
    return {};
  }

  /** @type {Record<string, string>} */
  const cookies = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(value);
    }
  }
  return cookies;
}
