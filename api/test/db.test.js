/**
 * Database bootstrap, seed, and repository checks.
 */

import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { closeDatabase, openDatabase } from '../src/db/index.js';
import { createRepositories } from '../src/db/repositories.js';
import { seedDataFields, seedDatabase } from '../src/db/seed.js';

describe('sqlite database', () => {
  it('migrates, seeds, and persists rows to a local file', () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), 'ui-dev-db-')), 'seed.sqlite');
    const db = openDatabase(dbPath);
    const repos = createRepositories(db);

    assert.equal(repos.users.list().length, 3);
    assert.equal(repos.users.getById('usr_ada').email, 'ada@example.com');
    assert.equal(repos.dataFields.list().length, seedDataFields.length);
    assert.equal(repos.dataFields.getByKey('email').dataType, 'email');
    assert.deepEqual(
      db.prepare('SELECT id FROM schema_migrations ORDER BY id').all().map((row) => row.id),
      ['001_initial_schema', '002_data_fields'],
    );

    const created = repos.users.create({
      email: 'margaret@example.com',
      displayName: 'Margaret Hamilton',
    });
    closeDatabase(db);

    const reopened = openDatabase(dbPath);
    const reopenedRepos = createRepositories(reopened);
    assert.equal(reopenedRepos.users.getById(created.id).email, 'margaret@example.com');
    closeDatabase(reopened);
  });

  it('can reset seed data without leaving extra users', () => {
    const db = openDatabase(':memory:');
    const repos = createRepositories(db);
    repos.users.create({ email: 'temp@example.com', displayName: 'Temp User' });
    seedDatabase(db);
    assert.equal(repos.users.list().length, 3);
    assert.equal(repos.users.getByEmail('temp@example.com'), undefined);
    assert.equal(repos.dataFields.list().length, seedDataFields.length);
    closeDatabase(db);
  });

  it('creates the data_fields table and stores typed field metadata', () => {
    const db = openDatabase(':memory:');
    const repos = createRepositories(db);

    const created = repos.dataFields.create({
      key: 'priority',
      label: 'Priority',
      description: 'Ticket priority',
      dataType: 'enum',
      group: 'workflow',
      sortOrder: 5,
      required: true,
      constraints: {
        options: [
          { value: 'low', label: 'Low' },
          { value: 'high', label: 'High' },
        ],
      },
      defaultValue: 'low',
      ui_metadata: {
        widget: 'select',
        visible: true,
        readOnly: false,
        width: 'half',
      },
    });

    const stored = repos.dataFields.getById(created.id);
    assert.equal(stored.key, 'priority');
    assert.equal(stored.dataType, 'enum');
    assert.equal(stored.required, true);
    assert.equal(stored.ui_metadata.widget, 'select');
    assert.equal(stored.constraints.options[1].value, 'high');

    const updated = repos.dataFields.update(created.id, {
      ...stored,
      label: 'Ticket priority',
      sortOrder: 1,
    });
    assert.equal(updated.label, 'Ticket priority');
    assert.equal(repos.dataFields.getByGroup('workflow')[0].sortOrder, 1);
    assert.equal(repos.dataFields.getByGroup('workflow')[0].key, 'priority');

    assert.equal(repos.dataFields.delete(created.id), true);
    assert.equal(repos.dataFields.getById(created.id), undefined);
    closeDatabase(db);
  });

  it('upgrades an earlier schema by adding data_fields', () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), 'ui-dev-db-upgrade-')), 'legacy.sqlite');
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO schema_migrations (id, applied_at)
      VALUES ('001_initial_schema', '2026-01-15T12:00:00.000Z');
      INSERT INTO users (id, email, display_name, created_at, updated_at)
      VALUES ('usr_ada', 'ada@example.com', 'Ada Lovelace', '2026-01-15T12:00:00.000Z', '2026-01-15T12:00:00.000Z');
    `);
    legacy.close();

    const db = openDatabase(dbPath);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'data_fields'")
      .get();
    assert.equal(tables.name, 'data_fields');
    assert.equal(
      db.prepare('SELECT id FROM schema_migrations WHERE id = ?').get('002_data_fields').id,
      '002_data_fields',
    );

    const repos = createRepositories(db);
    assert.equal(repos.users.getById('usr_ada').email, 'ada@example.com');
    assert.equal(repos.dataFields.list().length, seedDataFields.length);
    closeDatabase(db);
  });
});
