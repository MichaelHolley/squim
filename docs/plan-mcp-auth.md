# Plan: MCP authentication with squim accounts

A user adds squim's MCP server to their agent (Claude Code, Claude.ai, Cursor, VS Code, ...). The first time the agent connects, a browser opens, the user signs in to squim and approves access, and from then on every tool call runs as that user. The agent only sees and edits that user's diagrams, plus diagrams shared with them later.

Accounts (better-auth) and sharing don't exist yet. This plan adds them in order, so each phase ships on its own.

## How it works in the MCP spec

The MCP authorization spec (latest: `2026-07-28`) is standard OAuth 2.1. Squim plays both roles: it is the **authorization server** (better-auth signs users in and issues tokens) and the **protected resource** (`/mcp` checks those tokens).

```
Agent                                 squim
  │ POST /mcp (no token)                │
  │────────────────────────────────────▶│ 401 WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"
  │ GET /.well-known/oauth-protected-resource
  │────────────────────────────────────▶│ { resource: ".../mcp", authorization_servers: [".../api/auth"], scopes_supported }
  │ GET /.well-known/oauth-authorization-server/api/auth
  │────────────────────────────────────▶│ authorize/token/jwks endpoints, client_id_metadata_document_supported, S256
  │ open browser: /api/auth/oauth2/authorize?client_id=…&code_challenge=…&resource=.../mcp
  │────────────────────────────────────▶│ → /sign-in → /consent → redirect with code
  │ POST token endpoint (code + PKCE verifier)
  │────────────────────────────────────▶│ JWT access token (aud = .../mcp, sub = userId) + refresh token
  │ POST /mcp  Authorization: Bearer …  │
  │────────────────────────────────────▶│ verify → tools run as `sub`
```

Points from the spec that shape the design:

- **Protected Resource Metadata (RFC 9728) is required.** A 401 must carry `WWW-Authenticate` with `resource_metadata`. Claude ignores the header on a 200.
- **Audience binding (RFC 8707).** Clients send `resource=<canonical MCP URL>`, and the server must only accept tokens whose audience is its own URL. So the MCP URL has to be one fixed canonical value. Today `createMcpServer(url.origin)` works with any origin, and that has to change.
- **Client registration.** Squim can't know every agent ahead of time.
  - **Client ID Metadata Documents (CIMD)** are now the preferred path. The `client_id` is an HTTPS URL to the client's metadata. Claude Code's is `https://claude.ai/oauth/claude-code-client-metadata`.
  - **Dynamic Client Registration (DCR)** is deprecated in `2026-07-28`, but stays in the spec for at least 12 months, and many clients still rely on it.
- **PKCE S256** is required, and `code_challenge_methods_supported` must be advertised.
- **Scopes.** `scopes_supported` is the minimum set for basic use. Clients request the `scope` from the 401 challenge, or else all of `scopes_supported`. `offline_access` must not be advertised in the challenge.

## What better-auth gives us (v1.7.28)

