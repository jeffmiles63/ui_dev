/**
 * Deterministic seed data for local UI prototypes.
 *
 * @module api/src/db/seed
 */

export const SEED_TIMESTAMP = '2026-01-15T12:00:00.000Z';

export const seedUsers = [
  {
    id: 'usr_ada',
    email: 'ada@example.com',
    displayName: 'Ada Lovelace',
  },
  {
    id: 'usr_alan',
    email: 'alan@example.com',
    displayName: 'Alan Turing',
  },
  {
    id: 'usr_grace',
    email: 'grace@example.com',
    displayName: 'Grace Hopper',
  },
];

export const seedProjects = [
  {
    id: 'prj_sandbox',
    name: 'UI sandbox',
    description: 'Prototype layouts and passkey sign-in against the mock API.',
    ownerId: 'usr_ada',
  },
  {
    id: 'prj_docs',
    name: 'API docs',
    description: 'Document REST and WebAuthn endpoints for frontend agents.',
    ownerId: 'usr_grace',
  },
];

export const seedTasks = [
  {
    id: 'tsk_layout',
    projectId: 'prj_sandbox',
    title: 'Sketch the project list layout',
    status: 'in_progress',
    assigneeId: 'usr_ada',
  },
  {
    id: 'tsk_passkey',
    projectId: 'prj_sandbox',
    title: 'Wire passkey registration to the mock RP',
    status: 'todo',
    assigneeId: 'usr_alan',
  },
  {
    id: 'tsk_health',
    projectId: 'prj_docs',
    title: 'Document GET /health',
    status: 'done',
    assigneeId: 'usr_grace',
  },
];

/**
 * Insert seed rows when the users table is empty.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {boolean} `true` when seed data was written.
 */
export function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row.count > 0) {
    return false;
  }

  seedDatabase(db);
  return true;
}

/**
 * Replace application tables with the starter seed data.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function seedDatabase(db) {
  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM sessions;
      DELETE FROM webauthn_challenges;
      DELETE FROM webauthn_credentials;
      DELETE FROM tasks;
      DELETE FROM projects;
      DELETE FROM users;
    `);

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, display_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const user of seedUsers) {
      insertUser.run(user.id, user.email, user.displayName, SEED_TIMESTAMP, SEED_TIMESTAMP);
    }

    const insertProject = db.prepare(`
      INSERT INTO projects (id, name, description, owner_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const project of seedProjects) {
      insertProject.run(
        project.id,
        project.name,
        project.description,
        project.ownerId,
        SEED_TIMESTAMP,
        SEED_TIMESTAMP,
      );
    }

    const insertTask = db.prepare(`
      INSERT INTO tasks (id, project_id, title, status, assignee_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const task of seedTasks) {
      insertTask.run(
        task.id,
        task.projectId,
        task.title,
        task.status,
        task.assigneeId,
        SEED_TIMESTAMP,
        SEED_TIMESTAMP,
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
