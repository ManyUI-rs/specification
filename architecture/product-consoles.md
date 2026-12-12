# Proposal: AgentConsole and ClusterConsole consoles through ManyUI-rs

Status: **draft for review**. This is a gap analysis, not a decision, a migration or a change to either console. the owner asked on 2026-12-12 what ManyUI-rs lacks to carry the whole AgentConsole and ClusterConsole consoles to every front end: CLI, TUI, GUI, web and webterminal. Sources read: AgentConsole `e17a473` (`docs/WEBUI.md`, `web/src`) and clusterconsole-console `22c285c` (`docs/*`, `src/App.tsx`, `src/components`, `src/pages`). Their own requirements (WEB-0xx, CONSOLE-0xx, DOC-0xx) stay authoritative and owned by their products.

## Where ManyUI-rs stands

ManyUI-rs shows one public document at a time and reports a choice or a collection intent (MUI-024 to MUI-031): text, fields, checks, choices, progress, trees, tables and tiles, validated in `manyui-core`, rendered by `manyui-cli`, `manyui-tui`, `web` and `webterminal`, and by `gui` without trees, tables or tiles yet. Browser use is local to the page (MUI-010, MUI-032). Input, secrets, sessions and authorization stay with the product.

The consoles are remote single-page applications. ClusterConsole has about 40 routes, AgentConsole about 10, together about 35,000 lines of TypeScript with their tests. Both are React, React Router and TanStack Query clients of their product's HTTP API, signed in through Authelia (OpenID Connect) and passkeys, with a session cookie and a CSRF header.

## Gaps, in dependency order

### 1. Architecture (blocking)

| Gap | What the consoles need | ManyUI-rs today |
|---|---|---|
| G1 Remote transport, authentication, CSRF | Documents produced and intents received across the network, with the product's session (cookie plus CSRF header in a browser, a short-lived token for TUI and CLI as AgentConsole WEB-022 does) | Out of scope until a transport and authentication specification exists (MUI-010) |
| G2 Application model | Several screens, menu and sidebar, deep links and view state in the URL (filters, sort, page), back navigation | One document; the host decides what follows |
| G3 Live documents | Polling every few seconds or server-sent events, resumption after disconnection (AgentConsole WEB-009) | Revisions and stale-intent rejection (MUI-027), no subscription or partial update |
| G4 Action descriptors | Named actions per screen and per row, confirmation of destructive ones with full identity, dialogs, an overflow Actions menu (CONSOLE-028), approval signed with a passkey (AgentConsole AUTH-014) | Choices and collection intents; MUI-031 confirmation left to the host |
| G5 Ownership | Where a console engine lives | Open ConsoleHub decision; `console` is documentation only |

Proposed direction for G1, to be specified before any code: the product's server builds `manyui-document/1` per screen and accepts `manyui-intent/1`; the browser adapter only renders. Authentication, authorization and audit stay with the product; ManyUI-rs carries no credential and decides nothing. Ceremonies with no terminal equivalent (WebAuthn) stay in the browser, and other front ends use the product's token path.

### 2. Input (forms)

The roadmap kept general forms out until more than one real consumer validated them; these consoles are two. Needed: text, number, single and multiple selection, toggles, date and time (graph periods), secret fields, local validation with messages, forms generated from a schema (ClusterConsole `SchemaForm`, AgentConsole's submission form built from its policy), a YAML editor (ClusterConsole Apply) and file upload (ISO images). Installer keeps all input on its side; nothing here changes its screens or line goldens.

### 3. Display widgets

- Charts: time series with zoom, period selection and a cursor shared across charts (ClusterConsole interactive graphs), radars, gauges and instruments, a mission graph with node selection (AgentConsole WEB-026), a month and week calendar (WEB-025). TUI counterparts exist in Ratatui (chart, sparkline, bar chart); line mode prints values.
- Rich text: Markdown without raw HTML (WEB-027, documentation pages), HTTP(S) links, code, JSON and diff views, an appending log or timeline, status badges, copy to clipboard, QR codes (refused for Installer, used by About windows).
- Tables: text filter, server-side paging by cursor, multiple selection (AgentConsole Compare), row actions, one card per row on a phone (CONSOLE-027).
- Tabs, disclosures, notifications, an attention count, localisation of text, dates, durations and numbers (both consoles switch between English and French).

### 4. Outside the model

The machine text console (xterm.js over a WebSocket), the SPICE screen, Swagger UI, sandboxed HTML and SVG previews, WebMCP and the progressive web app are specific to a browser. Proposed: an embedded-surface widget that an adapter implements or refuses fail-closed, as `Slot` is refused where it cannot be kept private; on TUI and CLI the product offers its own alternative (a `.vv` file for remote-viewer, a terminal handed over to the product).

### 5. Adapters and qualification

- `gui` still refuses `Tree`, `Table` and `Tiles`; every widget above must exist in five adapters or be refused explicitly.
- `web`: packaging (MUI-036) is not done; responsive layout (640 and 960 px, 44 px touch targets) is needed for AgentConsole's phone audit.
- `webterminal`: local, blocked by G1 like `web`.
- `cli`: for a console, scriptable commands (list, show, act) with JSON output matter more than interactive line mode.
- Each console's tests (browser end-to-end, phone audit, generated screenshots) must pass again on any ported screen.

## Proposed order

1. ConsoleHub decision (G5), then a transport and authentication specification lifting MUI-010 for product servers (G1), reviewed by ClusterConsole, AgentConsole and Installer.
2. Navigation, action descriptors with confirmation, links, safe Markdown, badges, table filter and paging (G2, G4, part of 3): enough for most read-only list and detail screens.
3. Forms (2), validated on both consoles.
4. Live documents (G3), then charts.
5. Embedded surfaces for what stays browser-specific (4).

Until then a hybrid path costs nothing to either console: they stay in React and embed ManyUI-rs components where one fits, as ClusterConsole does for its treemaps (MUI-032). Each step goes on a branch; changes to `manyui-core`, `manyui-cli` or TUI behaviour wait for Installer's review and keep its line and TUI goldens unchanged.
