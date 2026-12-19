/**
 * Recreate the local SQLite database and restore seed data.
 *
 * Usage: `node api/src/reset.js`
 *
 * @module api/src/reset
 */

import { existsSync, unlinkSync } from 'node:fs';
import { loadConfig } from './config.js';
import { closeDatabase, openDatabase } from './db/index.js';
import { seedDatabase } from './db/seed.js';

const config = loadConfig();

if (config.dbPath !== ':memory:') {
  for (const suffix of ['', '-wal', '-shm']) {
    const filePath = `${config.dbPath}${suffix}`;
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  }
}

const db = openDatabase(config.dbPath, { seed: false });
seedDatabase(db);
closeDatabase(db);

console.log(`Reset mock database at ${config.dbPath}`);
