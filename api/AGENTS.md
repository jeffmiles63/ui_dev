# api/AGENTS.md

Instructions for an API developer agent working inside `api/`.

## Scope and architecture

`api/` is the local backend development structure for UI prototypes in this repository. It serves JSON over HTTP, opens a SQLite database, and acts as a development WebAuthn Relying Party for `src/auth/passkey.js`. The schema covers users, auth, and a `data_fields` catalog that stores each field's data type plus UI rendering metadata.

The UI sandbox expects this process at `VITE_API_BASE_URL=http://localhost:3000` and origin `http://localhost:5173`.

```text
api/
├── AGENTS.md              # API agent instructions (this file)
├── .env.example           # Server-side config placeholders
├── data/                  # Runtime SQLite files (untracked except .gitkeep)
├── src/
│   ├── server.js          # Process entrypoint
│   ├── app.js             # CORS, routing, JSON errors
│   ├── config.js          # Loads api/.env and environment variables
│   ├── http.js            # Request parsing and error helpers
│   ├── reset.js           # Recreate the local database and seed data
│   ├── data-fields.js     # Data type, constraint, and UI metadata validation
│   ├── webauthn.js        # Challenge, encoding, and clientData helpers
│   ├── db/
│   │   ├── index.js       # Open SQLite, migrate, seed
│   │   ├── schema.sql     # Tables and indexes
│   │   ├── seed.js        # Starter users and data fields
│   │   └── repositories.js
│   └── handlers/          # Health, user CRUD, data field CRUD, and WebAuthn routes
└── test/                  # node:test coverage for DB and HTTP
```

- Keep browser ceremony helpers in `src/auth/`. This directory owns challenge generation, credential storage, mock verification, and sessions.
- Use Node.js because this repository is already JavaScript, the passkey helper is checked with `node --check`, and Node 22 provides built-in `node:http`, `node:sqlite`, `node:crypto`, and `node:test` with no package install.
- Prefer those Node built-ins. Add a dependency only when a task explicitly needs one.
- Handlers call repositories. Repositories own SQL. Do not scatter queries through route matching.

Start the server from the repository root:

```bash
node api/src/server.js
```

Reset local data:

```bash
node api/src/reset.js
```

## Database conventions

- Engine: SQLite via `node:sqlite` (`DatabaseSync`). Node 22+ is required.
- Schema lives in `api/src/db/schema.sql`. Apply it through `migrate()` in `api/src/db/index.js`. When the schema changes, add a new migration id and keep existing local files upgradeable.
- Seed data lives in `api/src/db/seed.js`. Empty databases are seeded on startup. Use `node api/src/reset.js` to wipe and restore the starter rows.
- Tables: `users`, auth tables `webauthn_credentials`, `webauthn_challenges`, and `sessions`, plus `data_fields` for UI prototype field catalogs.
- `data_fields` stores `field_key`, `label`, optional `description`, `data_type`, grouping/order (`group_name`, `sort_order`), `required`, JSON `constraints_json` (min/max, pattern, enum options, and similar), optional JSON `default_value_json`, and JSON `ui_metadata_json` rendering hints such as widget, placeholder, help text, width, and option labels.
- Supported `data_type` values: `string`, `number`, `integer`, `boolean`, `date`, `datetime`, `email`, `url`, `enum`, `json`, and `array`.
- If a local SQLite file was created from an earlier schema, startup applies `002_data_fields` and creates `data_fields`. Migration `003_ui_metadata_json` renames the earlier `ui_json` column to `ui_metadata_json`. Run `node api/src/reset.js` to wipe and restore the starter rows.
- Runtime files such as `api/data/*.sqlite`, `api/data/*.db`, and WAL/SHM companions stay untracked. Commit schema, seed, and repositories only.
- Map rows to camelCase JSON in repositories (`displayName`, `ownerId`, `createdAt`). Keep SQL column names snake_case. The data field UI payload uses `ui_metadata`.
- Enable `PRAGMA foreign_keys = ON` on every connection.

## API design conventions

Use RESTful routes and JSON bodies.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness plus database check |
| `GET/POST` | `/users` | List or create users |
| `GET/PATCH/DELETE` | `/users/:id` | Read, update, or delete a user |
| `GET/POST` | `/data-fields` | List or create data field definitions |
| `GET` | `/data-fields/groups/:group` | List data fields in one group |
| `GET/PATCH/DELETE` | `/data-fields/:id` | Read, update, or delete a data field |
| `POST` | `/webauthn/register/options` | Issue registration options and a challenge |
| `POST` | `/webauthn/register/verify` | Verify a registration response and store the credential |
| `POST` | `/webauthn/login/options` | Issue authentication options and a challenge |
| `POST` | `/webauthn/login/verify` | Verify an assertion and create a session |
| `GET/DELETE` | `/webauthn/session` | Read or clear the mock session cookie |