| Package                       | Use                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `better-auth`                 | Core: users, sessions, sign-in. Has `svelteKitHandler` / `sveltekitCookies` for SvelteKit. Includes `jwt()` (signing keys and `/jwks`).                                                                                                                                                                                                                                                 |
| `@better-auth/mcp`            | `mcp()`, an OAuth 2.1 provider preset for MCP (don't also register `oauthProvider()`). Also `requireMcpAuth(auth, handler, opts)`: wraps any `(Request) => Response`, verifies the JWT in-process (signature, issuer, audience, expiry, scopes) and hands the claims to the handler. Missing token → JSON-RPC 401 with an RFC 9728 challenge; missing scope → 403 `insufficient_scope`. |
| `@better-auth/oauth-provider` | Discovery helpers: `oauthProviderAuthServerMetadata(auth)`, `oauthProviderOpenIdConfigMetadata`, `oauthProviderResourceClient` (protected resource metadata). Also `oauthProviderClient()` for the consent page.                                                                                                                                                                        |
| `@better-auth/cimd`           | CIMD support: fetches and validates the client's metadata URL. `fetchClientMetadataResource` from `@better-auth/cimd/node` uses DNS pinning to guard against SSRF.                                                                                                                                                                                                                      |

`requireMcpAuth` doesn't depend on the MCP SDK, so it wraps the existing `WebStandardStreamableHTTPServerTransport` handler in `src/routes/mcp/+server.ts` without migrating to `@modelcontextprotocol/server` v2. (The better-auth docs use SDK v2 with `legacy: "reject"`. That migration is separate and optional.)

Tokens are JWTs (RFC 9068) whenever the request names a resource and `jwt()` is enabled. JWT access tokens aren't stored, so they can't be revoked before they expire. Access tokens last 1 h by default and refresh tokens 30 days. Revoking a client's refresh token stops it within the hour.

## Decisions (with recommendations)

| #   | Decision                  | Recommendation                                                                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                   |
| --- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Auth database             | **SQLite via Drizzle and better-sqlite3** (`DATABASE_URL`), shared with the diagrams.                                                                                                                                                                                         | No server to run, and it fits the one-process design. The tables come from `pnpm run auth:schema` and Drizzle migrations.                                                                                                                                             |
| 2   | Where diagrams live       | **In the same SQLite database** (`diagram` and `revision` tables). Add `ownerId` (and later members) to `diagram`.                                                                                                                                                            | Ownership can then be a foreign key to `user`, and access checks can be plain queries.                                                                                                                                                                                |
| 3   | Sign-in method            | **Email + password first**, and add a GitHub social provider when deploying.                                                                                                                                                                                                  | It works offline in dev with no OAuth app to register. GitHub is a single config block later.                                                                                                                                                                         |
| 4   | Canonical URL             | **A required `ORIGIN` / `BETTER_AUTH_URL` env var**, parsed with zod in one `env.ts`. The MCP resource is `${origin}/mcp`, and the issuer is `${origin}/api/auth`.                                                                                                            | Audience checks need one stable URL. `requireMcpAuth` also assumes a fixed `baseURL`. `http://localhost:5173` is allowed in dev.                                                                                                                                      |
| 5   | Client registration       | **CIMD and DCR both on** (`cimd({ metadataProfile: 'mcp-2026-07-28' })`, `allowDynamicClientRegistration` + `allowUnauthenticatedClientRegistration`). Revisit DCR when it's removed from the spec.                                                                           | Claude Code and Claude.ai use CIMD when it's advertised, and Claude.ai also needs `none` in `token_endpoint_auth_methods_supported`. Cursor, VS Code and older clients still use DCR. Anonymous DCR only creates clients; each user still has to sign in and consent. |
| 6   | Scopes                    | **One scope, `diagrams`** (read + write own and shared diagrams), plus `openid profile offline_access`. Set it as `challengeScopes` and `requiredScopes`.                                                                                                                     | Squim has no read-only use case yet. A per-tool split (`diagrams:read` / `diagrams:write`) can come later. It would need a JSON-RPC peek before the SDK, because a throw inside a tool handler becomes a tool error rather than a 403.                                |
| 7   | Diagram identity and URLs | **Every diagram gets a generated `id`, unique across all diagrams. The canvas URL is `/d/<id>`** (and `/d/<id>.svg`). `key` stays as the agent's slug, unique per owner. Lookups resolve `key` within the caller's own diagrams first, then within diagrams shared with them. | URLs never collide and don't reveal who owns a diagram. Agents keep their short, meaningful slugs (`payments-architecture`), and two users can use the same one.                                                                                                      |
| 8   | Browser access            | **Session-gated**: `hooks.server.ts` puts `locals.user` from `auth.api.getSession`. `/d/**`, the `.svg` route and every `query.live` filter or check access the same way MCP does.                                                                                            | Otherwise the canvas leaks everything the MCP layer protects.                                                                                                                                                                                                         |

## Implementation phases

### Phase 1: Accounts (no MCP change)

1. `pnpm add better-auth`.
2. `src/lib/server/env.ts`: zod schema for `ORIGIN` and `BETTER_AUTH_SECRET`. Add `.env.example`.
3. `src/lib/server/auth.ts`: `betterAuth({ baseURL, secret, database: new DatabaseSync(...), emailAndPassword: { enabled: true }, plugins: [sveltekitCookies(getRequestEvent)] })`.
4. `src/hooks.server.ts`: `svelteKitHandler({ auth, event, resolve, building })` and `event.locals.user`/`session`. Type `App.Locals` in `app.d.ts`.
5. `/sign-in` and `/sign-up` pages using `createAuthClient` from `better-auth/svelte`. They must honour a return URL, because phase 2 redirects through them.
6. `pnpm auth migrate` (add a `package.json` script).

### Phase 2: squim becomes an OAuth provider for MCP

1. `pnpm add @better-auth/mcp @better-auth/oauth-provider @better-auth/cimd`.
2. Add to the auth plugins:
   ```ts
   (jwt({ disableSettingJwtHeader: true }),
   	mcp({
   		loginPage: '/sign-in',
   		consentPage: '/consent',
   		resource: `${env.ORIGIN}/mcp`,
   		scopes: ['openid', 'profile', 'offline_access', 'diagrams'],
   		allowDynamicClientRegistration: true,
   		allowUnauthenticatedClientRegistration: true,
   		clientRegistrationDefaultScopes: ['diagrams', 'offline_access']
   	}),
   	cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }));
   ```
   Also set `disabledPaths: ['/token']`, so the JWT plugin's session-token route isn't confused with OAuth.
3. Discovery routes (SvelteKit only forwards `/api/auth/*` to better-auth):
   - `src/routes/.well-known/oauth-authorization-server/api/auth/+server.ts` → `oauthProviderAuthServerMetadata(auth)`
   - `src/routes/.well-known/openid-configuration/api/auth/+server.ts` → `oauthProviderOpenIdConfigMetadata(auth)`
   - `src/routes/.well-known/oauth-protected-resource/+server.ts` and `.../oauth-protected-resource/mcp/+server.ts` → `getProtectedResourceMetadata({ resource, authorization_servers: [issuer] })`. The docs say `mcp()` may serve these itself; check with curl first and only add routes that are missing.
4. `/consent` page shows the client name, the **redirect URI hostname** (the spec requires this, and it matters for `localhost` redirects) and the scopes. It calls `authClient.oauth2.consent`.
5. `/settings/connections`: list the user's authorized clients and revoke them (refresh tokens / consent). Users need a way to cut off a lost laptop's agent.

### Phase 3: protect `/mcp` and run tools as the user

1. `src/routes/mcp/+server.ts`:
   ```ts
   const handle = requireMcpAuth(
   	auth,
   	async (request, claims) => {
   		const server = createMcpServer({ origin: env.ORIGIN, userId: claims.sub! });
   		// ...transport as today
   		return transport.handleRequest(request);
   	},
   	{ resource: `${env.ORIGIN}/mcp`, requiredScopes: ['diagrams'] }
   );
   ```
2. `createMcpServer` takes a `McpContext = { origin, userId }`. Every store call gets `userId`. Tools never accept an owner from the agent; identity only comes from the token.
3. Store: `Diagram.id` (generated, globally unique) and `Diagram.ownerId`. Routes and `query.live` look diagrams up by `id`; MCP tools look them up by `key` within the caller's access. `listDiagrams(userId, query)` returns only accessible diagrams. `getDiagram` / `commitRevision` take `userId` and return `NOT_FOUND`, not "forbidden", for diagrams the user can't access, so an agent can't probe other users' keys. `createDiagram` sets `ownerId`.
4. Existing local diagrams are throwaway dev data, so a schema change that adds `ownerId` doesn't need a data migration.
5. Browser: the remote functions and `/d/**` use `locals.user` and the same access helper. `watchLatest` becomes "the latest diagram _this user_ can see", which keeps the "agent draws, you watch" experience per user.

### Phase 4: sharing (later, designed for now)

- `Diagram.members: { userId; role: 'viewer' | 'editor' }[]`. A single `access(diagram, userId): 'owner' | 'editor' | 'viewer' | null` in the store is the only place that decides.
  - MCP read tools need any role, and `diagram_edit` needs `owner`/`editor`.
  - A viewer's edit gets a tool error saying it's read-only, not a 403. The token is valid; this one diagram is the limit.
- `diagram_find` marks shared diagrams (`shared by <handle>`), so the agent doesn't mix them up with the user's own.
- Phase 3 only needs `access()` to exist, so phase 4 is additive.

## Using it (what goes in the README once shipped)

```bash
claude mcp add --transport http --scope user squim https://<squim-host>/mcp
```

Then run `/mcp` in Claude Code, pick **squim → Authenticate**, and sign in and approve in the browser. `claude mcp logout squim` revokes access. Claude.ai: add a custom connector with the same URL. Cursor / VS Code: add the URL as a remote MCP server, and they handle the OAuth flow.

## Testing (per AGENTS.md: the agent-facing contract and data integrity)

- `/mcp` without a token → 401 with a `WWW-Authenticate` header naming `resource_metadata`. That's what makes clients start the login flow.
- A token whose audience isn't `${ORIGIN}/mcp` → 401.
- Isolation: through `createMcpServer({ userId: 'a' })`, user B's diagram can't be listed, read or edited (`NOT_FOUND`), and the same key can exist for both users with different `id`s. This extends the existing `mcp.spec.ts`.
- Phase 4: a viewer can read and can't edit, and an editor can edit.

Don't test better-auth's OAuth flow itself (that's library behaviour), the consent UI or the discovery JSON shape beyond what clients need.

## Risks and caveats

- **Fixed origin.** The MCP URL can't be "whatever host you reached me on" any more. Tunnels and LAN access in dev need `ORIGIN` set to match, or tokens fail with `invalid_token`.
- **Claude Code on `http://`.** It only sends OAuth credentials to HTTPS token endpoints or to `localhost` / `127.0.0.1` / `::1`. Local dev works; LAN IPs over http won't.
- **Claude.ai connectors need a publicly reachable HTTPS host.** Anthropic's servers call discovery from `160.79.104.0/21`.
- **better-auth MCP is young.** The stable and beta docs disagree on some details (in-process key reads vs fetching the JWKS URL, DPoP). Pin `1.7.x` and check discovery with curl and a real Claude Code login before building phase 3 on top.
- **JWT access tokens can't be revoked** for up to 1 h. That's fine for diagrams. Shorten `accessTokenExpiresIn` if that changes.

## Sources

- MCP authorization spec, latest (`2026-07-28`): https://modelcontextprotocol.io/specification/latest/basic/authorization, client registration: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration
- MCP spec `2025-11-25` authorization (for comparison): https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
- better-auth MCP plugin: https://better-auth.com/docs/plugins/mcp; OAuth provider: https://better-auth.com/docs/plugins/oauth-provider; resource server: https://better-auth.com/docs/plugins/oauth-provider/resource-server; CIMD: https://better-auth.com/docs/plugins/cimd
- `@better-auth/mcp@1.7.28` type declarations (`requireMcpAuth`, `createMcpProtectedRequestHandler`), and `better-auth@1.7.28` `integrations/svelte-kit`
- Claude Code MCP docs: https://code.claude.com/docs/en/mcp
- Claude connector authentication requirements: https://claude.com/docs/connectors/building/authentication
