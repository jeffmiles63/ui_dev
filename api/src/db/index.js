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
const MIGRATION_IDS = ['001_initial_schema', '002_data_fields', '003_ui_metadata_json'];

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
  renameUiJsonColumn(db);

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
 * Rename the earlier `ui_json` column when a local database was created from
 * the first `data_fields` schema.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
function renameUiJsonColumn(db) {
  const columns = db.prepare('PRAGMA table_info(data_fields)').all();
  const names = new Set(columns.map((column) => column.name));
  if (names.has('ui_json') && !names.has('ui_metadata_json')) {
    db.exec('ALTER TABLE data_fields RENAME COLUMN ui_json TO ui_metadata_json');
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
