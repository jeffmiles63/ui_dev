/**
 * SQLite database bootstrap for the mock API.
 *
 * Uses Node's built-in `node:sqlite` module. Runtime files under `api/data/`
 * are local artifacts and must stay out of git.
 *
 * @module api/src/db
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { seedIfEmpty } from './seed.js';

const SCHEMA_PATH = resolve(dirname(fileURLToPath(import.meta.url)), 'schema.sql');
const MIGRATION_IDS = ['001_initial_schema', '002_data_fields'];

/**
 * Convert a SQLite row into a plain object.
 *
 * @template {Record<string, unknown>} T
 * @param {T|undefined} row
 * @returns {T|undefined}
 */
export function toPlain(row) {
  return row ? { ...row } : undefined;
}

/**
 * Open the SQLite database, apply schema, and seed starter rows when empty.
 *
 * @param {string} dbPath Filesystem path or `:memory:`.
 * @param {{ seed?: boolean }} [options]
 * @returns {import('node:sqlite').DatabaseSync}
 */
export function openDatabase(dbPath, options = {}) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db);

  if (options.seed !== false) {
    seedIfEmpty(db);
  }

  return db;
}

/**
 * Apply the current schema and record any missing migration ids.
 *
 * `schema.sql` uses `IF NOT EXISTS`, so existing local databases pick up new
 * tables such as `data_fields` without a wipe. Each applied id is stored in
 * `schema_migrations`.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function migrate(db) {
  const schema = readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schema);

  const select = db.prepare('SELECT id FROM schema_migrations WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)',
  );
  const appliedAt = new Date().toISOString();

  for (const migrationId of MIGRATION_IDS) {
    if (!select.get(migrationId)) {
      insert.run(migrationId, appliedAt);
    }
  }
}

/**
 * Close a database handle if it is still open.
 *
 * @param {import('node:sqlite').DatabaseSync|undefined} db
 */
export function closeDatabase(db) {
  if (db) {
    db.close();
  }
}
