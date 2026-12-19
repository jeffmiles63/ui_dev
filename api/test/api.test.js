/**
 * Automated checks for health, CRUD, SQLite persistence, and the mock
 * WebAuthn challenge/verify flow.
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { apiFetch, mockCredential, startTestServer } from './helpers.js';

describe('mock API', () => {
  /** @type {Awaited<ReturnType<typeof startTestServer>>} */
  let harness;

  before(async () => {
    harness = await startTestServer();
  });

  after(async () => {
    await harness.close();
  });

  it('returns health and CORS headers for the UI origin', async () => {
    const { response, body } = await apiFetch(harness.baseUrl, '/health');
    assert.equal(response.status, 200);
    assert.equal(body.data.status, 'ok');
    assert.equal(body.data.database, 'ok');
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  });

  it('answers CORS preflight requests', async () => {
    const response = await fetch(`${harness.baseUrl}/users`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });

  it('lists seeded users, projects, and tasks', async () => {
    const users = await apiFetch(harness.baseUrl, '/users');
    const projects = await apiFetch(harness.baseUrl, '/projects');
    const tasks = await apiFetch(harness.baseUrl, '/tasks?projectId=prj_sandbox');

    assert.equal(users.response.status, 200);
    assert.equal(users.body.data.length, 3);
    assert.equal(projects.body.data.length, 2);
    assert.equal(tasks.body.data.length, 2);
    assert.equal(users.body.data[0].displayName !== undefined, true);
  });

  it('creates, reads, updates, and deletes a user', async () => {
    const created = await apiFetch(harness.baseUrl, '/users', {
      method: 'POST',
      body: JSON.stringify({
        email: 'katherine@example.com',
        displayName: 'Katherine Johnson',
      }),
    });
    assert.equal(created.response.status, 201);
    const userId = created.body.data.id;

    const fetched = await apiFetch(harness.baseUrl, `/users/${userId}`);
    assert.equal(fetched.body.data.email, 'katherine@example.com');

    const updated = await apiFetch(harness.baseUrl, `/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ displayName: 'Katherine Goble Johnson' }),
    });
    assert.equal(updated.body.data.displayName, 'Katherine Goble Johnson');

    const deleted = await apiFetch(harness.baseUrl, `/users/${userId}`, { method: 'DELETE' });
    assert.equal(deleted.response.status, 204);

    const missing = await apiFetch(harness.baseUrl, `/users/${userId}`);
    assert.equal(missing.response.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
  });

  it('creates, updates, and deletes projects and tasks', async () => {
    const project = await apiFetch(harness.baseUrl, '/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Prototype board',
        description: 'Temporary project',
        ownerId: 'usr_ada',
      }),
    });
    assert.equal(project.response.status, 201);

    const task = await apiFetch(harness.baseUrl, '/tasks', {
      method: 'POST',
      body: JSON.stringify({
        projectId: project.body.data.id,
        title: 'Add empty state',
        assigneeId: 'usr_alan',
      }),
    });
    assert.equal(task.response.status, 201);
    assert.equal(task.body.data.status, 'todo');

    const updated = await apiFetch(harness.baseUrl, `/tasks/${task.body.data.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(updated.body.data.status, 'done');

    const deletedTask = await apiFetch(harness.baseUrl, `/tasks/${task.body.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(deletedTask.response.status, 204);

    const deletedProject = await apiFetch(harness.baseUrl, `/projects/${project.body.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(deletedProject.response.status, 204);
  });

  it('returns JSON validation errors', async () => {
    const invalid = await apiFetch(harness.baseUrl, '/users', {
      method: 'POST',
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  });

  it('registers and authenticates a mock passkey', async () => {
    const options = await apiFetch(harness.baseUrl, '/webauthn/register/options', {
      method: 'POST',
      body: JSON.stringify({ userId: 'usr_ada' }),
    });
    assert.equal(options.response.status, 200);
    assert.equal(typeof options.body.challenge, 'string');
    assert.equal(options.body.rp.id, 'localhost');
    assert.equal(options.body.user.name, 'ada@example.com');

    const registration = mockCredential({
      challenge: options.body.challenge,
      origin: 'http://localhost:5173',
      type: 'webauthn.create',
    });

    const verified = await apiFetch(harness.baseUrl, '/webauthn/register/verify', {
      method: 'POST',
      body: JSON.stringify(registration),
    });
    assert.equal(verified.response.status, 200);
    assert.equal(verified.body.data.verified, true);
    assert.equal(verified.body.data.mock, true);
    const cookie = verified.response.headers.get('set-cookie');
    assert.match(cookie, /uid_session=/);

    const reused = await apiFetch(harness.baseUrl, '/webauthn/register/verify', {
      method: 'POST',
      body: JSON.stringify(registration),
    });
    assert.equal(reused.response.status, 400);
    assert.equal(reused.body.error.code, 'WEBAUTHN_CHALLENGE_CONSUMED');

    const loginOptions = await apiFetch(harness.baseUrl, '/webauthn/login/options', {
      method: 'POST',
      body: JSON.stringify({ userId: 'usr_ada' }),
    });
    assert.equal(loginOptions.response.status, 200);
    assert.equal(loginOptions.body.rpId, 'localhost');
    assert.equal(loginOptions.body.allowCredentials[0].id, 'cred_mock_ada');

    const assertion = mockCredential({
      challenge: loginOptions.body.challenge,
      origin: 'http://localhost:5173',
      type: 'webauthn.get',
    });
    const loggedIn = await apiFetch(harness.baseUrl, '/webauthn/login/verify', {
      method: 'POST',
      body: JSON.stringify(assertion),
    });
    assert.equal(loggedIn.response.status, 200);
    assert.equal(loggedIn.body.data.userId, 'usr_ada');

    const sessionCookie = loggedIn.response.headers.get('set-cookie').split(';')[0];
    const session = await apiFetch(harness.baseUrl, '/webauthn/session', {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(session.response.status, 200);
    assert.equal(session.body.data.id, 'usr_ada');
  });

  it('rejects a passkey response with the wrong origin', async () => {
    const options = await apiFetch(harness.baseUrl, '/webauthn/register/options', {
      method: 'POST',
      body: JSON.stringify({ userId: 'usr_alan' }),
    });
    const registration = mockCredential({
      challenge: options.body.challenge,
      origin: 'http://evil.example',
      type: 'webauthn.create',
      credentialId: 'cred_mock_alan',
    });
    const verified = await apiFetch(harness.baseUrl, '/webauthn/register/verify', {
      method: 'POST',
      body: JSON.stringify(registration),
    });
    assert.equal(verified.response.status, 400);
    assert.equal(verified.body.error.code, 'WEBAUTHN_ORIGIN_MISMATCH');
  });
});
