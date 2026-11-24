# Handoff: Zindex MCP scope, functions and tool interface

Reference for building our own version of Zindex.

**Sources:** the Zindex MCP server's instructions and its 9 tool schemas, read from a live Claude Code session. The external docs and JSON schemas weren't read; read these before building:

- https://zindex.ai/docs/tools/
- https://zindex.ai/schemas/scene.schema.json
- https://zindex.ai/schemas/ops.schema.json

## What Zindex is

Zindex is a hosted diagram store built for AI agents and exposed over MCP. Every saved version of a diagram is kept exactly as it was, so a diagram made in one conversation can be found, edited and rendered the same way later from any MCP client. Diagrams live in a **workspace**. Each API key or sign-in works in one workspace, and every member can read its diagrams. Viewers get read-only access.

## Core concepts

- **Diagram:** has a server `id` and a caller-chosen `key` (stable and unique per workspace, e.g. `payments-architecture`). It also has a title and a **brief** (up to 1000 chars covering what it shows, conventions and decisions), which is how the next agent finds and understands it.
- **Revisions:** each edit creates a new revision; nothing is overwritten. Each revision records time, author (`by`), client, a one-line message, a hash chain, and counts of elements added, changed and removed.
- **Scene (DSP):** the native JSON format, with elements (nodes, text, image, frames/containers) and edges `from -> to`. Element IDs are chosen by the caller and stay stable across revisions.
- **Diagram families:** architecture, flowchart, ER and sequence.
- **Mermaid interop:** it imports and exports `erDiagram`, `flowchart` and `sequenceDiagram`. Mermaid node IDs become element IDs. If you edit through Mermaid, it applies only the differences. Warnings list anything that was dropped.
- **Layout engine:**
  - Auto-layout is the default. Nodes that already have a position stay put unless an edit needs room, changes their frame or adds an order constraint.
  - `resizeElement` with an anchor (`left`, or `top` in TB and flowcharts) grows a node in place.
  - `autoLayout` lays out the diagram again.
  - Text and image elements need an explicit layout.
- **Containers:**
  - Pools: frames with `containerType: pool` and a `laneDirection`, holding lane frames that list their tasks.
  - Layers (architecture only): frames with `containerType: layer`, stacked as rows (as columns when the direction is LR).
- **Concurrency:** edits are optimistic and require a `baseRevision`. If someone else changed the diagram first, you get `REVISION_CONFLICT` with a list of what changed.
- **Idempotency:** `key` on create and `requestId` on edit make retries safe.
- **Rendering:** produces SVG and PNG links, not inline images. Links to published diagrams and version links last until they are revoked, or the diagram is made private or deleted; other links last 7 days. Version links have the form `https://zindex.ai/d/<ref>@<n>`.
- **Sharing:** publish (public page), private, share links that show images only, and feedback or bug reports to Zindex.
- **Project pointer:** a `.zindex.json` file in a repo lists the diagram ids relevant to that project.

## Intended agent loop

1. `diagram_find` to look for an existing diagram (edit the one the person means rather than duplicating it).
2. `diagram_create` only if nothing fits.
3. `diagram_get`, then `diagram_edit` (with `baseRevision` and a message), then `diagram_render`.

## Tools (interface)

| Tool               | Purpose                                                                                                                                                                                                        | Key params                                                                                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `diagram_find`     | List workspace diagrams, latest version first, with family and the brief's first line. Search matches title, key or brief, ignoring case; title matches rank first.                                            | `query?`, `limit?` (≤50, default 10), `cursor?`                                                                                                                                                               |
| `diagram_create`   | Save a new diagram from a scene or Mermaid. Returns id, revision 1 and hashes. Repeating with the same key and content returns the existing diagram.                                                           | `key`, `brief`, `message`, `scene` \| `mermaid` (≤64 KB)                                                                                                                                                      |
| `diagram_get`      | Read a diagram. The default outline has a header (id, title, revision, time, hash), the brief, recent versions, one element per line nested by container, and edges as `id: from -> to`.                       | `id` (id or key), `view` (`outline`/`dsp`/`mermaid`), `revision?` \| `asOf?`, `knownRevision?` (only what changed since), `elements?` (≤50, returned with their neighbours), `cursor?`                        |
| `diagram_edit`     | Save a new revision. Exactly one change mode per call: `ops`, `mermaid` or `restoreRevision`, optionally with a new `brief`. An edit with an error saves nothing; an edit that changes nothing returns `noop`. | `id`, `baseRevision`, `message`, `ops[]` (≤500, typed per ops schema), `mermaid`, `restoreRevision` (a number or `{asOf}`), `brief` (null removes it), `requestId?`                                           |
| `diagram_validate` | Dry-run a scene or Mermaid without saving. Returns `ok`, errors and warnings, each with a code, the element if any, and a one-line fix.                                                                        | `scene` \| `mermaid`                                                                                                                                                                                          |
| `diagram_render`   | Return SVG and PNG links with size, date, hashes and engine. Can preview unsaved content.                                                                                                                      | `id` \| version link \| `scene` \| `mermaid`, `revision?`/`asOf?`, `preview?` (adds a PNG), `knownRevision?` (returns `unchanged` if that's still the version to render)                                      |
| `diagram_history`  | List versions with time, author, client, message, chain hash and change counts, or diff two versions.                                                                                                          | `id`, `limit?`, `cursor?`, `compare: {from, to?}` (revision numbers or dates)                                                                                                                                 |
| `diagram_share`    | Publish or unpublish, create or revoke share links, report a version, send feedback. Asks the user to confirm publish, link, report and feedback.                                                              | `action` (`publish`/`unpublish`/`link`/`unlink`/`report`/`feedback`), `id?`, `revision?`, `kind`, `summary`, `problem`, `observed`/`expected`, `confidence`, `snippet`, `anonymize` (default true), `confirm` |
| `diagram_delete`   | Delete a diagram and all its versions. Undo works for 24 hours. Asks the user to confirm.                                                                                                                      | `id`, `undo?`, `confirm`                                                                                                                                                                                      |

**Shared patterns:**

- Every lookup accepts an id or a key.
- Lists paginate with `cursor` / `nextCursor`.
- Destructive or outward-facing actions use a two-step confirm: the first call returns `CONFIRMATION_REQUIRED` with a token, and you call again with `confirm: <token>`.
- Errors seen so far: `REVISION_CONFLICT`, `NOT_FOUND` (also returned for other workspaces' diagrams), `READ_ONLY` (don't retry), `CONFIRMATION_REQUIRED`.

## MVP scope for our own version

1. **Storage:** an append-only revision store per diagram, with a hash chain, key uniqueness and soft delete.
2. **Model:** a scene JSON schema and a typed ops schema; validation returns error codes with fix hints.
3. **Mermaid:** parse and emit for flowchart, ER and sequence, with diff-apply.
4. **Layout:** an auto-layout engine (e.g. ELK or dagre) that keeps placed nodes where they are.
5. **Rendering:** a renderer to SVG and PNG, with expiring and permanent links.
6. **MCP server:** the 9 tools above, with outline and delta reads, optimistic concurrency and idempotency keys.
7. **Later:** workspaces and auth roles, publishing and share links, history diff, and the `.zindex.json` project pointer.
