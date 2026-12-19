/**
 * Database bootstrap, seed, and repository checks.
 */

import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { closeDatabase, openDatabase } from '../src/db/index.js';
import { createRepositories } from '../src/db/repositories.js';
import { seedDatabase } from '../src/db/seed.js';

describe('sqlite database', () => {
  it('migrates, seeds, and persists rows to a local file', () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), 'ui-dev-db-')), 'seed.sqlite');
    const db = openDatabase(dbPath);
    const repos = createRepositories(db);

    assert.equal(repos.users.list().length, 3);
    assert.equal(repos.projects.getById('prj_sandbox').ownerId, 'usr_ada');
    assert.equal(repos.tasks.list({ projectId: 'prj_docs' }).length, 1);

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
    closeDatabase(db);
  });
});
