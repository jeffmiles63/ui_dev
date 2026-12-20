# ui_dev

`ui_dev` is a UI development sandbox for experimenting with frontend layouts, components, and browser authentication flows. It includes static assets, environment placeholders, a zero-dependency WebAuthn/passkey helper, and a local mock API with SQLite so comprehensive web application prototypes can run against a real HTTP backend.

This repository holds the **browser client** in `src/` and a **mock backend Relying Party (RP)** in `api/`. Passkey registration and sign-in still require that RP to issue challenges, verify authenticator responses, and store public keys.

## Project layout

```text
ui_dev/
├── .github/
│   └── workflows/
│       └── ci.yml        # Automated checks on pull requests and pushes to main
├── AGENTS.md             # Instructions for coding agents
├── .env.example          # Frontend/UI environment placeholders (copy locally; do not commit secrets)
├── .gitignore
├── LICENSE
├── README.md
├── api/                  # Mock backend, local SQLite database, and API agent instructions
│   ├── AGENTS.md
│   ├── .env.example
│   ├── data/
│   ├── src/
│   └── test/
└── src/
    ├── auth/
    │   ├── passkey.js    # Browser WebAuthn/passkey helper
    │   └── passkey.test.js
    ├── widgets/          # Data-field widgets, registry, and field renderer
    └── pages/            # Widget prototype page and static server
```

Add UI pages, components, and a bundler (Vite, Next.js, or similar) as the sandbox grows. Keep authentication ceremony logic in `src/auth/` and keep RP verification, persistence, and session minting in `api/`. Coding agents should follow [AGENTS.md](AGENTS.md). API work should also follow [api/AGENTS.md](api/AGENTS.md).

## Local environment setup

1. Clone the repository and open the project directory.
2. Copy the example environment file and edit values for your machine:

   ```bash
   cp .env.example .env.local
   cp api/.env.example api/.env
   ```

3. Fill in the WebAuthn placeholders so they match the backend RP you are developing against:

   | Variable | Purpose |
   | --- | --- |
   | `VITE_API_BASE_URL` | Base URL of the backend RP / API |
   | `VITE_RP_ID` | Relying Party ID (registrable domain, for example `localhost`) |
   | `VITE_RP_NAME` | Human-readable RP name shown by some authenticators |
   | `VITE_RP_ORIGIN` | Exact origin of this UI, including scheme and port |

4. Serve the UI over **HTTPS**, or over `http://localhost` during local development. Browsers expose `navigator.credentials` only in a secure context.
5. Start the mock API, then point `VITE_API_BASE_URL` at it. The helper never talks to the network itself; your UI code fetches options from the RP, calls the helper, then posts the result back.

`.env`, `.env.local`, and `api/.env` stay untracked. Commit only `.env.example` and `api/.env.example`, and never put real secrets, private keys, or session tokens in frontend environment files. Vite and similar tools inline `VITE_*` values into the client bundle.

### Mock API

The mock backend is Node.js because this sandbox is already JavaScript, `src/auth/passkey.js` is verified with Node, and Node 22 in the development environment provides built-in `node:http` and `node:sqlite` so the API can run without extra packages. From the repository root:

```bash
node api/src/server.js
```

It listens on `http://localhost:3000` by default, allows CORS from `http://localhost:5173`, seeds SQLite with starter users and data fields, and exposes:

- `GET /health`
- CRUD routes for `/users`
- CRUD routes for `/data-fields`, including list filters for group, data type, key, and search text, plus `GET /data-fields/groups/:group`
- WebAuthn RP routes at `/webauthn/register/options`, `/webauthn/register/verify`, `/webauthn/login/options`, and `/webauthn/login/verify`

The schema includes users, auth tables, and a `data_fields` catalog for frontend application prototypes. Each field stores a stable key, label, data type (`string`, `number`, `integer`, `boolean`, `date`, `datetime`, `email`, `url`, `enum`, `json`, `array`), optional constraints and defaults, and `ui_metadata` rendering hints such as widget, placeholder, help text, and layout width.

Reset the local database with `node api/src/reset.js`. Runtime files under `api/data/*.sqlite*` stay untracked.

`MOCK_WEBAUTHN=true` is a local development shortcut: the RP issues CSPRNG challenges, checks origin and single-use expiry, and stores mock credentials, but it skips authenticator signature verification. Production Relying Parties must perform full WebAuthn verification.

### Data field widgets

`src/widgets/` renders mock API `data_fields` records as accessible browser controls. The registry covers every widget in `WIDGETS_BY_TYPE`:

| Data type | Widgets |
| --- | --- |
| `string` | `text`, `textarea`, `password` |
| `number`, `integer` | `number`, `slider` |
| `boolean` | `toggle`, `checkbox` |
| `date` | `datepicker` |
| `datetime` | `datetimepicker` |
| `email` | `email`, `text` |
| `url` | `url`, `text` |
| `enum` | `select`, `radio` |
| `json` | `json`, `textarea` |
| `array` | `tags`, `json` |

