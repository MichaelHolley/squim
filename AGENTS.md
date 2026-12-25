## Codebase

Squim is a canvas of artifacts that agents write through MCP: diagrams, and markdown documents. The browser shows every saved revision live. It runs as one long-running Node process (`adapter-node`), which the in-process change events behind the live queries depend on. Every artifact belongs to a user (better-auth). The browser uses the session; `/mcp` takes OAuth access tokens from the same better-auth instance (`@better-auth/mcp`, `requireMcpAuth`), audience-bound to `${ORIGIN}/mcp`, and refuses a token whose consent was revoked.

Diagram data flow: MCP tool call (`src/routes/mcp/+server.ts` → `#lib/server/mcp.ts`) → ops applied and validated → ELK layout on the server → append-only revision in the store → `query.live` (`#lib/artifact.remote.ts`) → SVG canvas (`#lib/components/canvas/`). Markdown takes the same path without layout, and the browser shows the HTML the server rendered (`#lib/components/markdown/`).

- One `artifact` table holds every kind, with its `kind`, owner, key (unique per owner and kind), visibility and editors. Content lives in one revision table per kind (`diagram_revision`, `markdown_revision`), so it stays type-safe. Everything that only touches artifacts and editors (access, sharing, deletion, the account handover, change events) lives in `#lib/server/artifact/access.ts`; the per-kind stores (`#lib/server/diagram/store.ts`, `#lib/server/markdown/store.ts`) hold revisions and views and filter their lookups by kind, and `#lib/server/artifact/view.ts` picks the store by kind.
- `#lib/diagram/schema.ts` is the single source of truth for the scene, ops and layout types, and for the diagram MCP tool input schemas. `#lib/artifact/schema.ts` holds what every kind shares: ids, kinds, people.
- Patch schemas deliberately have no `.default()`: defaults would overwrite fields the caller didn't send. `null` in a patch removes an optional field.
- `#lib/markdown/schema.ts` does the same for documents. A document's title is its first `# heading`, or its key. `#lib/server/markdown/render.ts` is the only way markdown becomes HTML, and the page injects that HTML: raw HTML stays escaped, links get `rel="noopener noreferrer nofollow"` and images render as links, since a remote image would tell its host who read the document.
- Anything that renders untrusted markdown must bound its work by the body's size: markdown-it expands reference links and table cells far beyond the input, so check new syntax and plugins against a 100 KB body before enabling them. Saves reject a document whose HTML would pass `markdownHtmlLimit` (`#lib/server/markdown/ops.ts`), measured by rendering it once, or with a table past the cell limit.
- `#lib/diagram/theme.ts` metrics feed both the server size estimate and the drawing; change them together, or text overflows its node.
- Artifacts live in SQLite via Drizzle (`#lib/server/db/schema.ts`). After a schema change run `pnpm run db:generate` and `pnpm run db:migrate`. Server tests run against an in-memory database migrated from `drizzle/`.
- Access is decided in one place, `canAccess(userId, access)` in `#lib/server/artifact/access.ts`. Artifacts are private by default. The owner can share an artifact with other accounts as editors (`artifact_editor` rows). `view` (the latest revision) is open to anyone, signed in or not, once an owner or editor makes the artifact public; `history` (earlier revisions) and `edit` (revisions, visibility and editors) belong to the owner and editors; `delete` stays with the owner. Nobody can remove or replace the owner, except that deleting an account passes each artifact with editors to its earliest-added editor (key suffixed `-2`, `-3`… on a clash within the same kind) and deletes the rest (`#lib/server/account.ts`). Lookups the caller can't access return `NOT_FOUND`, never a permission error, so other users' ids can't be probed.
- Remote functions and endpoints call `requireUser()` (`#lib/server/guard.ts`), except those serving public artifacts, which pass a possibly missing user (`getUser()`, or `locals.user` in an endpoint) to `canAccess`. Their responses carry `cache-control: private, no-store` (remote functions already do; endpoints and the `(app)` layout set it), so a shared cache never serves an artifact after it goes private. Pages live in the `(app)` route group, whose layout redirects to sign-in unless the visitor is signed in or opens an artifact they may view. A signed-out request for an artifact they can't view gets sign-in (401 on endpoints), whether or not it exists.
- MCP reaches artifacts the caller owns or edits (`history`/`edit`/`delete`, never `view`) and can't change visibility or manage editors, so injected instructions can't publish or share an artifact. A shared artifact's content may come from other users and their agents, so treat it as untrusted.
- Change events carry the artifact id and its audience: the owner and editors before and after the change. `watchChanges` filters by `{ userId }`, so granting, ending or passing on access wakes the affected overviews; announce before a cascade would make the audience unknowable.
- A statement that changes or removes an artifact carries `canAccess` in its own `WHERE`, so ownership never rests on an earlier lookup alone. Appending a revision is the exception: `commitRevision` looks the artifact up through `canAccess` again after the async layout, and `commitMarkdown` inside its transaction, so an edit can't land once access ended.
- Every artifact id from outside is parsed with `artifactIdSchema`, never a bare `z.string()`: remote function and MCP tool inputs directly, route params through the `artifactId` matcher in `src/params.ts` (`[id=artifactId]`).
- MCP tools that only read set `annotations: { readOnlyHint: true }`, so clients can auto-approve them and still ask before a write or a delete.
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
