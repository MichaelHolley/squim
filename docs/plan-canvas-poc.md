# Plan: MCP-controlled diagram canvas (POC)

An agent draws diagrams through MCP tools, and the SvelteKit app shows them live on a canvas. It's a proof of concept: no tests (see `AGENTS.md`), no auth, no extra UI.

## Sources

- `docs/zindex-handoff.md`: the Zindex concepts and tool interface we're borrowing from (keys, revisions, `baseRevision`, ops, outline reads).
- `AGENTS.md`: SvelteKit with runes and remote functions, zod for all runtime validation, `pnpm run check` to validate, no tests.
- SvelteKit remote functions docs, section `query.live`: https://svelte.dev/docs/kit/remote-functions#query.live (also available through the Svelte MCP, `get-documentation kit/remote-functions`).
- MCP TypeScript SDK `@modelcontextprotocol/sdk@1.32.x`: `McpServer.registerTool` (`dist/esm/server/mcp.d.ts`) and `WebStandardStreamableHTTPServerTransport` (`dist/esm/server/webStandardStreamableHttp.d.ts`). The SDK accepts zod v4 schemas.
- elkjs layered algorithm and options: https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html and https://github.com/kieler/elkjs

## Better than Zindex, for this POC

Zindex returns render links. Here, every edit shows up **live and animated** on an open browser tab, so you watch the agent draw. The agent picks _semantic_ styling (shape, tone) and never raw coordinates or colours, so every diagram looks consistent and good without effort from the agent.

## Technical decisions (with recommendations)

| #   | Decision                    | Recommendation                                                                                                                                                                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                                                                |
| --- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Where the MCP server runs   | **Inside the SvelteKit app** at `src/routes/mcp/+server.ts`, using the SDK's `WebStandardStreamableHTTPServerTransport`. Run it **stateless** (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), with a new `McpServer` and transport per request.                                                                                                                | It's one process, so MCP writes and the live canvas share the same in-memory store with no inter-process communication. The transport works with the fetch-API `Request`/`Response` objects SvelteKit passes, and statelessness keeps it trivial.                                                                  |
| 2   | Live updates to the browser | **`query.live`** remote function, built on an in-process `EventTarget` that the store fires on every new revision.                                                                                                                                                                                                                                                            | It's built into SvelteKit 3, handles reconnection, needs no SSE plumbing and gives the client a typed value.                                                                                                                                                                                                       |
| 3   | Storage                     | **In memory** (a `Map` on `globalThis`, so it survives Vite HMR), written to `.data/diagrams.json` on every write and loaded on startup. Add `.data/` to `.gitignore`.                                                                                                                                                                                                        | Dev servers restart often, and losing diagrams then would be annoying. A JSON file is about 10 lines; a database isn't needed (YAGNI).                                                                                                                                                                             |
| 4   | Revisions                   | Keep **append-only revisions** from day one, with `baseRevision` checks returning `REVISION_CONFLICT`. Leave out the hash chain, authors and history tools.                                                                                                                                                                                                                   | It's cheap now and expensive to add later, and it matches the Zindex model the next steps build on.                                                                                                                                                                                                                |
| 5   | Changing a diagram          | Typed **ops** (`addNode`, `updateNode`, `removeNode`, `addEdge`, `updateEdge`, `removeEdge`, `setTitle`), plus a full `scene` on create. **No Mermaid** in the POC.                                                                                                                                                                                                           | Ops are the core interaction. Mermaid is a separate parse/emit project (see the Zindex handoff, MVP item 3).                                                                                                                                                                                                       |
| 6   | Layout                      | **elkjs (layered)**, run **server-side** on every revision. The positions are stored with the revision. Every revision is laid out from scratch; there's no pinning.                                                                                                                                                                                                          | ELK handles nested groups, cross-group edges and right-angle (orthogonal) edge routing far better than dagre. Running it server-side means the stored revision is the truth, and a future PNG/SVG export can reuse it. ELK gives the same layout for the same input, which keeps diagrams stable enough for a POC. |
| 7   | Node sizes before layout    | **Estimate** from the label: average character width × characters, wrapped at a maximum width, plus padding.                                                                                                                                                                                                                                                                  | There's no DOM on the server. The estimate is close enough for the POC.                                                                                                                                                                                                                                            |
| 8   | Drawing                     | **SVG** rendered by Svelte components, not an HTML `<canvas>`. Fit everything in view with `viewBox`; no pan or zoom.                                                                                                                                                                                                                                                         | SVG gives crisp text, CSS styling and transitions, and is easy to export later. Fitting to view is enough for a POC.                                                                                                                                                                                               |
| 9   | Visual style                | A fixed design system: a small palette of **tones** (`neutral`, `blue`, `green`, `amber`, `rose`, `violet`), a **shape** per node (`rect`, `pill`, `ellipse`, `diamond`, `cylinder`, `note`), soft fills with darker strokes, subtle shadows, a dotted grid background, right-angle edges with rounded corners, small arrowheads, and edge labels on pill-shaped backgrounds. | Semantic choices keep every diagram consistent and good-looking.                                                                                                                                                                                                                                                   |
| 10  | Motion                      | Nodes and groups get a CSS `transition` on `transform`/size, about 300 ms. New elements fade and scale in. Edges fade, because transitioning a path's `d` attribute isn't reliable in Safari.                                                                                                                                                                                 | This is the "watch it draw" effect.                                                                                                                                                                                                                                                                                |
| 11  | Pages                       | `/` lists the signed-in user's diagrams, newest first, and updates live. `/[id]` shows one diagram live. `id` is generated and global; `key` is the agent's slug, unique per owner.                                                                                                                                                                                           | One click from the index to the diagram the agent is drawing; short, shareable URLs. (Originally `/` followed the latest diagram and diagrams lived under `/d/`.)                                                                                                                                                  |
| 12  | Deployment                  | `adapter-node`, one long-running process.                                                                                                                                                                                                                                                                                                                                     | The in-memory store and live queries need one process that stays up; serverless won't work.                                                                                                                                                                                                                        |

