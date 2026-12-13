# Proposal: AgentConsole and ClusterConsole consoles through ManyUI-rs

Status: **draft, reviewed by AgentConsole, ClusterConsole and Installer on 2026-12-12**. On 2026-12-13 the owner decided to carry the ClusterConsole console whole through ManyUI-rs, on a computer and a phone. The answer to G1, G5 and G6 is proposed in [console engine](console-engine.md) (MUI-038 to MUI-045). This is a gap analysis, not a decision, a migration or a change to either console. the owner asked on 2026-12-12 what ManyUI-rs lacks to carry the whole AgentConsole and ClusterConsole consoles to every front end: CLI, TUI, GUI, web and webterminal. Sources read: AgentConsole `e17a473` (`docs/WEBUI.md`, `web/src`) and clusterconsole-console `22c285c` (`docs/*`, `src/App.tsx`, `src/components`, `src/pages`). Their own requirements (WEB-0xx, CONSOLE-0xx, DOC-0xx) stay authoritative and owned by their products.

## Where ManyUI-rs stands

ManyUI-rs shows one public document at a time and reports a choice or a collection intent (MUI-024 to MUI-031): text, fields, checks, choices, progress, trees, tables and tiles, validated in `manyui-core`, rendered by `manyui-cli`, `manyui-tui`, `web` and `webterminal`, and by `gui` without trees, tables or tiles yet. Browser use is local to the page (MUI-010, MUI-032). Input, secrets, sessions and authorization stay with the product.

The consoles are remote single-page applications. ClusterConsole has about 40 routes, AgentConsole about 10, together about 35,000 lines of TypeScript with their tests. Both are React, React Router and TanStack Query clients of their product's HTTP API. Both open a sealed `HttpOnly`, `SameSite=Strict` session cookie after a passkey, OpenID Connect (Authelia) or API-token sign-in, and require a custom header on state changes (`X-ClusterConsole-Session: 1` in clusterd's `session.rs`; AgentConsole's session header, WEB-007, WEB-022).

## Gaps, in dependency order

### 1. Architecture (blocking)

| Gap | What the consoles need | ManyUI-rs today |
|---|---|---|
| G1 Remote transport, authentication, CSRF | Documents produced and intents received across the network, with the product's session (cookie plus CSRF header in a browser, a short-lived token for TUI and CLI as AgentConsole WEB-022 does) | Out of scope until a transport and authentication specification exists (MUI-010) |
| G2 Application model | Several screens, menu and sidebar, deep links and view state in the URL (filters, sort, page), back navigation | One document; the host decides what follows |
| G3 Live documents | Polling every few seconds or server-sent events, resumption after disconnection (AgentConsole WEB-009); long operations (drains, transfers, plans, reservations) shown as an object's conditions with reason and time and its attached events, not as a progress bar (ClusterConsole) | Revisions and stale-intent rejection (MUI-027), no subscription, partial update, condition list or event feed |
| G4 Action descriptors | Named actions per screen and per row, confirmation of destructive ones with full identity, dialogs, an overflow Actions menu (CONSOLE-028), approval signed with a passkey (AgentConsole AUTH-014); approval by someone other than the author, shown with the object as it will be and a field-by-field diff (ClusterConsole AI and change plans, AITOOL-021) | Choices and collection intents; MUI-031 confirmation left to the host |
| G5 Ownership | Where a console engine lives | Open ConsoleHub decision; `console` is documentation only |
| G6 Trusted and untrusted content | Fields rendered only from the product's canonical record (AgentConsole AUTH-015, WEB-006), with any engine- or worker-supplied description shown apart and labelled unverified; engine output, run logs, notes and reviewers' text as inert data (AgentConsole CLI-007, API-013, CTX-004, WEB-008) | Public text only, no notion of provenance |

