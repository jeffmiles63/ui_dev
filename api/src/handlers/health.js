/**
 * Health check handler.
 *
 * @module api/src/handlers/health
 */

/**
 * @param {object} context
 * @param {import('node:sqlite').DatabaseSync} context.db
 * @returns {{ status: number, body: object }}
 */
export function getHealth({ db }) {
  db.prepare('SELECT 1 AS ok').get();
  return {
    status: 200,
    body: {
      data: {
        status: 'ok',
        service: 'ui_dev-mock-api',
        database: 'ok',
      },
    },
  };
}
