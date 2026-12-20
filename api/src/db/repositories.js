/**
 * Data-access helpers for users, data fields, WebAuthn, and sessions.
 *
 * Handlers should go through this module instead of issuing SQL directly.
 * Add repositories here when new application tables are designed.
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
    dataFields: createDataFieldRepository(db),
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
 * @param {Record<string, unknown>} row
 */
function mapDataField(row) {
  return {
    id: row.id,
    key: row.field_key,
    label: row.label,
    description: row.description,
    dataType: row.data_type,
    group: row.group_name,
    sortOrder: row.sort_order,
    required: Boolean(row.required),
    constraints: JSON.parse(row.constraints_json),
    defaultValue: row.default_value_json == null ? null : JSON.parse(row.default_value_json),
    ui_metadata: JSON.parse(row.ui_metadata_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Escape `%`, `_`, and `\` so list search treats them as literal characters.
 *
 * @param {string} value
 * @returns {string}
 */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createDataFieldRepository(db) {
  return {
    /**
     * @param {{ group?: string, dataType?: string, key?: string, q?: string }} [filters]
     */
    list(filters = {}) {
      if (filters.group && !filters.dataType && !filters.key && !filters.q) {
        return this.getByGroup(filters.group);
      }

      const clauses = [];
      const params = [];

      if (filters.group) {
        clauses.push('group_name = ?');
        params.push(filters.group);
      }
      if (filters.dataType) {
        clauses.push('data_type = ?');
        params.push(filters.dataType);
      }
      if (filters.key) {
        clauses.push('field_key = ?');
        params.push(filters.key);
      }
      if (filters.q) {
        clauses.push(
          "(field_key LIKE ? ESCAPE '\\' OR label LIKE ? ESCAPE '\\' OR IFNULL(description, '') LIKE ? ESCAPE '\\')",
        );
        const like = `%${escapeLike(filters.q)}%`;
        params.push(like, like, like);
      }

      const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      return db
        .prepare(`
          SELECT * FROM data_fields
          ${where}
          ORDER BY COALESCE(group_name, ''), sort_order ASC, field_key ASC
        `)
        .all(...params)
        .map(mapDataField);
    },
    getById(id) {
      const row = toPlain(db.prepare('SELECT * FROM data_fields WHERE id = ?').get(id));
      return row ? mapDataField(row) : undefined;
    },
    getByKey(key) {
      const row = toPlain(db.prepare('SELECT * FROM data_fields WHERE field_key = ?').get(key));
      return row ? mapDataField(row) : undefined;
    },
    /**
     * Return fields in one group, ordered for form rendering.
     *
     * @param {string} group
     */
    getByGroup(group) {
      return db
        .prepare(`
          SELECT * FROM data_fields
          WHERE group_name = ?
          ORDER BY sort_order ASC, field_key ASC
        `)
        .all(group)
        .map(mapDataField);
    },
    create(input) {
      const now = new Date().toISOString();
      const field = {
        id: `fld_${randomUUID()}`,
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      db.prepare(`
        INSERT INTO data_fields (
          id, field_key, label, description, data_type, group_name, sort_order,
          required, constraints_json, default_value_json, ui_metadata_json, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        field.id,
        field.key,
        field.label,
        field.description,
        field.dataType,
        field.group,
        field.sortOrder,
        field.required ? 1 : 0,
        JSON.stringify(field.constraints),
        field.defaultValue === null ? null : JSON.stringify(field.defaultValue),
        JSON.stringify(field.ui_metadata),
        field.createdAt,
        field.updatedAt,
      );
      return field;
    },
    update(id, input) {
      const current = this.getById(id);
      if (!current) {
        return undefined;
      }
      const next = {
        ...current,
        ...input,
        updatedAt: new Date().toISOString(),
      };
      db.prepare(`
        UPDATE data_fields
        SET field_key = ?, label = ?, description = ?, data_type = ?, group_name = ?,
            sort_order = ?, required = ?, constraints_json = ?, default_value_json = ?,
            ui_metadata_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        next.key,
        next.label,
        next.description,
        next.dataType,
        next.group,
        next.sortOrder,
        next.required ? 1 : 0,
        JSON.stringify(next.constraints),
        next.defaultValue === null ? null : JSON.stringify(next.defaultValue),
        JSON.stringify(next.ui_metadata),
        next.updatedAt,
        id,
      );
      return next;
    },
    delete(id) {
      const result = db.prepare('DELETE FROM data_fields WHERE id = ?').run(id);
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
