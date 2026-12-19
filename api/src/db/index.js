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
const MIGRATION_ID = '001_initial_schema';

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
 * Apply the current schema and record the migration id.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function migrate(db) {
  const schema = readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schema);

  const existing = db
    .prepare('SELECT id FROM schema_migrations WHERE id = ?')
    .get(MIGRATION_ID);

  if (!existing) {
    db.prepare(
      'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)',
    ).run(MIGRATION_ID, new Date().toISOString());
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
