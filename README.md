# Newspack Intelligence

Collects and curates intelligence as an **entity graph**, built on the
[newspack-nodes](../newspack-nodes) substrate. It records items from GitHub,
Linear and feeds, links each to the organizations, people and topics it
concerns, and answers questions about them with citations, on the Intelligence
admin page and to agents over MCP.

**Requires** WordPress 6.5, PHP 8.2, and the `newspack-nodes` substrate at 2.165.0
or newer. Below that floor the plugin stays dormant.

## How it works

Connector **Source nodes** (GitHub, Linear, feed) fetch on a schedule inside a
background worker — GitHub and Linear every fifteen minutes, the feeds, each
client's own among them, every half hour — and record each item the graph does
not yet hold as an `item_recorded` event on the `intel:items` stream. Entities, names, identifiers, roles and every person's judgment are
events on the `intel:ontology` stream, which keeps every segment; each watch's
matches and marks are events on the `intel:watches` stream. A **Projector**
replays the three streams into the `intel-graph` SQLite Row_Table.

A **Resolver** links each recorded item to the entities it names, by
identifier, by name and, failing both, by an LLM's named-entity extraction; an
**Extractor** asks the LLM for a summary, a kind, topics, scores and claims; a
**Deduper** clusters copies of one story. When the ontology changes, a
**Reresolver** queues the stored items the change could link anew. A
**Watcher** runs every reader's watches every five minutes, as that reader,
recording each new item a watched lens, entity or collection gains and
emailing it, or a daily digest of it, when the watch asks.

`Intelligence_CI` answers the graph's read commands (search, entity, names, timeline,
related, graph, claims, trends, signals, review, collections, lenses), each reader's
own watches (watches, save_watch, remove_watch, watch_matches, mark_seen) and
its curation commands, which the
Intelligence page sends; the same commands reach agents through the plugin's MCP
door. Nothing is compiled: a person or an agent asks, and the graph answers.
A client CSV, imported on the Settings page or with
`wp newspack-intelligence clients import`, keeps a deployment's clients in
the graph. Restricted items answer only a user granted the
`newspack_intelligence_restricted` capability, on the Settings page or with
`wp newspack-intelligence restricted grant <login>`.
`wp newspack-intelligence items purge --source=<name> --keep=<globs>`
purges a source's recorded items outside the kept key globs; with
`--dry-run` it only counts them.

AI calls go through an OpenAI-compatible **AI API Proxy**, whose url, chat
and decision models and feature a site's lists name, made by one `LLM_Call`
node, `intel:llm`, without blocking the worker: it queues each call
durably, new work ahead of a re-extraction backlog, and answers the
resolver or the extractor when the proxy does. The bearer token is the
entry of the `ai-proxy` Vault group on the proxy's origin, header
`Authorization`, scheme `Bearer`, which the node's Curl lends each call; it
never rides in a message.

## Develop

```bash
composer install && npm install
npm run build          # esbuild the Intelligence page
npm run lint:js && npm run lint:php && npm run lint:phpstan && npm run lint:scss
npx jest               # JS unit tests (local)
cd tests && ../vendor/bin/phpunit --enforce-time-limit   # PHP; needs newspack-nodes active
```

## Docs

- Working guide: [`AGENTS.md`](AGENTS.md) — the build and test commands, the
  seams and item contracts, the file layout, the WordPress surface and the
  release order
- Architecture: [`docs/architecture.md`](docs/architecture.md) — the streams,
  the projection, resolution, extraction, the reads, watches, the Ask,
  curation, the MCP door, the sources, the topologies, the node catalogue and
  the client roster
- Dashboard: [`docs/dashboard.md`](docs/dashboard.md) — the Intelligence
  page's modules, reads and writes, and its composed layouts
- Substrate: `newspack-nodes`, the sibling plugin this one requires