## Data model (`src/lib/diagram/schema.ts`, shared by client and server)

Define everything with zod and derive the types with `z.infer`. The MCP tool input schemas reuse these schemas directly.

```ts
Tone   = enum: neutral | blue | green | amber | rose | violet
Shape  = enum: rect | pill | ellipse | diamond | cylinder | note
Id     = string matching /^[a-z0-9][a-z0-9_-]*$/i, max 64

Node   = { id: Id, label: string(max 120), description?: string(max 240),
           shape: Shape = 'rect', tone: Tone = 'neutral', parent?: Id }
Group  = { id: Id, label: string, tone: Tone = 'neutral', parent?: Id }
Edge   = { id: Id, from: Id, to: Id, label?: string(max 60), startLabel?: string(max 30), endLabel?: string(max 30),
           style: 'solid' | 'dashed' = 'solid', arrow: 'end' | 'both' | 'none' = 'end', reverseLayout?: boolean }
Scene  = { title: string, direction: 'RIGHT' | 'DOWN' = 'RIGHT',
           nodes: Node[], groups: Group[] = [], edges: Edge[] = [] }

Op = discriminated union on `op`:
  addNode    { node: Node }
  updateNode { id, patch: Partial<...>   // patch schemas have no defaults; null removes optional fields (e.g. parent) }
  removeNode { id }            // also removes edges attached to it
  addGroup   { group: Group }
  updateGroup{ id, patch }
  removeGroup{ id }            // children move to the group's parent
  addEdge    { edge: Edge }
  updateEdge { id, patch }
  removeEdge { id }
  setTitle   { title }
  setDirection { direction }

Layout = { width, height,
           nodes:  Record<Id, { x, y, w, h }>,      // absolute coordinates
           groups: Record<Id, { x, y, w, h }>,
           edges:  Record<Id, { points: {x,y}[], labelPos?: {x,y}, startLabelPos?: {x,y}, endLabelPos?: {x,y} }> }

Revision = { n: number, at: string, message: string, scene: Scene, layout: Layout }
Diagram  = { key: Id, createdAt: string, revisions: Revision[] }
```

Checks after applying ops (each returns `{ code, id?, fix }`, like Zindex): `DUPLICATE_ID` (ids are unique across nodes, groups and edges), `UNKNOWN_REF` (an edge's `from`/`to` or a `parent` doesn't exist), `PARENT_CYCLE`, `NOT_FOUND` (an op targets a missing id). An edit with any error saves nothing. An edit that produces an identical scene returns `noop` and creates no revision.

## Files

