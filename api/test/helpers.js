/**
 * Shared helpers for mock API tests.
 *
 * @module api/test/helpers
 */

import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { base64urlEncode } from '../src/webauthn.js';

/**
 * Start the mock API on an ephemeral port with a temporary SQLite file.
 *
 * @param {object} [overrides]
 */
export async function startTestServer(overrides = {}) {
  const dbDir = mkdtempSync(join(tmpdir(), 'ui-dev-api-'));
  const app = await createApp({
    host: '127.0.0.1',
    port: 0,
    dbPath: join(dbDir, 'test.sqlite'),
    allowedOrigin: 'http://localhost:5173',
    rpOrigin: 'http://localhost:5173',
    rpId: 'localhost',
    mockWebauthn: true,
    sessionSecret: 'test-session-secret',
    ...overrides,
  });

  const server = createServer(app.handler);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    app,
    server,
    baseUrl,
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      app.close();
    },
  };
}

/**
 * @param {string} baseUrl
 * @param {string} path
 * @param {RequestInit} [options]
 */
export async function apiFetch(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Origin: 'http://localhost:5173',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    },
  });

  const text = await response.text();
  const body = text ? JSON.parse(text) : undefined;
  return { response, body };
}

/**
 * Build a mock authenticator response with valid clientDataJSON.
 *
 * @param {object} params
 * @param {string} params.challenge
 * @param {string} params.origin
 * @param {'webauthn.create'|'webauthn.get'} params.type
 * @param {string} [params.credentialId]
 */
export function mockCredential({ challenge, origin, type, credentialId = 'cred_mock_ada' }) {
  const clientDataJSON = base64urlEncode(
    Buffer.from(JSON.stringify({ type, challenge, origin }), 'utf8'),
  );

  return {
    id: credentialId,
    rawId: credentialId,
    type: 'public-key',
    response: {
      clientDataJSON,
      attestationObject: type === 'webauthn.create' ? 'bW9jaw' : undefined,
      authenticatorData: type === 'webauthn.get' ? 'bW9jaw' : undefined,
      signature: type === 'webauthn.get' ? 'bW9jaw' : undefined,
      publicKey: 'bW9jay1wdWJsaWMta2V5',
      transports: ['internal'],
    },
  };
}
