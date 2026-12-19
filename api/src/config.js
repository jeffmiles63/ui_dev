/**
 * Server-side configuration for the mock API.
 *
 * Loads `api/.env` when present, then reads process environment variables.
 * Frontend `VITE_*` values are public; these settings stay on the server.
 *
 * @module api/src/config
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path to the `api/` directory. */
export const API_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Parse a simple KEY=VALUE env file into `process.env` without overriding
 * variables that are already set.
 *
 * @param {string} filePath Absolute path to the env file.
 */
export function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return;
  }

  const text = readFileSync(filePath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const separator = line.indexOf('=');
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }

    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(resolve(API_ROOT, '.env'));

/**
 * @param {string|undefined} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
function readBoolean(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

/**
 * @param {string|undefined} value
 * @param {number} fallback
 * @returns {number}
 */
function readInteger(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Build the runtime config object.
 *
 * @param {object} [overrides] Values that replace environment defaults. Tests
 *   use this to bind an ephemeral port and a temporary database path.
 * @returns {{
 *   host: string,
 *   port: number,
 *   allowedOrigin: string,
 *   dbPath: string,
 *   rpId: string,
 *   rpName: string,
 *   rpOrigin: string,
 *   challengeTtlMs: number,
 *   sessionTtlMs: number,
 *   sessionSecret: string,
 *   mockWebauthn: boolean
 * }}
 */
export function loadConfig(overrides = {}) {
  const dbPathValue = overrides.dbPath ?? process.env.DB_PATH ?? './data/ui_dev.sqlite';
  const dbPath = dbPathValue === ':memory:'
    ? ':memory:'
    : isAbsolute(dbPathValue)
      ? dbPathValue
      : resolve(API_ROOT, dbPathValue);

  return {
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    port: overrides.port ?? readInteger(process.env.PORT, 3000),
    allowedOrigin: overrides.allowedOrigin ?? process.env.ALLOWED_ORIGIN ?? 'http://localhost:5173',
    dbPath,
    rpId: overrides.rpId ?? process.env.RP_ID ?? 'localhost',
    rpName: overrides.rpName ?? process.env.RP_NAME ?? 'UI Dev Sandbox',
    rpOrigin: overrides.rpOrigin ?? process.env.RP_ORIGIN ?? 'http://localhost:5173',
    challengeTtlMs: overrides.challengeTtlMs ?? readInteger(process.env.CHALLENGE_TTL_MS, 300_000),
    sessionTtlMs: overrides.sessionTtlMs ?? readInteger(process.env.SESSION_TTL_MS, 86_400_000),
    sessionSecret: overrides.sessionSecret ?? process.env.SESSION_SECRET ?? 'dev-only-change-me',
    mockWebauthn: overrides.mockWebauthn ?? readBoolean(process.env.MOCK_WEBAUTHN, true),
  };
}
