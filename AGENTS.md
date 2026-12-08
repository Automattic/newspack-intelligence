# AGENTS.md — Newspack Intelligence

Collects and curates intelligence as an entity graph, built on the
`newspack-nodes` substrate (sibling plugin; `Requires Plugins: newspack-nodes`).
It records GitHub, Linear, Slack, P2, Unthread and feed items as events,
links each to the entities it concerns, extracts a summary, topics and claims with an LLM,
and answers questions about them with citations — on the Intelligence admin
page, and to agents through its MCP door. Nothing is compiled: a person or an
agent asks, and the graph answers.

> The design record lives in dndocker (see [References](#references)); where it
> and the code disagree, the code is the authority.

## Workflow discipline (mandatory)

- **TDD always.** Every code-writing turn (main Claude AND subagents) invokes
  `superpowers:test-driven-development` BEFORE writing code: no production code
  without a failing test first — watch it fail, watch it pass.
- **`/code-review` before every commit** (main Claude only; subagents never commit).
- Conventional commits; update `CHANGELOG.md` `[Unreleased]` on every behavior change.
- Never hand-edit version headers — use `./scripts/bump-version.sh`, which also
  rewrites the substrate pin in `.github/workflows/release.yml` to `ref:
  <commit> # v<version>`, the commit that version's tag names, and refuses to
  bump when that version carries no local tag, origin does not carry the same
  tag, or its commit is not on the substrate's `origin/main`.
- Shared React lives in `newspack-nodes/src/shared` only, consumed via the
  `@newspack-nodes/shared` build alias — never a per-plugin `src/shared/` copy.

**Release the substrate first.** CI builds this bundle against the commit
the `ref:` in `release.yml` pins, in a job holding a read-only token, and
publishes it from a separate job that checks out and runs nothing, while a local build resolves the same aliases to the
working tree. When the two disagree the build still succeeds and ships older
shared code, so a green Release workflow proves nothing about which substrate
got bundled. Verify by downloading the published zip and diffing its `build/`
against a local one.

## Build / test

```bash
composer install && npm install
npm run build
npm run lint:js && npm run lint:php && npm run lint:phpstan && npm run lint:scss
npm run lint:types                        # tsc over the sources via tsconfig.check.json
npm run lint:shell                        # shellcheck over pre-push, pre-push.local, scripts/*.sh
npm run lint:deadcode:js                  # knip; GATED in pre-commit (caveat below)
npm run test:js                           # jest (local); test:js:coverage feeds the gate
cd tests && ../vendor/bin/phpunit --enforce-time-limit   # PHP; needs the substrate active
```

`lint:js` is three gates under one name: eslint, `scripts/lint-comments.mjs` (the
80-column inline-comment rule, honoring `@longform`) and `scripts/lint-contract.mjs`,
which fails the build on the substrate ADR violations a correctness review passes
because each of them works — a minted correlation id, a pending-reply registry
or a hook naming a node class by string. `lint:php` pairs phpcs, the ABSPATH guard
sniff among its rules, with the same comment rule. lint-staged adds `scripts/reorder-node-methods.{js,php} --check`,
which orders every top-level class in a staged file: a `Node` subclass takes the
newspaper order, and every other class takes the generic one — the constructor
first, then a topological walk of the call graph. The `*.{js,jsx,ts,tsx}` entry
runs the JS twin and the `*.php` entry the PHP one; the `includes/**/*.php`
entry runs the PHP twin a second time over the same files, with the same
`--check`, so it adds nothing.

PHPUnit runs from `tests/`, and the static tools run on the host. The test
bootstrap loads WordPress's own `WP_HTML_Tag_Processor` and `WP_Http`, which
the feed reads a home page with, from the WordPress install `WP_ABSPATH`
names, and refuses to start without it; `scripts/pre-push.local` sets it for
the push:

```bash
cd tests && WP_ABSPATH=<wordpress root> ../vendor/bin/phpunit --enforce-time-limit
```

`phpunit.xml` sets `enforceTimeLimit="true"` and `defaultTimeLimit="10"`, so a
test aborts at ten seconds with or without `--enforce-time-limit`, and
`failOnRisky="true"` beside `failOnWarning="true"` makes a breach exit 1 beneath
PHPUnit's own `OK, but there were issues!` line, which the push reads as a
failure. A class never buys more
with `#[Medium]` or `#[Large]`, because a test must not wait in real time — it
drives a seam, as the substrate's curl seams, `Core::$clock` and
`Event_Framework::$sleep` are there for.

After adding or renaming a Node class, regenerate the classmap (`make_node` and
the console palette read it): `composer build:autoloaders` (= `composer
install --optimize-autoloader`) or `composer dump-autoload -o`.

**The substrate floor is a handshake, and a floor set too LOW is the dangerous
error.** The loader calls `Bootstrap::version_at_least( '2.165.0' )` and stays
dormant below it. Against a substrate between a too-low floor and the real one
the handshake passes, the plugin activates, and it then fatals on the missing
method — the one outcome the gate exists to prevent. `CHANGELOG.md` records why
each floor was raised.
`scripts/check-substrate-floor.sh` derives the floor the plugin's PHP needs, from
every substrate method, constant, static property, class, interface and trait
it reaches, through PHPStan's type resolution, and compares it to the declared
one. It reads PHP and not bundles, so when only a bundled dashboard reaches a
substrate API, the maintainer raises the floor by hand. `scripts/lint-docs.sh` fails the push when the
number in this file and the number in the loader disagree. Change both together.

**`@wordpress/*` is pinned to the `wp-7.0` dist tag — never bump it to close an
advisory.** Each runtime package is declared exactly, no caret, and `scripts/lint-wp-pin.mjs` fails the push when a declaration carries a range or the lock resolves it elsewhere. A caret lets every lock climb to trunk while the declaration still reads as the tag, and `npm ci` then builds against the climb. Transitive `@wordpress/*` packages still float within the ranges the family's own manifests declare; the build externalizes those too. Every declared runtime version IS its `wp-7.0` tag: `components 32.2.1`, `element
6.40.1`, `i18n 6.13.1`, `icons 11.7.1` — the newest tag npm publishes for the family,
one minor behind the WordPress 7.1 both containers run. The substrate build-kit externalises `element`, `api-fetch`,
`components`, `blocks`, `block-library`, `i18n` and `data` to the `wp.*` globals,
so npm's copy of those never ships. `@wordpress/icons` is deliberately absent from
that map: it publishes no runtime global, so an import of it bundles the icons it
uses. `@wordpress/dataviews` (12.0.1, its `wp-7.0` tag) is imported by its
plain specifier and externalised to the substrate's `newspack-nodes-dataviews`
handle, one copy the substrate ships, so the page bundle carries none of it
and its asset file names that handle, which `Admin::enqueue_react_page()`
enqueues with its stylesheet. For an externalised package a bump delivers no new code at all — it moves
the API you compile, lint and type-check against AHEAD of the one the browser is
handed. A component changed or removed between majors then builds clean, passes
eslint and jest, and breaks at runtime, with nothing mechanical to catch it. Check
`npm view @wordpress/<pkg> dist-tags --json` against `wp core version` before
proposing any bump, and move the whole family together only when the WordPress
target itself moves. A Dependabot advisory reachable only PAST the pin gets
dismissed, not bumped. npm `overrides` cannot scope around it, because npm
matches an override by package NAME anywhere in the tree: a top-level override and
one nested under `@wordpress/components` alike downgrade the `@wordpress/*`
packages that legitimately require the newer transitive dependency.

`lint:deadcode:js` (knip) runs in pre-commit on staged JS. knip's jest plugin is
off and tests are excluded as consumers, so any export or module reachable only
from its own test reads as dead — the same rule phpstan-deadcode applies on the
PHP side; mark such an export `@testonly` in the docblock. Most findings are
public API or test seams, not dead code; verify every call path first. knip also
cannot parse JSX in a `.js` file, which drops that file's `import()` expressions:
any `lazy( () => import( './X' ) )` target must be listed as `entry` in
`knip.json` or it reads as an unused file.

Deploy — build the zip first (`npm run release:archive`), then install
`release/newspack-intelligence.zip` however the target site installs plugins.
Every installer, `setup/newspack-intelligence.sh` included, installs the zip that
is already there rather than building one, so a skipped build ships stale code —
and PHPUnit cannot catch it, because the suite runs from the source mount.

### Git hooks

Hooks are the tracked files in `scripts/` (`pre-commit`, `commit-msg`, `pre-push`),
reached via `core.hooksPath`, which `composer install` sets:

```bash
git config core.hooksPath scripts    # what composer's post-install-cmd runs
```

A clone that never ran `composer install` has no hooks. `pre-commit` first runs
`scripts/sync-shared-scripts.sh`, refreshing this plugin's copy of the shared
tooling from `../newspack-nodes/scripts/` when that sibling is checked out — edit
shared scripts THERE, not here. `pre-commit` then runs the private-data gate
over the staged diff, and `commit-msg` over the message, because
`scripts/pre-push.local` sets `PRIVATE_DATA_GATE=1`. `pre-push` is a shared
script too; this plugin adds no
gate of its own, so its `scripts/pre-push.local`, which the shared hook sources
and the sync never touches, holds the container constants the hook requires and
`PRIVATE_DATA_GATE=1`, which turns the private-data gate on.

`pre-push` runs the JS suite with coverage, its per-file 90% gate, the
private-data gate `scripts/lint-private-data.py` over every pushed commit,
`scripts/lint-docs.sh`, `scripts/lint-wp-pin.mjs` and
`scripts/check-substrate-floor.sh` on every push, including a docs-only one:
jest can break
from a sibling shared-runtime change this push never touched, and lint-docs is the
grep gate keeping this file in step with the runtime. Everything else is scoped to
the file types in the push range — PHP adds `lint:php`, the container deploy, the
PHPUnit coverage suite and the per-class 90% gate; JS and SCSS add their linter
and a build. The two coverage gates hold every JS file and every PHP class at 90%.

## Architecture

Everything the graph knows is an event on one of four streams. The sources
record items; the resolver, the extractor and the deduper record what they
make of each; the seed, the client import, people and agents record the
ontology and every judgment, each reader's watches among them; the watcher
records what each watch matched and how far it has delivered, and each
reader the matches they have seen; and each reader's questions and their
answers ride the fourth. The projector replays the four streams into one
SQLite Row_Table, which every read queries and the streams can rebuild.

`docs/architecture.md` walks the graph section by section. Read the
section for what you change before changing it, and update it in the same
commit:

- Streams, Projection and Rebuilding, before you change an event kind, a
  stream's retention, the `Intel_Graph` schema or its version.
- Resolution, Model calls, Extraction, Dedup and Re-resolution, before you
  change the resolver, `intel:llm`, the extractor, the deduper or the
  reresolver.
- Reads, Health, Signals, Watches, Briefing, Watcher, Ask, Trace,
  Restricted tier, Curation and MCP door, before you change an
  `intelligence` CI command, its role or tier gate, a watch or its email,
  the Ask, or the door.
- Seeding and Evaluation, before you change the ontology seed or
  `wp newspack-intelligence eval`.
- Collect and Purging items, before you change a source, a connector or
  `items purge`.
- Topologies and Nodes, before you change a `.tsl` file, a node type, its
  arguments or its commands. Nodes holds the rule that every
  `Intelligence_CI` command declares its role and no handler checks one
  of its own.
- Client roster, before you change the client import or the CSV upload.

`docs/dashboard.md` maps every module of the Intelligence page's bundle,
`src/intelligence/`, with its reads, its writes and the composed
layouts. Read it before you change the page, a block or a layout.

**Seams and the model-call contract.** Each seam is a static `?\Closure`
replacing ONE call so the branches around it still run as production code.
Every fetch, each source's and every model call `intel:llm` makes, goes
through the substrate's own curl seams, `Event_Framework::$curl_dispatch`
and `Curl_Node::$curl_result`, which `tests/support/drives-curl.php`
drives: it completes a transfer by its url, or by its dispatch order
(`complete_nth()`) where every request shares one url, as model calls do.
`Intel_Graph_Row_Schema::$read_rows` and `Resolver::$similar_text` serve the
projection read and the fuzzy step's scoring, and `Watcher_Node::$wp_mail`
the one `wp_mail()` call every watch email goes through. A caller's tests
stand `tests/support/llm-answering-sink.php` in for `intel:llm`, a sink
answering each request TO its FROM at once. Both callers of `intel:llm`,
the extractor and the resolver's NER step, catch every `Throwable` their
answer's handling raises, re-throwing `Worker_Should_Stop` first (substrate
ADR-14), and park the item's retry, because an answer lands from Curl's
completion, where nothing above catches, and a throw there would end the
worker. `Source_Node` and `LLM_Call_Node` share their Curl and Frontier
half through `Owns_Curl_Frontier`: the constructor, the owned Table, Curl
built under the vault group with a `configure_curl()` hook, the rebuild on
a new group, `send_curl()`, which records a request in flight and hands
Curl its TM_STRUCT keyed by its subject, `abandon()`, which lets one go,
`settled()`, which takes an answer by its KEY when its FROM is the one the
node minted, and the clean stop's sweep. Each keeps its own contract for a
send Curl throws on, by design: `Source_Node` abandons it and rethrows,
since its pass logs and publishes the failure, and `LLM_Call_Node`
abandons it and answers its caller an error, since a caller is waiting. The AI API Proxy's bearer token never rides in a message: it is
the `ai-proxy` Vault group's entry on the origin of the url the site's
`set_api_url` names, with `auth_header` `Authorization` and `auth_scheme`
`Bearer`, which `intel:llm`'s Curl sibling lends each call.

### The item contract

An item's row is written once, so a longer body reaches it only through
`item_grown`, an items-stream kind carrying the `item_recorded` fields, which
projects as `set`: `Sqlite_Arm` keeps the row's id and the `AFTER UPDATE`
trigger keeps `items_fts` in step. Its one minter, `Context_A8C_Linear_Node`,
writes the stored row's own fields, its first retrieval among them, with the
longer body, and only when that is longer in bytes than the stored body and
than any it has written in this process, so a body cannot shrink: `set` has
no such guard of its own, so that check is the guard. The resolver acts on
`item_recorded` alone, so a grown item spends no NER and no extraction until
`ontology reextract` asks. A plain repeat of `item_recorded` stays `ignore`.

`Source_Node::normalize_item()` mints every item as the `item_recorded` fields
`{item_key, source, tier, url, title, body, item_ts, retrieved_ts}`, `source`
the class's `SOURCE`: `item_key`
namespaced `"{source}:{raw id}"`, the key dedup reads, a client feed's raw id
led by its domain (`feed:<domain>:<guid>`); `body` cut at
`MAX_BODY_BYTES` (65,536) on a UTF-8 character boundary; `item_ts` 0 when the
connector's date string will not parse; `retrieved_ts` the worker's tick
clock in whole seconds, `Intel_Event::now()`, as every reader takes it.
`record()` dates an item stamped after its retrieval at its retrieval, as
it writes the event and after every source's own date filter has run, so
a feed's day-ahead window still refuses a far-future stamp: an item cannot
have happened after it was read, and a clock or a zone its producer got
wrong would otherwise file it in a bucket that every read leaves out. An `item_grown`
carries the stored fields, so it keeps what the record wrote.
`record()` refuses an item whose `item_key` runs past
`Graph_Curation::ITEM_KEY_BYTES` (512) as the stream writes it, JSON-escaped
(`Graph_Curation::written_bytes()`), with a rate-limited line naming the
source, the key's length and the key cut to 64 bytes through
`Core::terminal_safe()`, so a record naming it never outgrows one line; it counts
as refused and is remembered, so a process refuses it once. It wraps each
in `Intel_Event::machine_event()` under the actor `machine:source:{name}@{plugin
version}`, with the plugin version as its `config_version`.

## Layout

| Path | What |
|------|------|
| `newspack-intelligence.php` | Bootstrap: substrate handshake, topology registration, admin menus and the Settings page's admin-post helpers, WP-CLI and its `before_invoke:nodes doctor` warning, the `Intelligence_CI` mount, the MCP door's `wire()` |
| `includes/` (streams) | `Intel_Event`, `Intel_Event_Writer_Node`, `Projector_Node`, `Intel_Graph_Row_Schema`, `Url_Canon`, `Ontology_Seed` and its `Seed_Refused`, `Stream_Writer`, the `Emits_Struct` trait |
| `includes/` (collect) | `Source_Node` and its six connectors; `Context_A8C_Source_Node`, its three local connectors and `Context_A8C_Token`, the process's hold on the relay's token |
| `includes/` (resolve) | `Entity_Index`, `Resolver`, `Resolver_Node`, `Extractor_Node`, `Deduper_Node`, `Reresolver_Node` |
| `includes/` (clients) | `Client_Importer`, the `Client_Roster` interface, `Graph_Client_Roster`, `CSV_Parser`, `Clients_Settings` |
| `includes/` (LLM) | `LLM_Call_Node`, every model call; the `Asks_Model` trait, its callers' half; `Prompts`, the requests' messages and the parse of their replies; `Operator`, who runs the deployment and what it tracks, which the prompts and the page name; the `Owns_Curl_Frontier` trait, the Curl and Frontier half it shares with `Source_Node` |
| `includes/` (service) | `Intelligence_CI_Node`, `Intelligence_Blocks`, `Intelligence_Briefing`, `Intelligence_Health`, `Intelligence_Mcp_Door`, `Graph_Query`, `Graph_Curation`, `Graph_Watches`, `Graph_Trace`, `Intel_Tiers`, `Restricted_Settings`, `Worker_Route`, `uninstall-cleanup.php` |
| `includes/` (watches) | `Watcher_Node` |
| `includes/` (ask) | `Ask_Node`, the Ask's worker half; `Graph_Asks`, its `ask` and `ask_result` commands; `Ask_Prompts`, its two prompts and the parse of their replies |
| `includes/cli/` | `Clients_CLI_Command` — `wp newspack-intelligence clients import <csv>`; `Items_CLI_Command` — `wp newspack-intelligence items purge`, and `items exclude <item> [--why=]`, `items include <item>` and `items excluded [--limit=]`, each running the `intelligence` CI's command through `dispatch()` on the mounted request graph as the MCP door does, exclude and include refusing a run with no `--user`, since an exclusion records who made it, and `excluded` printing one tab-separated, terminal-safe line per item: key, title, URL, who, when (UTC) and why; `Ontology_CLI_Command` — `wp newspack-intelligence ontology seed [<file>]`, `ontology reresolve`, `ontology reextract` and `ontology reproject`; `Restricted_CLI_Command` — `wp newspack-intelligence restricted grant <login>`, `restricted revoke <login>` and `restricted list`; `Eval_CLI_Command` — `wp newspack-intelligence eval <file>`; the `Refuses_Root` trait they share |
| `topologies/` | The `.tsl` node-graph topologies |
| `layouts/` | Each composed page's default layout, `briefing.html`, `lens.html`, `entity.html` and `graph.html` |
| `examples/` | The fictional ontology seed and eval labels, the shapes a deployment starts its own from |
| `src/intelligence/` | The Intelligence page's React bundle |
| `tests/` | PHPUnit (`unit/` + `bootstrap.php` + `support/` + `run-coverage.sh`; `integration/` exists but is empty) |
| `scripts/` | Git hooks, the shared tooling copies, `bump-version.sh`, `build.mjs`, the lint and coverage gates |

## WordPress surface

Nothing here is registered until the substrate handshake passes, and the plugin
declares no hook or filter of its own for others to extend.

- **Admin pages.** `Intelligence`, a top-level menu at position 58.6 with the
  slug `newspack-intelligence`, gated on
  `Newspack_Nodes\Capabilities::can( Capabilities::READ )` and registered under
  the capability `READ` maps to. Its bundle is enqueued on
  `admin_enqueue_scripts` for its own hook suffix,
  `toplevel_page_newspack-intelligence`, and no other — WordPress refuses the
  page to a caller without the menu's capability before that hook runs —
  through `Admin::enqueue_react_page()`, which no-ops when
  `build/intelligence/index.js` is absent. `Newspack Intelligence` under
  Settings, which hosts the client-CSV upload and the "Restricted access"
  section, is gated, rendered and
  registered the same way on `Capabilities::MANAGE`, which applies the
  `allowed_users` list.
- **Filter.** `newspack_nodes/overlay_pages` — declares the Intelligence
  page to the substrate overlay-page registry.
- **Action.** `newspack_nodes/request_graph_ready` — mounts `Intelligence_CI`
  into each request graph, idempotently.
- **Admin-post.** `newspack_intelligence_import_clients` handles the CSV
  upload, refusing a caller `Capabilities::can( MANAGE )` refuses or a failed
  nonce, and redirects with `clients_imported=1`, which an `admin_notices`
  callback turns into the success notice. `handle_admin_post()` discards
  `import_path()`'s counts, so that redirect is unconditional: an unreadable
  temp file, a first header other than `Site ID`,
  or a file yielding no valid rows still reports success while importing
  nothing. `newspack_intelligence_grant_restricted` and
  `newspack_intelligence_revoke_restricted` grant and revoke restricted
  access to the posted login, then return to the page; a refused change
  dies naming why. All three open on `admit_settings_post()`, which refuses
  a caller below MANAGE or whose nonce for its own action fails, build
  their forms on `open_settings_form()` and return through
  `return_to_settings()`, the three helpers the plugin file declares beside
  the Settings page they serve.
- **Capability.** `newspack_intelligence_restricted`, a user capability
  granted per user, adds the restricted tier to every read (see Restricted
  tier in `docs/architecture.md`). Nothing in this plugin grants it but an operator.
- **REST.** `POST /wp-json/newspack-intelligence/v1/mcp`, the MCP door, which
  the substrate's `Mcp_Door` serves and declares as an OAuth resource on
  `newspack_nodes/oauth_resources`.
- **Email.** The watcher sends a watch's owner, at their own address, an
  email of new matches when the watch asks for one and one digest a day
  from 13:00 UTC, through `wp_mail()`; nothing else in the plugin sends
  mail.
- **Uninstall.** Plugin delete removes every `newspack_intelligence_` option row
  and its transient variants and strips `newspack_intelligence_restricted`
  from every user's own grant, on every site of a multisite, with or
  without the substrate active, and
  `delete_tables()` removes the SQLite files, WAL files included, of
  every Row_Table the plugin's own topologies declare with the `Intel_Graph`
  schema and of every `{name}:frontier` Table their sources own, on every
  partition — under a base directory this install
  configured, never the default one every unconfigured install shares. The
  substrate's uninstall removes the streams with the rest of its runtime
  tree. Deactivation removes nothing.

## References

- Substrate: [`newspack-nodes`](../newspack-nodes) (+ its `AGENTS.md`)
- Design record, in `dndocker/docs/superpowers/`; the code is the authority where
  the two disagree:
  - `specs/2026-10-24-intelligence-entity-graph-design.md` — the entity graph:
    the two streams, the projection, resolution, curation, the MCP door and
    the later phases, executed by
    `plans/2026-10-24-intelligence-entity-graph-phase1.md`, with the substrate
    halves in `plans/2026-10-24-nodes-partition-keep-everything.md` (the
    ontology stream's retention) and `plans/2026-10-24-nodes-mcp-door.md`
    (the door)
  - `specs/2026-10-29-intelligence-signals-watches-design.md` — signals,
    watches, the watcher and its email
  - `specs/2026-07-16-newspack-intelligence-rebrand-design.md` — the rename
  - `specs/2026-07-29-intelligence-actions-v7-design.md` — the release workflow
  - `specs/2026-06-15-*-floorplan-design.md` and
    `specs/2026-06-15-*-ai-core-design.md` — the digest
    pipeline the entity graph replaced, executed by
    `plans/2026-06-15-*-foundation.md` and `plans/2026-06-15-*-ai-core.md`
  - `specs/2026-07-06-ai-newsletter-topology-config-migration-design.md` — why
    node config lives in the topology commands
