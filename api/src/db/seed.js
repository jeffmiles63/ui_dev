/**
 * Deterministic seed users for local UI prototypes.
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
 * Replace starter tables with the seed users.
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
      DELETE FROM users;
    `);

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, display_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const user of seedUsers) {
      insertUser.run(user.id, user.email, user.displayName, SEED_TIMESTAMP, SEED_TIMESTAMP);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
