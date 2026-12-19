/**
 * Data-access helpers for users, projects, tasks, WebAuthn, and sessions.
 *
 * Handlers should go through this module instead of issuing SQL directly.
 *
 * @module api/src/db/repositories
 */

import { randomUUID } from 'node:crypto';
import { toPlain } from './index.js';

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function createRepositories(db) {
  return {
    users: createUserRepository(db),
    projects: createProjectRepository(db),
    tasks: createTaskRepository(db),
    credentials: createCredentialRepository(db),
    challenges: createChallengeRepository(db),
    sessions: createSessionRepository(db),
  };
}

/**
 * @param {Record<string, unknown>} row
 */
function mapUser(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * @param {Record<string, unknown>} row
 */
function mapProject(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    ownerId: row.owner_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * @param {Record<string, unknown>} row
 */
function mapTask(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    status: row.status,
    assigneeId: row.assignee_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * @param {Record<string, unknown>} row
 */
function mapCredential(row) {
  return {
    id: row.id,
    userId: row.user_id,
    publicKey: row.public_key,
    signCount: row.sign_count,
    transports: row.transports ? JSON.parse(row.transports) : [],
    createdAt: row.created_at,
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createUserRepository(db) {
  return {
    list() {
      return db.prepare('SELECT * FROM users ORDER BY display_name ASC').all().map(mapUser);
    },
    getById(id) {
      const row = toPlain(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
      return row ? mapUser(row) : undefined;
    },
    getByEmail(email) {
      const row = toPlain(db.prepare('SELECT * FROM users WHERE email = ?').get(email));
      return row ? mapUser(row) : undefined;
    },
    create({ email, displayName }) {
      const now = new Date().toISOString();
      const user = {
        id: `usr_${randomUUID()}`,
        email,
        displayName,
        createdAt: now,
        updatedAt: now,
      };
      db.prepare(`
        INSERT INTO users (id, email, display_name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(user.id, user.email, user.displayName, user.createdAt, user.updatedAt);
      return user;
    },
    update(id, { email, displayName }) {
      const current = this.getById(id);
      if (!current) {
        return undefined;
      }
      const next = {
        ...current,
        email: email ?? current.email,
        displayName: displayName ?? current.displayName,
        updatedAt: new Date().toISOString(),
      };
      db.prepare(`
        UPDATE users
        SET email = ?, display_name = ?, updated_at = ?
        WHERE id = ?
      `).run(next.email, next.displayName, next.updatedAt, id);
      return next;
    },
    delete(id) {
      const result = db.prepare('DELETE FROM users WHERE id = ?').run(id);
      return result.changes > 0;
    },
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createProjectRepository(db) {
  return {
    list() {
      return db.prepare('SELECT * FROM projects ORDER BY name ASC').all().map(mapProject);
    },
    getById(id) {
      const row = toPlain(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
      return row ? mapProject(row) : undefined;
    },
    create({ name, description, ownerId }) {
      const now = new Date().toISOString();
      const project = {
        id: `prj_${randomUUID()}`,
        name,
        description: description ?? '',
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      db.prepare(`
        INSERT INTO projects (id, name, description, owner_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        project.id,
        project.name,
        project.description,
        project.ownerId,
        project.createdAt,
        project.updatedAt,
      );
      return project;
    },
    update(id, { name, description, ownerId }) {
      const current = this.getById(id);
      if (!current) {
        return undefined;
      }
      const next = {
        ...current,
        name: name ?? current.name,
        description: description ?? current.description,
        ownerId: ownerId ?? current.ownerId,
        updatedAt: new Date().toISOString(),
      };
      db.prepare(`
        UPDATE projects
        SET name = ?, description = ?, owner_id = ?, updated_at = ?
        WHERE id = ?
      `).run(next.name, next.description, next.ownerId, next.updatedAt, id);
      return next;
    },
    delete(id) {
      const result = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      return result.changes > 0;
    },
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createTaskRepository(db) {
  return {
    list({ projectId } = {}) {
      if (projectId) {
        return db
          .prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at ASC')
          .all(projectId)
          .map(mapTask);
      }
      return db.prepare('SELECT * FROM tasks ORDER BY created_at ASC').all().map(mapTask);
    },
    getById(id) {
      const row = toPlain(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
      return row ? mapTask(row) : undefined;
    },
    create({ projectId, title, status, assigneeId }) {
      const now = new Date().toISOString();
      const task = {
        id: `tsk_${randomUUID()}`,
        projectId,
        title,
        status: status ?? 'todo',
        assigneeId: assigneeId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      db.prepare(`
        INSERT INTO tasks (id, project_id, title, status, assignee_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        task.id,
        task.projectId,
        task.title,
        task.status,
        task.assigneeId,
        task.createdAt,
        task.updatedAt,
      );
      return task;
    },
    update(id, { title, status, assigneeId, projectId }) {
      const current = this.getById(id);
      if (!current) {
        return undefined;
      }
      const next = {
        ...current,
        title: title ?? current.title,
        status: status ?? current.status,
        assigneeId: assigneeId === undefined ? current.assigneeId : assigneeId,
        projectId: projectId ?? current.projectId,
        updatedAt: new Date().toISOString(),
      };
      db.prepare(`
        UPDATE tasks
        SET project_id = ?, title = ?, status = ?, assignee_id = ?, updated_at = ?
        WHERE id = ?
      `).run(next.projectId, next.title, next.status, next.assigneeId, next.updatedAt, id);
      return next;
    },
    delete(id) {
      const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      return result.changes > 0;
    },
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createCredentialRepository(db) {
  return {
    listByUserId(userId) {
      return db
        .prepare('SELECT * FROM webauthn_credentials WHERE user_id = ? ORDER BY created_at ASC')
        .all(userId)
        .map(mapCredential);
    },
    getById(id) {
      const row = toPlain(db.prepare('SELECT * FROM webauthn_credentials WHERE id = ?').get(id));
      return row ? mapCredential(row) : undefined;
    },
    create({ id, userId, publicKey, signCount, transports }) {
      const credential = {
        id,
        userId,
        publicKey,
        signCount: signCount ?? 0,
        transports: transports ?? [],
        createdAt: new Date().toISOString(),
      };
      db.prepare(`
        INSERT INTO webauthn_credentials (id, user_id, public_key, sign_count, transports, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        credential.id,
        credential.userId,
        credential.publicKey,
        credential.signCount,
        JSON.stringify(credential.transports),
        credential.createdAt,
      );
      return credential;
    },
    updateSignCount(id, signCount) {
      db.prepare('UPDATE webauthn_credentials SET sign_count = ? WHERE id = ?').run(signCount, id);
    },
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createChallengeRepository(db) {
  return {
    create({ userId, challenge, ceremony, expiresAt }) {
      const record = {
        id: `chl_${randomUUID()}`,
        userId: userId ?? null,
        challenge,
        ceremony,
        expiresAt,
        consumedAt: null,
        createdAt: new Date().toISOString(),
      };
      db.prepare(`
        INSERT INTO webauthn_challenges
          (id, user_id, challenge, ceremony, expires_at, consumed_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.userId,
        record.challenge,
        record.ceremony,
        record.expiresAt,
        record.consumedAt,
        record.createdAt,
      );
      return record;
    },
    getByChallenge(challenge) {
      return toPlain(
        db.prepare('SELECT * FROM webauthn_challenges WHERE challenge = ?').get(challenge),
      );
    },
    consume(challenge) {
      const now = new Date().toISOString();
      const result = db.prepare(`
        UPDATE webauthn_challenges
        SET consumed_at = ?
        WHERE challenge = ? AND consumed_at IS NULL
      `).run(now, challenge);
      return result.changes > 0;
    },
    deleteExpired(nowIso = new Date().toISOString()) {
      db.prepare('DELETE FROM webauthn_challenges WHERE expires_at < ?').run(nowIso);
    },
  };
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createSessionRepository(db) {
  return {
    create({ userId, tokenHash, expiresAt }) {
      const session = {
        id: `ses_${randomUUID()}`,
        userId,
        tokenHash,
        expiresAt,
        createdAt: new Date().toISOString(),
      };
      db.prepare(`
        INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(session.id, session.userId, session.tokenHash, session.expiresAt, session.createdAt);
      return session;
    },
    getByTokenHash(tokenHash) {
      return toPlain(db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash));
    },
    deleteByTokenHash(tokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    },
  };
}