`renderField()` and `renderFields()` read `ui_metadata.widget` or the default widget for the field `dataType`. They apply `label`, `description`, `required`, `defaultValue`, constraints (min/max, lengths, step, pattern, enum options, item limits), and UI hints such as placeholder, help text, `readOnly`, `visible`/`hidden`, width, option labels, and unit/prefix/suffix. Each field instance supports `getValue()`, `setValue()`, `subscribe()`, and `validate()`.

Start the mock API, then serve the prototype from the repository root:

```bash
node api/src/server.js
node src/pages/serve.js
```

Open `http://localhost:5173/src/pages/widgets.html`. The page loads `GET /data-fields` and `GET /data-fields/groups/:group`, and it also shows a gallery of every catalog widget. Use `http://localhost` rather than `127.0.0.1` so the request origin matches the mock API CORS default.

### Syntax and helper checks

The passkey helper, widgets, and mock API are plain JavaScript with no package install required. Node 22 is the runtime used by this sandbox:

```bash
node --check src/auth/passkey.js
node --test src/auth/passkey.test.js
node --test src/widgets/widgets.test.js
node --test api/test/*.test.js
```

### Automated pull request checks

GitHub Actions runs the same checks on every pull request targeting `main` and on every push to `main`. The workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) uses Node 22, syntax-checks tracked JavaScript files, runs the passkey helper tests, the UI widget tests, and the `api/` test suite, then starts the mock API and confirms `GET /health`. Outdated pull request runs are cancelled when a newer commit is pushed. Add jobs or steps to that workflow when frontend application prototypes or extra packages introduce their own install, lint, test, or build commands.

## How the passkey helper fits with a backend Relying Party

WebAuthn splits work between the browser and the RP:

1. **UI** asks the RP to start registration or authentication for a user.
2. **RP** generates a cryptographically random challenge, plus `PublicKeyCredentialCreationOptions` or `PublicKeyCredentialRequestOptions` (including `rp.id`, user handle, and allowed credentials). The RP stores the challenge server-side, bound to the session.
3. **UI** passes those options to `registerPasskey()` or `authenticateWithPasskey()` in `src/auth/passkey.js`.
4. **Helper** converts base64url JSON fields to `ArrayBuffer`s, calls `navigator.credentials.create()` or `navigator.credentials.get()`, and returns a JSON-friendly credential the UI can `POST` to the RP.
5. **RP** verifies the challenge, origin, RP ID hash, signature, and credential public key. Only after verification does the RP create a session.

The helper is a transport adapter around the standard WebAuthn APIs. It does **not** verify attestations or assertions, mint sessions, or persist credentials.

Typical registration sketch:

```js
import { isPasskeySupported, registerPasskey } from './src/auth/passkey.js';

if (!isPasskeySupported()) {
  throw new Error('This browser does not support passkeys');
}

const options = await fetch(`${apiBaseUrl}/webauthn/register/options`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ userId: 'usr_ada' }),
}).then((res) => res.json());

const credential = await registerPasskey(options);

await fetch(`${apiBaseUrl}/webauthn/register/verify`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(credential),
});
```

Authentication follows the same pattern with `authenticateWithPasskey()` and the RP's login endpoints (`/webauthn/login/options` and `/webauthn/login/verify`).

### Helper API

| Export | Role |
| --- | --- |
| `isPasskeySupported()` | `true` when `PublicKeyCredential` and `navigator.credentials` exist |
| `isPlatformAuthenticatorAvailable()` | Resolves whether a platform authenticator (Touch ID, Windows Hello, device PIN, and similar) is available |
| `registerPasskey(options)` | Runs `navigator.credentials.create()` and returns a JSON credential |
| `authenticateWithPasskey(options)` | Runs `navigator.credentials.get()` and returns a JSON assertion |
| `base64urlEncode()` / `base64urlDecode()` | Convert between WebAuthn binary fields and base64url strings |

`registerPasskey()` and `authenticateWithPasskey()` accept either RP JSON (base64url strings) or already-decoded options that contain `ArrayBuffer` / typed-array fields.

## Security notes

- **Challenges come from the RP.** Generate them on the server with a CSPRNG, bind them to the user session, expire them quickly, and consume them once. The UI must not invent challenges.
- **Verify on the server.** Check origin, RP ID, challenge, signature, sign count / backup flags as your policy requires, and that the credential belongs to the expected user. Client-side success is not authentication.
- **RP ID and origin must match.** `VITE_RP_ID` is a domain (no scheme or port). `VITE_RP_ORIGIN` is the full UI origin. A mismatch causes the browser or the RP to reject the ceremony.
- **Secure context.** Use HTTPS in every deployed environment. `localhost` is the usual development exception.
- **Public keys only.** Store credential IDs and public keys on the RP. Private keys stay in the authenticator. Do not log raw authenticator data in production without a redaction policy.
- **Frontend env is public.** Anything in `.env.local` with a `VITE_` prefix can be read from the built UI. Keep API secrets, RP private material, and session signing keys on the server.
- **User presence and verification.** Prefer `userVerification: 'required'` for passkey sign-in unless you have a documented reason to relax it. Treat account recovery and passkey reset as RP concerns with their own abuse controls.
- **Transport.** Send credentials to your RP over HTTPS with the same-site cookie or CSRF protections your API already uses. Do not forward WebAuthn responses to third-party origins.

## License

MIT. See [LICENSE](LICENSE).
