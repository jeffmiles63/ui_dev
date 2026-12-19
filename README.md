# ui_dev

`ui_dev` is a UI development sandbox for experimenting with frontend layouts, components, and browser authentication flows. It is intentionally small: static assets, environment placeholders, and a zero-dependency WebAuthn/passkey helper that any UI framework or vanilla JavaScript page can import.

This repository holds the **browser client**. Passkey registration and sign-in still require a backend **Relying Party (RP)** that issues challenges, verifies authenticator responses, and stores public keys.

## Project layout

```text
ui_dev/
├── AGENTS.md             # Instructions for coding agents
├── .env.example          # Frontend/UI environment placeholders (copy locally; do not commit secrets)
├── .gitignore
├── LICENSE
├── README.md
└── src/
    └── auth/
        └── passkey.js    # Browser WebAuthn/passkey helper
```

Add UI pages, components, and a bundler (Vite, Next.js, or similar) as the sandbox grows. Keep authentication ceremony logic in `src/auth/` and keep RP verification on the server. Coding agents should follow [AGENTS.md](AGENTS.md).

## Local environment setup

1. Clone the repository and open the project directory.
2. Copy the example environment file and edit values for your machine:

   ```bash
   cp .env.example .env.local
   ```

3. Fill in the WebAuthn placeholders so they match the backend RP you are developing against:

   | Variable | Purpose |
   | --- | --- |
   | `VITE_API_BASE_URL` | Base URL of the backend RP / API |
   | `VITE_RP_ID` | Relying Party ID (registrable domain, for example `localhost`) |
   | `VITE_RP_NAME` | Human-readable RP name shown by some authenticators |
   | `VITE_RP_ORIGIN` | Exact origin of this UI, including scheme and port |

4. Serve the UI over **HTTPS**, or over `http://localhost` during local development. Browsers expose `navigator.credentials` only in a secure context.
5. Point `VITE_API_BASE_URL` at a running RP. The helper never talks to the network itself; your UI code fetches options from the RP, calls the helper, then posts the result back.

`.env` and `.env.local` stay untracked. Commit only `.env.example`, and never put real secrets, private keys, or session tokens in frontend environment files. Vite and similar tools inline `VITE_*` values into the client bundle.

### Syntax and helper checks

The passkey helper is plain JavaScript with no package install required:

```bash
node --check src/auth/passkey.js
```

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
}).then((res) => res.json());

const credential = await registerPasskey(options);

await fetch(`${apiBaseUrl}/webauthn/register/verify`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(credential),
});
```

Authentication follows the same pattern with `authenticateWithPasskey()` and the RP's login endpoints.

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
