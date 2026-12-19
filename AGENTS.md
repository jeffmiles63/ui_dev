# AGENTS.md

Instructions for coding agents working in `jeffmiles63/ui_dev`.

## Project overview

`ui_dev` is a small UI development sandbox for frontend application prototypes, components, and browser authentication flows. The current tree is static files plus a zero-dependency WebAuthn/passkey helper. There is no `package.json`, bundler, or test runner yet.

This repository is the **browser client**. Passkey registration and sign-in still need a backend **Relying Party (RP)** that issues challenges, verifies authenticator responses, and stores public keys. `README.md` documents the ceremony flow, local env setup, and helper API.

## Layout

```text
ui_dev/
├── AGENTS.md             # Agent instructions (this file)
├── .env.example          # Frontend/UI environment placeholders
├── .gitignore
├── LICENSE               # MIT
├── README.md
└── src/
    └── auth/
        └── passkey.js    # Browser WebAuthn/passkey helper
```

### Adding UI prototypes

- Put shared browser code under `src/`. Keep WebAuthn ceremony helpers in `src/auth/`.
- Add new pages and components under `src/` as the sandbox grows, for example `src/pages/` and `src/components/`.
- Keep static assets next to the pages that use them, or under `public/` or `src/assets/` after a bundler is introduced.
- Add Vite, Next.js, or another bundler only when a task needs it. When you do, add the usual project files (`package.json`, lockfile, config) and update this file, `README.md`, and `.gitignore` as needed.
- Keep RP verification, challenge generation, session minting, and credential storage on the backend.

## Coding and architecture

- Keep code readable and small. Prefer vanilla JavaScript and browser APIs.
- Stay zero-dependency where practical. Add a framework, bundler, or library only when the task intentionally needs it.
- Match `src/auth/passkey.js`: ES modules, named exports, and JSDoc on public functions and non-obvious helpers.
- Document parameters, return values, and thrown errors for exported APIs.
- Treat `src/auth/passkey.js` as a transport adapter around `navigator.credentials.create()` and `navigator.credentials.get()`. The helper may decode RP JSON, run the browser ceremony, and serialize the credential. Challenge generation, attestation/assertion verification, session minting, and credential storage belong on the RP.
- UI code should fetch WebAuthn options from the RP (`VITE_API_BASE_URL`), call `registerPasskey()` or `authenticateWithPasskey()`, then `POST` the result back to the RP. The helper does not talk to the network.
- Serve passkey flows in a secure context: HTTPS in deployed environments, or `http://localhost` during local development.

## Security and environment

- Never commit `.env`, `.env.local`, `.env.*.local`, or real secrets. `.gitignore` already excludes those files. Track `.env.example` only.
- Copy placeholders locally with `cp .env.example .env.local`.
- When you add a frontend environment variable, use the `VITE_` prefix and add a placeholder plus a short comment to `.env.example`. Current variables:
  - `VITE_API_BASE_URL` — backend RP / API base URL
  - `VITE_RP_ID` — Relying Party ID (registrable domain, no scheme or port)
  - `VITE_RP_NAME` — human-readable RP name
  - `VITE_RP_ORIGIN` — exact UI origin, including scheme and port
- Treat every `VITE_*` value as public. Bundlers inline these into the client bundle. Keep API keys, session secrets, RP private material, and signing keys on the server.
- Generate WebAuthn challenges on the backend RP with a CSPRNG, bind them to the session, expire them quickly, and consume them once. The UI and `src/auth/passkey.js` must use the challenge the RP issued.
- Verify origin, RP ID, challenge, signature, and credential ownership on the RP. A successful browser ceremony is not authentication.
- Do not log raw authenticator data, credential private material, or session tokens.

## Verification

There is no package install, bundler, or test runner in the current tree. Before committing:

1. Syntax-check every changed JavaScript file. For the passkey helper:

   ```bash
   node --check src/auth/passkey.js
   ```

2. If you change `src/auth/passkey.js`, also run a lightweight Node check of the pure helpers that do not need a browser, especially `base64urlEncode()` / `base64urlDecode()` round-trips (empty input, `ArrayBuffer`, typed-array views, and standard base64 decode).
3. Confirm `git status` excludes `.env`, `.env.local`, `node_modules/`, and build output.
4. If you add a bundler or test runner, run that project's documented checks and update this section with the new commands.

Browser WebAuthn ceremonies need a secure context and a running RP. Syntax checks and pure-function tests cover the helper's local behavior; they do not replace an end-to-end passkey test against that RP.

## Git and pull requests

- Work on a focused branch. Keep commits small and describe why the change exists.
- Open pull requests against `main` with a clear summary, the files or behavior that changed, and the verification you ran.
- Update `README.md` and this file whenever layout, commands, environment variables, or tooling change.
- Keep `.env.example` in sync with documented `VITE_*` variables.
- Commit source and docs only. Leave secrets, generated local env files, and unrelated formatting churn out of the diff.