| File                                           | Contents                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/diagram/schema.ts`                    | The zod schemas and types above.                                                                                                                                                                                   |
| `src/lib/server/diagram/ops.ts`                | `applyOps(scene, ops) → { scene } \| { errors }` and `validateScene(scene)`. Pure functions.                                                                                                                       |
| `src/lib/server/diagram/layout.ts`             | `layoutScene(scene): Promise<Layout>` using `elkjs/lib/elk.bundled.js`.                                                                                                                                            |
| `src/lib/server/diagram/store.ts`              | `list`, `get`, `create`, `commit(key, baseRevision, message, scene)`, `latestKey`, `subscribe(key \| '*', cb)`, JSON file persistence.                                                                             |
| `src/lib/server/diagram/outline.ts`            | `toOutline(diagram, revision)`: a compact text view for agents.                                                                                                                                                    |
| `src/lib/server/mcp.ts`                        | `createMcpServer()`: registers the tools.                                                                                                                                                                          |
| `src/routes/mcp/+server.ts`                    | `POST`/`GET`/`DELETE` → `transport.handleRequest(request)`.                                                                                                                                                        |
| `src/lib/diagram.remote.ts`                    | `watchDiagram` and `watchLatest` live queries. It must not live under `lib/server`, because the client imports it.                                                                                                 |
| `src/lib/components/canvas/Canvas.svelte`      | SVG root, `viewBox` fit, grid pattern, arrowhead `<defs>`.                                                                                                                                                         |
| `src/lib/components/canvas/NodeShape.svelte`   | Draws one node by shape and tone, plus its label/description.                                                                                                                                                      |
| `src/lib/components/canvas/GroupFrame.svelte`  | Rounded frame with a title tab.                                                                                                                                                                                    |
| `src/lib/components/canvas/EdgePath.svelte`    | Path with rounded corners from the layout points, plus a label pill.                                                                                                                                               |
| `src/lib/diagram/theme.ts`                     | Tone → `{ fill, stroke, text, accent }`, font and size constants, and `textBlock`/`wrapText`, used by both the canvas and the size estimate in `layout.ts`. **Shared**, so the estimated sizes match what's drawn. |
| `src/lib/diagram/geometry.ts`                  | `roundedPath` and the edge-route tween interpolator.                                                                                                                                                               |
| `src/lib/components/canvas/DiagramView.svelte` | Full-screen page shell: title, revision and empty state around `<Canvas>`.                                                                                                                                         |
| `src/routes/+page.svelte`                      | `watchLatest()` → `<Canvas>`, or an empty state saying "waiting for an agent…".                                                                                                                                    |
| `src/routes/d/[key]/+page.svelte`              | `watchDiagram(params.key)` → `<Canvas>`.                                                                                                                                                                           |
| `.mcp.json`                                    | Add `"squim": { "type": "http", "url": "http://localhost:5173/mcp" }`.                                                                                                                                             |

## Implementation steps

### 1. Dependencies

`pnpm add @modelcontextprotocol/sdk elkjs`. zod is already installed (v4).

### 2. Schema and ops

Write `schema.ts` as specified. `applyOps` works on a `structuredClone` of the scene, applies the ops in order and collects errors instead of throwing. Then it runs `validateScene`. Apply zod defaults by parsing the input through the schema at the boundary (in the MCP handler) so that ops always receive complete objects.

### 3. Layout (`layout.ts`)

- Build an ELK graph: groups become compound nodes holding their children (from `parent`), and all edges go on the root.
- Root options: `elk.algorithm: layered`, `elk.direction: scene.direction`, `elk.edgeRouting: ORTHOGONAL`, `elk.hierarchyHandling: INCLUDE_CHILDREN`, `elk.layered.spacing.nodeNodeBetweenLayers: 64`, `elk.spacing.nodeNode: 40`, `elk.padding` on groups with extra top padding for the title tab, and **`elk.json.shapeCoords: ROOT` and `elk.json.edgeCoords: ROOT`** so every coordinate is absolute (no adding up offsets through nested groups).
- Node size: `w = clamp(textWidth(label) + 2*padX, 120, 240)`, wrapping lines at the maximum width; `h = lines*lineHeight + (description ? descLines*smallLineHeight : 0) + 2*padY`. Diamonds and ellipses get about 1.3× scale so their text fits inside.
- Edge labels: pass them to ELK as `labels` with estimated sizes, so ELK leaves room for them and returns a label position.
- Map the result to `Layout`, with points = `startPoint, ...bendPoints, endPoint` and the total bounds including a margin.

### 4. Store (`store.ts`)

- `globalThis.__squimStore ??= { diagrams: Map, latestKey, events: new EventTarget() }`.
- `create(key, message, scene)`: if the key exists with an identical latest scene, return the existing diagram (idempotent create); if it exists with a different scene, return the error `KEY_EXISTS`.
- `commit` checks `baseRevision === latest.n`, otherwise returns `REVISION_CONFLICT` with the current revision number. Then it lays out the scene, appends the revision, sets `latestKey`, writes the file and fires an event with the key.
- Persistence: write `.data/diagrams.json` synchronously after each commit (`mkdirSync` with `recursive: true`, then `writeFileSync`), and load it once when the module is first imported.

### 5. MCP server (`mcp.ts` and `routes/mcp/+server.ts`)

Tools follow Zindex's names and structure so they can be swapped later. Every lookup accepts `key`. Return `content: [{ type: 'text', text }]`, with the outline and the canvas URL (`${url.origin}/d/${key}`) in create, edit and get responses.

| Tool             | Input                                            | Output                                                                                            |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `diagram_find`   | `query?`                                         | keys, titles, revision numbers, node/edge counts                                                  |
| `diagram_create` | `key`, `message`, `scene`                        | revision 1, the outline and the canvas URL                                                        |
| `diagram_get`    | `key`, `revision?`                               | the outline (header, then groups with their nested nodes, then edges as `id: from -> to "label"`) |
| `diagram_edit`   | `key`, `baseRevision`, `message`, `ops[]` (≤200) | the new revision with outline and URL, or errors with fix hints, or `noop`                        |

The tool descriptions do the agent's teaching. Explain the loop (find → create or get → edit with `baseRevision`), say that layout is automatic so coordinates aren't accepted, and give the guidance on shapes and tones (`cylinder` = datastore, `diamond` = decision, `pill` = start/end or external actor; use tones for meaning, for example one per domain, at most 3–4 per diagram). Also put short server-level `instructions` on the `McpServer`.

`+server.ts`:

```ts
const handle: RequestHandler = async ({ request }) => {
	const server = createMcpServer(origin);
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});

	await server.connect(transport);
	return transport.handleRequest(request);
};
export const POST = handle;
export const GET = handle;
export const DELETE = handle;
```

### 6. Live queries (`diagram.remote.ts`)

```ts
export const watchDiagram = query.live(z.string(), async function* (key) {
	/* yield the current revision (or null), then wait for the store's event for this key and yield again */
});
export const watchLatest = query.live(async function* () {
	/* same, for any key, yielding the latest diagram */
});
```

Wait for events with a small `nextEvent(key)` helper that returns a promise and removes its listener once it settles. SvelteKit calls `return()` on the generator when the client disconnects, so make sure the listener is removed in a `finally` block. Yield `{ key, n, title, scene, layout }`.

### 7. Canvas components

- `Canvas.svelte`: `<svg viewBox="-m -m w+2m h+2m" class="size-full">`. Use a dotted `<pattern>` background over the whole viewport, and `<marker>` arrowheads in `<defs>`, one per tone so the stroke colour matches. Render groups first (outermost first), then edges, then nodes, using keyed `{#each}` blocks by id so elements carry over between revisions.
- Place nodes with `style:transform="translate(x,y)"`, transitioning on `transform`, `width` and `height` for 300 ms with an ease-out curve. Use Svelte's `scale`/`fade` `in:` transitions for new elements.
- `EdgePath.svelte`: turn the points into a path with corners rounded by quadratic curves (`r = min(8, half the shorter adjacent segment)`). `dashed` maps to `stroke-dasharray`. The label is a `<rect rx>` pill with text at `labelPos`.
- Typography: one font stack (system UI/Inter), 14 px labels at weight 500, 12 px descriptions with muted colour. Use the same constants in the layout size estimate (decision 7).
- Use the Svelte MCP `svelte-autofixer` on every component until it reports no issues.

### 8. Pages

Both pages show the canvas full-screen (`h-dvh w-full`), plus a small title and `rev n` in a corner. That's the only extra UI.

### 9. Verify

1. `pnpm run check` and `pnpm run lint`.
2. Run `pnpm dev` and open `/`.
3. In a new Claude Code session in this repo, the `squim` MCP server connects through `.mcp.json`. Ask it to draw a small architecture with two groups and a datastore, then to add a node and rename an edge. The tab should update live and animate, and nothing should overlap.
4. Send `diagram_edit` with a stale `baseRevision` and confirm it returns `REVISION_CONFLICT`.

## Out of scope (next steps, in order)

Mermaid import/export → keeping placed nodes where they are across re-layouts (ELK `interactive` mode or seeding positions) → SVG/PNG export endpoint (the stored layout makes this easy) → history/diff tools → workspaces/auth → publishing/share links.
