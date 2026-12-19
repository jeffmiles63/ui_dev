/**
 * Mock API process entrypoint.
 *
 * @module api/src/server
 */

import { createServer } from 'node:http';
import { createApp } from './app.js';

const app = await createApp();
const server = createServer(app.handler);

server.listen(app.config.port, app.config.host, () => {
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : app.config.port;
  console.log(`ui_dev mock API listening on http://${app.config.host}:${port}`);
  console.log(`CORS origin: ${app.config.allowedOrigin}`);
  console.log(`SQLite database: ${app.config.dbPath}`);
  if (app.config.mockWebauthn) {
    console.log('WebAuthn mode: mock verification (local development only)');
  }
});

function shutdown() {
  server.close(() => {
    app.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