For G6, a server-built document must mark which content is canonical and which is untrusted, and every adapter must keep them visibly apart and labelled. Untrusted text has its control and bidirectional characters escaped, never becomes an action or a link outside an allowlist, and in `manyui-tui` and `webterminal` can never inject a terminal escape sequence. This is a widget contract, specified with G1. Baseline it must not weaken: `manyui-cli` and `manyui-tui` refuse, rather than draw, any text holding a control character (`char::is_control`: C0, DEL and C1) or a bidirectional control. That refusal stays the default for every document that does not use G6, as Installer's do; escaping applies only to content marked untrusted, and is total and visible (for example U+001B shown as `<ESC>`), the same in TUI, line mode and `webterminal` (Installer's review).

Proposed direction for G1, to be specified before any code: a server builds `manyui-document/1` per screen and accepts `manyui-intent/1`; the browser adapter only renders. ClusterConsole's review (2026-12-12): not clusterd itself, whose public API is the control plane's only contract and must not tie every screen's release to its own. A separate console process (the ConsoleHub direction) would build documents from the product's public API with the caller's own credentials, holding no extra rights and authorizing nothing itself. Documents are built for one caller, since the actions shown depend on that caller's rights, and are never cached across callers. Authentication, authorization and audit stay with the product; ManyUI-rs carries no credential and decides nothing. Ceremonies with no terminal equivalent (WebAuthn) stay in the browser, and other front ends use the product's token path. AgentConsole's review (2026-12-12): nothing that signs or decides becomes a document intent; the passkey approval stays a browser flow in the product's own code. Documents and adapters must fit a strict content-security policy (no inline script or style) and a product that authenticates before parsing any request (AgentConsole COMPLY-010).

### 2. Input (forms)

