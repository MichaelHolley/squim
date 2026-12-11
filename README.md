# squim

A live canvas for AI agents, for diagrams and markdown documents. An agent describes a diagram through MCP: boxes, groups, connections and what they mean. Squim lays it out and draws it in your browser as it happens. Every edit appears instantly and animates into place, so you watch the diagram take shape while the agent works. Agents write markdown documents the same way: notes, specs or guides that update in your browser with every edit, next to your diagrams.

![A sample e-commerce architecture diagram drawn by squim](docs/hello-world.svg)

## What makes it different

- **Live.** Open the canvas once and leave it open. New revisions stream in, so there are no render links to click and no images to reload.
- **Good-looking by default.** Agents choose _meaning_, not pixels: a shape (`cylinder` for a database, `diamond` for a decision) and a tone (`blue`, `green`, …). Squim owns the layout and the visual style, so every diagram is consistent and readable.
- **Built for agents.** Agents edit with small, typed operations against a revision number: diagram elements by id, document passages by their exact text. A bad edit saves nothing and returns every problem with a fix hint. Two agents editing at once get a conflict instead of overwriting each other's work.
- **Nothing is lost.** Every edit creates a new revision; earlier versions are kept until you delete the diagram or document, and you can step back through them; on a diagram you see exactly what each edit changed.
- **Private by default.** Agents sign in to your squim account through OAuth, so every diagram and document they write is yours alone until you share it with other accounts or make it public. Disconnect an agent at any time.

## How it works

```
agent ──MCP──▶ /mcp ──▶ validate ops ──▶ auto-layout (ELK) ──▶ revision store
                                                                      │
browser ◀── animated SVG canvas ◀── live stream (query.live) ◀────────┘
```

### MCP tools

| Tool              | What it does                                                                       |
| ----------------- | ---------------------------------------------------------------------------------- |
| `artifact_find`   | List your own and shared diagrams and documents, newest first, optionally filtered |
| `artifact_delete` | Permanently delete a diagram or document and all its revisions                     |
| `diagram_create`  | Create a diagram from a full scene; returns the live canvas URL                    |
| `diagram_get`     | Read a diagram as a compact outline, including its current revision                |
| `diagram_edit`    | Apply a batch of operations on top of a known revision                             |
| `diagram_export`  | Render a diagram as a standalone SVG, with its download URL                        |
| `markdown_create` | Create a markdown document; returns its live URL                                   |
| `markdown_get`    | Read a document verbatim under a header with its current revision and download URL |
| `markdown_edit`   | Replace exact passages, or the whole document, on top of a known revision          |

Every tool but `artifact_find` and the creates addresses a diagram or document by its id, the one in its URL, which `artifact_find`, every outline and every document header report. The key an agent picks on a create keeps a retried create from making a second one; a diagram and a document may share a key.

**Diagrams** are built from **nodes** (shapes: `rect`, `pill`, `ellipse`, `diamond`, `cylinder`, `note`), **groups** (which can be nested) and **edges** (optional label, optional labels at the start and end such as cardinalities, solid or dashed, arrow at the end, both ends or neither). A diagram holds up to 150 nodes, 50 groups and 300 edges. There are six tones: `neutral`, `blue`, `green`, `amber`, `rose` and `violet`. Layout is always automatic, left to right or top to bottom. To steer it, an edge can be laid out reversed, which puts its target earlier in the flow without changing what the edge means.

**Icons.** A node can carry a symbol by key, drawn above its label in the node's tone. Squim ships a curated set of about 300 icons: concepts such as `server`, `database`, `queue`, `user` and `lock` (from [IBM Carbon](https://carbondesignsystem.com/elements/icons/library/)) and technologies such as `kubernetes`, `postgresql`, `redis` and `stripe` (from [Simple Icons](https://simpleicons.org)). Agents pick from the list in the tool schema, so they can't use a key that doesn't exist. Icons are bundled and inlined, so exported SVGs need no network. Edit the list in `scripts/build-icons.mjs` and run `pnpm run icons`.

