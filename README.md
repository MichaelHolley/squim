# squim

A live diagram canvas for AI agents. An agent describes a diagram through MCP: boxes, groups, connections and what they mean. Squim lays it out and draws it in your browser as it happens. Every edit appears instantly and animates into place, so you watch the diagram take shape while the agent works.

![A sample e-commerce architecture diagram drawn by squim](docs/hello-world.svg)

## What makes it different

- **Live.** Open the canvas once and leave it open. New revisions stream in, so there are no render links to click and no images to reload.
- **Good-looking by default.** Agents choose _meaning_, not pixels: a shape (`cylinder` for a database, `diamond` for a decision) and a tone (`blue`, `green`, …). Squim owns the layout and the visual style, so every diagram is consistent and readable.
- **Built for agents.** Agents edit with small, typed operations against a revision number. A bad edit saves nothing and returns every problem with a fix hint. Two agents editing at once get a conflict instead of overwriting each other's work.
- **Nothing is lost.** Every edit creates a new revision; earlier versions are kept.

## How it works

```
agent ──MCP──▶ /mcp ──▶ validate ops ──▶ auto-layout (ELK) ──▶ revision store
                                                                      │
browser ◀── animated SVG canvas ◀── live stream (query.live) ◀────────┘
```

### MCP tools

| Tool             | What it does                                                        |
| ---------------- | ------------------------------------------------------------------- |
| `diagram_find`   | List diagrams, most recently edited first, optionally filtered      |
| `diagram_create` | Create a diagram from a full scene; returns the live canvas URL     |
| `diagram_get`    | Read a diagram as a compact outline, including its current revision |
| `diagram_edit`   | Apply a batch of operations on top of a known revision              |
| `diagram_export` | Render a diagram as a standalone SVG, with its download URL         |

Diagrams are built from **nodes** (shapes: `rect`, `pill`, `ellipse`, `diamond`, `cylinder`, `note`), **groups** (which can be nested) and **edges** (optional label, optional labels at the start and end such as cardinalities, solid or dashed, arrow at the end, both ends or neither). There are six tones: `neutral`, `blue`, `green`, `amber`, `rose` and `violet`. Layout is always automatic, left to right or top to bottom. To steer it, an edge can be laid out reversed, which puts its target earlier in the flow without changing what the edge means.

**Icons.** A node can carry a symbol by key, drawn above its label in the node's tone. Squim ships a curated set of about 300 icons: concepts such as `server`, `database`, `queue`, `user` and `lock` (from [IBM Carbon](https://carbondesignsystem.com/elements/icons/library/)) and technologies such as `kubernetes`, `postgresql`, `redis` and `stripe` (from [Simple Icons](https://simpleicons.org)). Agents pick from the list in the tool schema, so they can't use a key that doesn't exist. Icons are bundled and inlined, so exported SVGs need no network. Edit the list in `scripts/build-icons.mjs` and run `pnpm run icons`.

## Getting started

```sh
pnpm install
cp .env.example .env   # then set BETTER_AUTH_SECRET (32+ random characters)
pnpm run db:migrate
pnpm dev
```

1. Open http://localhost:5173. The canvas follows whichever diagram was edited most recently; `/d/<key>` shows a specific one. Scroll to zoom, drag to pan, and use **Download SVG** to save the revision you're looking at (`/d/<key>.svg`).
2. Connect an MCP client to `http://localhost:5173/mcp` (streamable HTTP). In Claude Code, this repo's `.mcp.json` already registers it as `squim`; approve it when prompted.
3. Ask the agent for a diagram, e.g. _"Draw our checkout architecture with squim"_, and watch it appear.

Create an account at `/sign-up`; GitHub sign-in appears once `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are set. Diagrams aren't tied to accounts, so anyone with the URL can read and edit them.

Diagrams are saved as append-only revisions in SQLite (`DATABASE_URL`, `local.db` by default). Delete the file and run `pnpm run db:migrate` to start fresh.

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) with Svelte 5 runes, [remote functions](https://svelte.dev/docs/kit/remote-functions) (`query.live`) and `adapter-node`
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [elkjs](https://github.com/kieler/elkjs) for layout
- SQLite via [Drizzle](https://orm.drizzle.team) and better-sqlite3
- TypeScript, [Tailwind CSS](https://tailwindcss.com) v4, [Zod](https://zod.dev)
