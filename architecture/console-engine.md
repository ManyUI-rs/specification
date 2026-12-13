# Design: whole product consoles through ManyUI-rs, on computer and phone

Status: **reviewed**: approved by Installer and AgentConsole on 2026-12-13; not implemented. Installer approved the direction on 2026-12-13, with its points folded in (opt-in layout, history outside the renderers, path checks, defaults of provenance marks, no secret in documents). ClusterConsole gave the facts used in MUI-041 and MUI-042, and leaves ownership, order and size budget to the owner. AgentConsole confirmed itself as a consumer (its WEB-031), prefers the client-side engine, and its conditions are folded in: native token handling (CLI-004), passkey grants handed to the browser (AUTH-014), complete canonical approval views (WEB-006, AUTH-015), inert previews (WEB-008), rate limits and cursors (WEB-009). Its engine is `crates/console-engine` in AgentConsole.

the owner's decisions of 2026-12-13 for ClusterConsole:
- the engine is a crate in the `clusterconsole-console` repository, owned by ClusterConsole;
- the order is the node list, a node's page, then Events, then the other pages one by one;
- the engine's WebAssembly module has a budget of 512 KiB compressed. It records two decisions by the owner, made on 2026-12-13 in answer to the [gap analysis](product-consoles.md):

- The ClusterConsole console is carried whole through ManyUI-rs (the ConsoleHub direction), not only its treemap.
- ManyUI-rs must serve a computer and a phone alike.

This document answers G1 (transport and authentication), G5 (where a console engine lives) and G6 (trusted and untrusted content), and sets the device rules. It changes no product, pin or wire protocol. Requirements MUI-038 to MUI-045 in the [specification](../specification.md) carry its normative part.

## Decision proposed: a sans-IO console engine in every front end

A product's console becomes a **console engine**: a Rust library, owned by the product (ClusterConsole: a crate in `clusterconsole-console`; AgentConsole: `crates/console-engine`), that:

- turns the product's public API responses into public ManyUI documents, one view per route, built for the caller;
- turns the caller's intents into public API requests.

It performs no I/O itself. Its requests, responses, subscriptions and timers go through ports that the front end implements.

```text
                 product public API (the only network protocol)
                     ▲  HTTPS, the product's own authentication
                     │
  ┌──────────────────┴─────────────────────────────────────────────┐
  │ host: performs requests with the caller's credentials          │
  │   browser: fetch, same-origin session cookie + CSRF header     │
  │   terminal, GUI, CLI: bearer token from the product's token path│
  ├────────────────────────────────────────────────────────────────┤
  │ console engine (product, sans-IO): API data → views; intents → requests │
  ├────────────────────────────────────────────────────────────────┤
  │ manyui-app (MIT, sans-IO): routes, ports, revisions             │
  │ manyui-core: documents, validation, focus                       │
  ├────────────────────────────────────────────────────────────────┤
  │ adapter: web (computer, phone) · webterminal · gui · tui · cli  │
  └────────────────────────────────────────────────────────────────┘
```

The same engine runs in two forms:

- compiled to WebAssembly in the browser, for `web` on a computer or a phone, and for `webterminal`;
- natively in `gui`, `tui` and `cli`.

The engine is the same code in all five front ends, so a view is the same document everywhere. Only its drawing adapts to the device.

### Why not a console server

Both reviewed shapes keep clusterd out of the console, as ClusterConsole asked. A separate console server that builds documents for browsers was the earlier direction. It has these costs:

- It sees and relays each caller's session cookie or token to the product: a new place where credentials live, to be audited and hardened.
- It needs its own transport, CSRF and resumption protocol (the old G1), and its own service, deployment and availability.
- Its documents must never be cached across callers.

The sans-IO engine has none of these costs:

- **Protocol**: the product API is already versioned, authenticated and audited, and stays the only protocol (MUI-010 is met without a new one).
- **Credentials**: the browser keeps its `HttpOnly` cookie as today. Terminal front ends use the product's existing token path (`clusterctl`'s). The engine never holds a credential.
- **Serving**: nothing new is served. ClusterConsole's static assets (`console_dir`) gain a `.wasm` file.
- **Front ends**: a TUI over SSH and a phone use the same engine.

Costs, stated:

- The engine ships to clients. It holds no secret, and the API decides everything, so this exposes only what the React console already exposes.
- The browser package grows. Each engine has a budget, in MUI-036's style (ClusterConsole: 512 KiB compressed), and the engine is loaded per product.

A server remains possible later as just another host of the same engine, with no change to the engine, should a product need one.

### What stays outside ManyUI-rs

- **Authentication and authorization.** Sign-in pages, passkey and OpenID Connect ceremonies, CSRF and sessions stay the product's. In the browser they are the product's own pages. Every operation is decided by the product API. The engine shows actions the caller may take, as a convenience, never as a check.
- **Browser-only surfaces.** The machine console (xterm.js), the guest shell, SPICE, Swagger UI and sandboxed previews stay product code. The view names them as an embedded surface that `web` hosts through a product-supplied component and that other adapters refuse, fail-closed (gap 4).
- **Installer.** It changes nothing. `manyui-app` and every engine are separate crates, never in the dependency tree of `manyui-core`, `manyui-cli` or `manyui-tui` (Installer condition 1).

## Device classes: computer and phone

Documents do not vary by device; the engine knows nothing about the screen. Each adapter fits the same view to its room, by width class in CSS pixels (or the GUI's logical pixels):

| Class | Width | Typical | Layout |
|---|---|---|---|
| compact | below 600 | phone, portrait | one column; navigation behind a menu button; tables as one card per row; dialogs full width |
| medium | 600 to 959 | phone in landscape, tablet, narrow window | one column; navigation as a collapsible rail; tables as tables, columns dropped from the end with the focused row naming them (MUI-031) |
| expanded | 960 and above | computer | navigation sidebar; tables and detail side by side where the view allows |

Only routed views and the widgets that need it (navigation, tables as cards, list beside detail) change with the class. A document that uses none of them, such as every Installer screen, is drawn exactly as today, byte-identical in the TUI and line mode and at the same geometry in the GUI (Installer's review). Route history and the back intent live in `manyui-app` or the host, never in `manyui-tui` or `manyui-slint`, and give no key a new meaning on a document without routes.

A phone runs the `web` adapter in its browser, where the console can be installed as a web app, as ClusterConsole's already is. Native Slint builds for Android and iOS are not targeted now. The `gui` adapter applies the same classes to its window, so a narrow desktop window behaves like a tablet.

## Order of work

1. This design, reviewed by ClusterConsole, AgentConsole and Installer.
2. `manyui-app` (MIT, sans-IO): routes, request, response and subscription ports, the view envelope, and navigation intents. In `manyui-core` (reviewed by Installer): links, status badges, table filter and cursor paging, and provenance marks (G6).
3. A `web` adapter for the compact and medium classes (navigation drawer, cards, touch targets), tested at 320, 360, 768 and 1280 px.
4. ClusterConsole's first engine screens: the node list and a node's read-only page, then Events (ClusterConsole's proposal), shown in `web` on a computer and a phone and in `tui` over SSH. ClusterConsole compares them with its React pages and their tests.
5. Action descriptors with confirmation (G4), then forms, live documents (G3) and charts, each validated on a ClusterConsole screen.
6. Each remaining page, route by route, until the React pages are gone. Embedded surfaces stay product components.

AgentConsole's mission list follows the same path when AgentConsole decides, as its review prefers.