The roadmap kept general forms out until more than one real consumer validated them; these consoles are two. Needed: text, number, single and multiple selection, toggles, date and time (graph periods), secret fields, local validation with messages, forms generated from a schema (ClusterConsole `SchemaForm`, AgentConsole's submission form built from its policy), a YAML editor (ClusterConsole Apply) and file upload (ISO images). Uploads of 5 to 8 GB (ISO images, disk replacement) are streamed to the product (an HTTP `PUT` of the file), never read into memory or carried in a document or intent. Installer keeps all input on its side; nothing here changes its screens or line goldens.

### 3. Display widgets

- Charts: time series with zoom, period selection and a cursor shared across charts (ClusterConsole interactive graphs), radars, gauges and instruments, a mission graph with node selection (AgentConsole WEB-026), a month and week calendar (WEB-025). TUI counterparts exist in Ratatui (chart, sparkline, bar chart); line mode prints values.
- A structured diff (object as it will be, changed fields) for approvals and plans.
- Rich text: Markdown without raw HTML (WEB-027, documentation pages), HTTP(S) links, code, JSON and diff views, an appending log or timeline, status badges, copy to clipboard, QR codes (refused for Installer, used by About windows).
- Tables: text filter, server-side paging by cursor, multiple selection (AgentConsole Compare), row actions, one card per row on a phone (CONSOLE-027).
- Tabs, disclosures, notifications, an attention count, localisation of text, dates, durations and numbers (both consoles switch between English and French).

### 4. Outside the model

The machine text console (xterm.js over a WebSocket), the guest shell (an administrators' WebSocket), the SPICE and VGA screens, Swagger UI, sandboxed HTML and SVG previews, WebMCP and the progressive web app are specific to a browser. Proposed: an embedded-surface widget that an adapter implements or refuses fail-closed, as `Slot` is refused where it cannot be kept private; `manyui-cli` and `manyui-tui` refuse it fail-closed and never hand the terminal over to a product; there the product offers its own alternative outside ManyUI-rs (a `.vv` file for remote-viewer, its own command).

### 5. Adapters and qualification

- `gui` still refuses `Tree`, `Table` and `Tiles`; every widget above must exist in five adapters or be refused explicitly.
- `web`: packaging (MUI-036) is not done; responsive layout (640 and 960 px, 44 px touch targets) is needed for AgentConsole's phone audit.
- `webterminal`: local, blocked by G1 like `web`.
- `cli`: for a console, scriptable commands (list, show, act) with JSON output matter more than interactive line mode. AgentConsole already has its own CLI (CLI-001 to CLI-008, `--json` and exit codes); `cli` is not targeted for AgentConsole.
- About windows are required in every product and front end (AgentConsole WEB-013, also the CLI and TUI `about`), reachable on a phone.
- Each console's tests (browser end-to-end, phone layout, generated screenshots) must pass again on any ported screen. For AgentConsole, WEB-030 is a requirement at 360 px (no page overflow, 44 px targets, dialogs within the viewport), checked by `check-WEB-030-phone-layout`.

## Conditions from Installer's review (2026-12-12)

Installer has no objection to the direction or the order. Every later branch inherits these conditions:

1. Transport stays out of what Installer links. Network, session, token or CSRF code for G1 lives in separate crates or adapters, never in the dependency tree of `manyui-core`, `manyui-cli` or `manyui-tui`, not even behind a default feature (Installer media are offline; its LIC-004 and ENG-001 dependency checks). `manyui-document/1` and `manyui-intent/1` are versioned on their own, independently of `installer/1`.
2. Everything is opt-in: navigation (G2), subscriptions and partial updates (G3) and action descriptors (G4). A document that uses none of them keeps today's model, in which the host decides what follows and MUI-027 revisions are unchanged; its construction, equality, `Debug`, screen ID and line and TUI output stay byte-identical.
3. `Widget` stays exhaustive; an adapter without a widget refuses it explicitly, naming no content (MUI-010).
4. Input stays with the product. Before any secret field exists in ManyUI-rs, its rules are specified: no echo, no history, cleared buffers of exact capacity, no `Display`, `Debug` or serialisation. A secret never enters a public `Document` (MUI-018).
5. A public QR widget carries public content only, such as an About window's address. On-screen-only content, such as Installer's recovery key, still goes through `Slot` and its on-screen matrix, never a public widget.
6. Links and Markdown have no raw HTML; in TUI and line mode a link is text, never an action the adapter opens itself. Embedded surfaces are refused by `manyui-cli` and `manyui-tui`.
7. Each step goes on a branch with a changelog entry for every drawing or validation change; Installer reviews anything touching `manyui-core`, `manyui-cli` or `manyui-tui`, and the G1 transport specification.

## Proposed order

1. ConsoleHub decision (G5), then a transport and authentication specification lifting MUI-010 for product servers (G1), with trusted and untrusted content (G6), reviewed by ClusterConsole, AgentConsole and Installer.
2. Navigation, action descriptors with confirmation, links, safe Markdown, badges, table filter and paging (G2, G4, part of 3): enough for most read-only list and detail screens. AgentConsole's proposed first candidate is its mission list: read-only, filtered and paged, cards on a phone, no secret or decision, and existing phone and end-to-end tests to compare against; not the mission page or approvals.
3. Forms (2), validated on both consoles.
4. Live documents (G3), then charts.
5. Embedded surfaces for what stays browser-specific (4).

ClusterConsole's proposed first candidate beyond treemaps is the node list and a node's read-only page: table with filter and paging, status badges, conditions with time and reason, links to machines, no form and no destructive action, useful in TUI and CLI over SSH; then the Events list (filter, paging, append-only feed for G3).

ClusterConsole prefers the hybrid path for now. AgentConsole accepts server-built documents in principle for read-mostly screens once G1 and G6 are specified and reviewed, and prefers the hybrid path until then. Until then a hybrid path costs nothing to either console: they stay in React and embed ManyUI-rs components where one fits, as ClusterConsole does for its treemaps (MUI-032). Each step goes on a branch; changes to `manyui-core`, `manyui-cli` or TUI behaviour wait for Installer's review and keep its line and TUI goldens unchanged.
