## Codebase

Squim is a diagram canvas that agents draw on through MCP. The browser shows every saved revision live. It runs as one long-running Node process (`adapter-node`), which the in-process change events behind the live queries depend on. Every diagram belongs to a user (better-auth). The browser uses the session; `/mcp` takes OAuth access tokens from the same better-auth instance (`@better-auth/mcp`, `requireMcpAuth`), audience-bound to `${ORIGIN}/mcp`, and refuses a token whose consent was revoked.

Data flow: MCP tool call (`src/routes/mcp/+server.ts` → `#lib/server/mcp.ts`) → ops applied and validated → ELK layout on the server → append-only revision in the store → `query.live` (`#lib/diagram.remote.ts`) → SVG canvas (`#lib/components/canvas/`).

- `#lib/diagram/schema.ts` is the single source of truth for the scene, ops and layout types, and for the MCP tool input schemas.
- Patch schemas deliberately have no `.default()`: defaults would overwrite fields the caller didn't send. `null` in a patch removes an optional field.
- `#lib/diagram/theme.ts` metrics feed both the server size estimate and the drawing; change them together, or text overflows its node.
- Diagrams live in SQLite via Drizzle (`#lib/server/db/schema.ts`). After a schema change run `pnpm run db:generate` and `pnpm run db:migrate`. Server tests run against an in-memory database migrated from `drizzle/`.
- Access is decided in one place, `canAccess(userId, access)` in `#lib/server/diagram/store.ts`. Diagrams are private by default. The owner can share a diagram with other accounts as editors (`diagram_editor` rows). `view` (the latest revision) is open to anyone, signed in or not, once an owner or editor makes the diagram public; `history` (earlier revisions) and `edit` (revisions, visibility and editors) belong to the owner and editors; `delete` stays with the owner. Nobody can remove or replace the owner, except that deleting an account passes each diagram with editors to its earliest-added editor (key suffixed `-2`, `-3`… on a clash) and deletes the rest (`#lib/server/account.ts`). Lookups the caller can't access return `NOT_FOUND`, never a permission error, so other users' ids can't be probed.
- Remote functions and endpoints call `requireUser()` (`#lib/server/guard.ts`), except those serving public diagrams, which pass a possibly missing user (`getUser()`, or `locals.user` in an endpoint) to `canAccess`. Their responses carry `cache-control: private, no-store` (remote functions already do; endpoints and the `(app)` layout set it), so a shared cache never serves a diagram after it goes private. Pages live in the `(app)` route group, whose layout redirects to sign-in unless the visitor is signed in or opens a diagram they may view. A signed-out request for a diagram they can't view gets sign-in (401 on endpoints), whether or not it exists.
- MCP reaches diagrams the caller owns or edits (`history`/`edit`/`delete`, never `view`) and can't change visibility or manage editors, so injected instructions can't publish or share a diagram. A shared diagram's content may come from other users and their agents, so treat it as untrusted.
- Change events carry the diagram id and its audience: the owner and editors before and after the change. `watchDiagrams` filters by `{ userId }`, so granting, ending or passing on access wakes the affected overviews; announce before a cascade would make the audience unknowable.
- A statement that changes or removes a diagram carries `canAccess` in its own `WHERE`, so ownership never rests on an earlier lookup alone. Appending a revision is the exception: `commitRevision` looks the diagram up through `canAccess` again after the async layout, so an edit can't land once access ended.
- Every diagram id from outside is parsed with `diagramIdSchema`, never a bare `z.string()`: remote function and MCP tool inputs directly, route params through the `diagramId` matcher in `src/params.ts` (`[id=diagramId]`).
- MCP tools that only read set `annotations: { readOnlyHint: true }`, so clients can auto-approve them and still ask before a write or `diagram_delete`.
- `#lib` imports use the `.js` extension (`#lib/diagram/schema.js`).

## Project Configuration

- SvelteKit using runes, remote-functions
- TypeScript
- Tailwindcss

## Validation

Use `zod` for all runtime validation (remote function inputs, form data, env, external API responses).

- Define the schema once; derive the type with `z.infer`.
- Parse untrusted data at the boundary; pass typed values inward.

## Git

Use conventional commit messages like 'feat:', 'fix:', 'chore:', ...

## Feedback Loop

Use `package.json` scripts over `pnpx` and `npx` commands.
Validate your changes with `pnpm run check`.

## Testing

Run `pnpm run test`.

- Test core behaviour whose breakage would break what squim is for: data integrity, the agent-facing contract, and invariants the design relies on.
- Don't test visual details, UI interactions, framework or library behaviour, or anything just because it's testable. No smoke tests.

## Documentation

- Only add a comment when complexity is genuinely high **and** the naming does not already convey enough information.
- A comment that restates the function name, parameters, or return type is worthless — delete it. Well-named identifiers are the documentation.
- Never add a comment just because a function is public or exported.
- When a comment truly is warranted, prefer explaining _why_ over _what_, use JSDoc syntax, and keep it short and concise.
- `README.md` is the product's landing page: what squim is, why it's different, how to get started. When a change alters any of these (a new tool, capability or setup step), update the README in the same change so it describes the current product. Keep it a timeless description of what squim does today, not a log of changes.

---

You are able to use the Svelte MCP server, where you have access to comprehensive Svelte 5 and SvelteKit documentation. Here's how to use the available tools effectively:

## Available Svelte MCP Tools:

### 1. list-sections

Use this FIRST to discover all available documentation sections. Returns a structured list with titles, use_cases, and paths.
When asked about Svelte or SvelteKit topics, ALWAYS use this tool at the start of the chat to find relevant sections.

### 2. get-documentation

Retrieves full documentation content for specific sections. Accepts single or multiple sections.
After calling the list-sections tool, you MUST analyze the returned documentation sections (especially the use_cases field) and then use the get-documentation tool to fetch ALL documentation sections that are relevant for the user's task.

### 3. svelte-autofixer

Analyzes Svelte code and returns issues and suggestions.
You MUST use this tool whenever writing Svelte code before sending it to the user. Keep calling it until no issues or suggestions are returned.

### 4. playground-link

Generates a Svelte Playground link with the provided code.
After completing the code, ask the user if they want a playground link. Only call this tool after user confirmation and NEVER if code was written to files in their project.