**Documents** are CommonMark markdown of up to 100,000 characters, titled by their first `# heading` (or their key without one). An edit replaces passages that must match the current text exactly once, so an agent never overwrites what it didn't read; if any replacement fails, nothing is saved. Squim renders documents on the server and shows raw HTML as text. Images appear as links rather than being loaded, since documents can come from other people's agents and a remote image would tell its host who opened the document.

## Getting started

```sh
pnpm install
cp .env.example .env   # then set BETTER_AUTH_SECRET (32+ random characters)
pnpm run db:migrate
pnpm dev
```

1. Open http://localhost:5173 and create an account. GitHub sign-in appears once `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are set. Email and password accounts exist only in local dev, since squim doesn't verify email addresses; a production build signs in only with GitHub and won't start without it.
2. Add squim's MCP server to your agent. In Claude Code, this repo's `.mcp.json` already registers it as `squim`; elsewhere run `claude mcp add --transport http squim http://localhost:5173/mcp`. Cursor, VS Code and other clients that speak MCP over streamable HTTP work too.
3. Authenticate: in Claude Code run `/mcp` and choose **Authenticate**. The browser opens, you sign in and allow the agent, and from then on it draws as you.
4. Ask the agent for a diagram or a document, e.g. _"Draw our checkout architecture with squim"_ or _"Write our onboarding guide in squim"_, and watch it appear.

`/` lists your diagrams and documents, newest first, and each one is live at its own URL. On a diagram, scroll to zoom, drag to pan, hover a connection or a node to trace its lines through a busy diagram, step back and forward through a diagram's revisions with each one's message and time, tick **Highlight changes** to mark what was added or changed since the revision before (and list what was removed), use **Download SVG** to save the revision you're looking at, and **Present** to show the diagram full screen without the page controls. A document shows its rendered markdown, steps through its revisions the same way and downloads the revision you're looking at as `.md`. **Delete** removes a diagram or document and its whole history for good, after you confirm. Both are private to their owner: other accounts get a not-found, visitors who aren't signed in are sent to sign-in, and two people can use the same key. **Share** adds another squim account as an editor by their email, with access straight away. Editors can do everything the owner can except delete: see earlier revisions, edit through their own agents, change visibility, and add or remove editors. Shared diagrams and documents appear in an editor's overview, in `artifact_find` and in every outline or document header an agent reads with their owner's name, and removing an editor cuts them off immediately, in the browser and through MCP. **Make public** lets anyone with the URL watch the latest revision live and download it as SVG or `.md`, without an account. Visibility and editors can't be changed through MCP, so an agent can't publish or share anything. Public diagrams and documents aren't listed anywhere. **Settings** lists every agent you allowed, with setup steps for connecting a new one; disconnecting one cuts it off immediately. It also downloads all your own and shared diagrams and documents as one zip, each at its latest revision: diagrams as SVG and JSON, documents as `.md`, and deletes your account along with your sessions and agent connections. A diagram or document you own alone goes with it; one with editors passes, with its URL, revisions and visibility, to the editor added first, who becomes its owner (its key gets a numeric suffix if they already use it for the same kind).

In production, set `ORIGIN` to the public HTTPS URL. Agent tokens are bound to `${ORIGIN}/mcp`. To host squim with Docker behind Traefik, follow the [deployment guide](docs/deployment.md).

Diagrams and documents are saved as append-only revisions in SQLite (`DATABASE_URL`, `local.db` by default). Delete the file and run `pnpm run db:migrate` to start fresh.

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) with Svelte 5 runes, [remote functions](https://svelte.dev/docs/kit/remote-functions) (`query.live`) and `adapter-node`
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Better Auth](https://www.better-auth.com) for accounts and the MCP OAuth server (`@better-auth/mcp`, client ID metadata documents and dynamic client registration)
- [elkjs](https://github.com/kieler/elkjs) for layout, [markdown-it](https://github.com/markdown-it/markdown-it) for documents
- SQLite via [Drizzle](https://orm.drizzle.team) and better-sqlite3
- TypeScript, [Tailwind CSS](https://tailwindcss.com) v4, [Zod](https://zod.dev)
