# AGENTS.md

Instructions for coding agents working in `jeffmiles63/ui_dev`.

## Project overview

`ui_dev` is a small UI development sandbox for frontend application prototypes, components, and browser authentication flows. The tree includes static files, a zero-dependency WebAuthn/passkey helper, data-field widgets driven by the mock API catalog, and a local mock API in `api/` with SQLite for end-to-end prototypes. There is no frontend `package.json` or bundler yet. Widget and helper checks use Node.js built-ins and `node:test`, matching the Node 22 runtime.

This repository splits work between the **browser client** in `src/` and the **backend Relying Party (RP)** in `api/`. Passkey registration and sign-in still need that RP to issue challenges, verify authenticator responses, and store public keys. `README.md` documents the ceremony flow, local env setup, and helper API. API agents should follow [api/AGENTS.md](api/AGENTS.md).

## Layout

```text
ui_dev/
├── .github/
│   └── workflows/
│       └── ci.yml        # Automated checks on pull requests and pushes to main
├── AGENTS.md             # Agent instructions (this file)
├── .env.example          # Frontend/UI environment placeholders
├── .gitignore
├── LICENSE               # MIT
├── README.md
├── api/                  # Mock backend and local database
│   ├── AGENTS.md         # Instructions for API developer agents
│   ├── .env.example      # Server-side config placeholders
│   ├── data/             # Runtime SQLite files (untracked)
│   ├── src/              # HTTP server, routes, database, WebAuthn RP
│   └── test/             # API and database tests
└── src/
    ├── auth/
    │   ├── passkey.js    # Browser WebAuthn/passkey helper
    │   └── passkey.test.js
    ├── widgets/          # Data-field widget registry, renderer, and tests
    └── pages/            # Interactive widget prototype page
```

### Responsibility split

- **Frontend / UI agents** work in `src/`, root `.env.example`, and UI docs. They fetch from `VITE_API_BASE_URL`, call `src/auth/passkey.js`, render `data_fields` records with `src/widgets/`, and keep ceremony helpers in `src/auth/`. They do not generate WebAuthn challenges, store credentials, or mint sessions.
- **API developer agents** work in `api/` and follow `api/AGENTS.md`. They own HTTP routes, SQLite schema/seed/repositories, CORS, server-side env, challenge issuance, mock credential storage, and session cookies.
- Shared contract: UI origin `http://localhost:5173`, API `http://localhost:3000`, RP ID `localhost`, and the `/webauthn/register/*` plus `/webauthn/login/*` routes documented in `README.md`.

### Adding UI prototypes

- Put shared browser code under `src/`. Keep WebAuthn ceremony helpers in `src/auth/`. Keep data-field widgets, the widget registry, and the field renderer in `src/widgets/`.
- Add new pages and components under `src/` as the sandbox grows, for example `src/pages/` and `src/components/`. The widget prototype lives at `src/pages/widgets.html`.
- Keep static assets next to the pages that use them, or under `public/` or `src/assets/` after a bundler is introduced.
- Add Vite, Next.js, or another bundler only when a task needs it. When you do, add the usual project files (`package.json`, lockfile, config) and update this file, `README.md`, and `.gitignore` as needed.
- Keep RP verification, challenge generation, session minting, and credential storage on the backend in `api/`.

## Coding and architecture

- Keep code readable and small. Prefer vanilla JavaScript and browser APIs on the client, and Node built-ins on the server.
- Stay zero-dependency where practical. Add a framework, bundler, or library only when the task intentionally needs it.
- Match `src/auth/passkey.js`: ES modules, named exports, and JSDoc on public functions and non-obvious helpers.
- Document parameters, return values, and thrown errors for exported APIs.
- Treat `src/auth/passkey.js` as a transport adapter around `navigator.credentials.create()` and `navigator.credentials.get()`. The helper may decode RP JSON, run the browser ceremony, and serialize the credential. Challenge generation, attestation/assertion verification, session minting, and credential storage belong on the RP in `api/`.
- UI code should fetch WebAuthn options from the RP (`VITE_API_BASE_URL`), call `registerPasskey()` or `authenticateWithPasskey()`, then `POST` the result back to the RP. The helper does not talk to the network.
- Serve passkey flows in a secure context: HTTPS in deployed environments, or `http://localhost` during local development.
- Start the mock API with `node api/src/server.js`. Reset local SQLite data with `node api/src/reset.js`.
- Render catalog fields with `resolveField()`, `renderField()`, and `renderFields()` from `src/widgets/`. Map each record to `ui_metadata.widget`, or to the default widget for its `dataType`. Apply label, description, required, defaultValue, constraints, and UI hints such as placeholder, help text, readOnly, hidden/visible, width, option labels, and unit/prefix/suffix.
- Serve the widget prototype with `node src/pages/serve.js` (port 5173) while the mock API is running, then open `http://localhost:5173/src/pages/widgets.html`.