Response shapes:

- Success with a payload: `{ "data": ... }`
- Empty success: HTTP `204` with no body
- Error: `{ "error": { "code": "NOT_FOUND", "message": "..." } }`

Status codes: `200` read/update, `201` create, `204` delete, `400` validation or WebAuthn client errors, `401` unauthenticated, `404` missing route or record, `409` conflict, `413` oversized body, `500` unexpected failure, `501` production WebAuthn verification requested but not implemented.

Validate input in handlers before writing. Reject invalid emails and missing records. Add the same pattern when new resources are introduced.

`GET /data-fields` accepts optional query filters `group`, `dataType`, `key`, and `q` (search over key, label, and description). Results are ordered by group, `sortOrder`, then key. `GET /data-fields/groups/:group` calls `repos.dataFields.getByGroup(group)` and returns that group's fields ordered by `sortOrder`, then key. Create and update payloads use JSON keys such as `dataType`, `sortOrder`, `defaultValue`, and `ui_metadata`, and must pass the validators in `api/src/data-fields.js`. Duplicate field keys return `409`.

CORS: allow `ALLOWED_ORIGIN` (default `http://localhost:5173`), allow credentials, and answer `OPTIONS` preflight. Keep `Access-Control-Allow-Origin` aligned with `RP_ORIGIN` and the UI `VITE_RP_ORIGIN`.

## Security and WebAuthn Relying Party rules

- Keep `api/.env`, `SESSION_SECRET`, and any future RP private material out of git and out of `VITE_*` files.
- Generate challenges with `crypto.randomBytes` (CSPRNG). Store them server-side, bind them to the ceremony and user when known, expire them with `CHALLENGE_TTL_MS`, and consume them once.
- The UI must use the challenge this RP issued. Do not accept a client-invented challenge.
- Check `clientDataJSON` `type`, `challenge`, and `origin` against the stored ceremony and `RP_ORIGIN`. `RP_ID` is the registrable domain (`localhost` in development), with no scheme or port.
- Store credential IDs and public keys only. Never persist authenticator private keys.
- Do not treat a successful browser ceremony as authentication. Create a session only after server-side verification succeeds.
- `MOCK_WEBAUTHN=true` is a local development shortcut: this mock checks challenge, origin, expiry, single use, and credential ownership, then skips attestation and assertion signature cryptography. Document that shortcut in code comments and responses (`"mock": true`).
- Production RPs must set `MOCK_WEBAUTHN=false` and verify signatures, RP ID hash, flags, and sign counts with a vetted WebAuthn library. This mock currently returns `501` in that mode rather than pretending verification happened.
- Prefer `userVerification: 'required'` in issued options, matching the root README.
- Do not log raw authenticator data, session tokens, or secrets.

Copy server config locally with:

```bash
cp api/.env.example api/.env
```

Keep these aligned with the root `.env.example`:

| API variable | UI variable |
| --- | --- |
| `PORT=3000` | `VITE_API_BASE_URL=http://localhost:3000` |
| `RP_ID` | `VITE_RP_ID` |
| `RP_NAME` | `VITE_RP_NAME` |
| `RP_ORIGIN` / `ALLOWED_ORIGIN` | `VITE_RP_ORIGIN` |

## Verification

GitHub Actions runs these API checks on every pull request targeting `main` and on every push to `main`. Before committing API changes:

1. Syntax-check changed JavaScript files, for example:

   ```bash
   node --check api/src/server.js
   node --check api/src/app.js
   node --check src/auth/passkey.js
   ```

2. Run the automated API and database tests:

   ```bash
   node --test api/test/*.test.js
   ```

3. Start the server and confirm `GET /health`:

   ```bash
   node api/src/server.js
   curl -sS http://127.0.0.1:3000/health
   ```

4. Confirm `git status` does not include `api/.env`, `api/data/*.sqlite*`, or other runtime database files.

Browser passkey ceremonies still need a secure context and this RP running. Automated tests cover the mock challenge/verify path; they do not replace an end-to-end authenticator check.