## Security and environment

- Never commit `.env`, `.env.local`, `.env.*.local`, `api/.env`, or real secrets. `.gitignore` already excludes those files. Track `.env.example` and `api/.env.example` only.
- Copy placeholders locally with `cp .env.example .env.local` and `cp api/.env.example api/.env`.
- When you add a frontend environment variable, use the `VITE_` prefix and add a placeholder plus a short comment to `.env.example`. Current variables:
  - `VITE_API_BASE_URL` — backend RP / API base URL
  - `VITE_RP_ID` — Relying Party ID (registrable domain, no scheme or port)
  - `VITE_RP_NAME` — human-readable RP name
  - `VITE_RP_ORIGIN` — exact UI origin, including scheme and port
- Server-side variables live in `api/.env.example` (`PORT`, `ALLOWED_ORIGIN`, `DB_PATH`, `RP_ID`, `RP_NAME`, `RP_ORIGIN`, `SESSION_SECRET`, `MOCK_WEBAUTHN`). Keep them aligned with the `VITE_*` placeholders.
- Treat every `VITE_*` value as public. Bundlers inline these into the client bundle. Keep API keys, session secrets, RP private material, and signing keys on the server.
- Generate WebAuthn challenges on the backend RP with a CSPRNG, bind them to the session, expire them quickly, and consume them once. The UI and `src/auth/passkey.js` must use the challenge the RP issued.
- Verify origin, RP ID, challenge, signature, and credential ownership on the RP. A successful browser ceremony is not authentication.
- The mock API's `MOCK_WEBAUTHN=true` mode skips authenticator signature cryptography for local prototypes. Production RPs must perform full WebAuthn verification.
- Do not log raw authenticator data, credential private material, or session tokens.
- Keep runtime SQLite files (`api/data/*.db`, `api/data/*.sqlite*`) out of git.

## Verification

GitHub Actions runs `.github/workflows/ci.yml` on every pull request targeting `main` and on every push to `main`. Keep those checks passing. Before committing, run the same commands locally:

1. Syntax-check every changed JavaScript file. For the passkey helper:

   ```bash
   node --check src/auth/passkey.js
   ```

2. If you change `src/auth/passkey.js`, also run the helper tests. They cover the pure helpers that do not need a browser, especially `base64urlEncode()` / `base64urlDecode()` round-trips (empty input, `ArrayBuffer`, typed-array views, and standard base64 decode):

   ```bash
   node --test src/auth/passkey.test.js
   ```

3. If you change `src/widgets/` or the widget prototype, run the widget tests. They check parity with `WIDGETS_BY_TYPE`, metadata and constraint handling, and value round-trips for every catalog widget:

   ```bash
   node --test src/widgets/widgets.test.js
   ```

4. If you change `api/`, follow the verification commands in `api/AGENTS.md`, including:

   ```bash
   node --test api/test/*.test.js
   ```

5. Confirm `git status` excludes `.env`, `.env.local`, `api/.env`, `api/data/*.sqlite*`, `node_modules/`, and build output.
6. If you add a bundler, frontend application prototype, or extra package, run that project's documented checks, extend `.github/workflows/ci.yml`, and update this section with the new commands.

Browser WebAuthn ceremonies need a secure context and a running RP. Syntax checks and pure-function tests cover the helper's local behavior; they do not replace an end-to-end passkey test against that RP.

## Git and pull requests

- Work on a focused branch. Keep commits small and describe why the change exists.
- Open pull requests against `main` with a clear summary, the files or behavior that changed, and the verification you ran. GitHub Actions re-runs the automated checks on that pull request.
- Update `README.md` and this file whenever layout, commands, environment variables, or tooling change. Update `api/AGENTS.md` when API layout, routes, schema, or verification commands change.
- Keep `.env.example` in sync with documented `VITE_*` variables, and keep `api/.env.example` in sync with server-side variables.
- Commit source and docs only. Leave secrets, generated local env files, runtime database files, and unrelated formatting churn out of the diff.
