# Roadmap

## Initial prototype

1. MIT interaction core: stable identifiers, read-only view, explicit events and outcomes, no rendering or I/O.
2. A plain CLI renderer and a Ratatui renderer, checked against the same read-only choice scenario; demonstrate rejected stale and disabled choices.
3. Add explicit CLI action selection and TUI focus navigation, both producing the same core event; verify small-terminal focus visibility without a terminal.
4. Evaluate the prototype against one real CLI workflow with its owner; keep domain execution and privilege checks outside the presentation core.

## Follow-up, subject to design and adoption

- Results, structured errors, progress, capabilities and cancellation with backend-specific guarantees.
- Read-only public field and check-state projections for local product adapters; preserve absent/unknown data, outcome distinctions, locale and source ordering without embedding product protocols.
- Prototype wrapped, explicitly paged public documents with a pinned focused choice; map terminal keys through a toolkit-independent controller (MUI-022); validate full-width, serial-console, Linux-console-font and 80 × 24 behavior on real terminals before any Installer frontend adoption. The experimental Installer projection now displays every screen kind while the Installer session keeps all input, confirmation and secret handling; on-screen-only content and QR codes remain refused. Decision of 2026-12-09 (the owner): keep refusing recovery keys and QR codes until adoption as an Installer frontend. Adoption was decided on 2026-12-10; Installer approved the MUI-018 amendment's design and implementation on 2026-12-11; it is merged in manyui-rs.
- Prototype an in-memory, fail-closed projection from a narrowly supported subset of `installer-frontend::Screen`; the Installer session and protocol remain authoritative. Coordinate any broader integration with the future ConsoleHub work.
- Localisation, accessibility and full-content visibility tests per adapter.
- Separate adapters for a graphical toolkit and the web; define any network protocol, authentication and CSRF protections before web actions.
- Prototype a small widget tree informed by the ManyUI.jl design note, with CLI/TUI projections; later explore explicit action descriptors and validate reusable forms with more than one real consumer.
- Versioning, compatibility policy, distribution and licence review of all dependencies and optional adapters.

No destructive operation, real installation, hardware qualification or ISO publication is part of the prototype.

## Decision: ManyUI-rs renders the Installer installer views

On 2026-12-10, the owner decided that ManyUI-rs renders all Installer installer views (CLI, TUI, GUI), as reported by the Installer agent. This settles only the Installer frontends; the wider ConsoleHub convergence and repository ownership remain open. `installer-frontend::Session` remains the only owner of protocol, input, keys, secrets, confirmations and keyboard proof; `installer/1` does not change; each frontend migration passes its owner's gate (TUI: KmsConsole, GUI: DesktopApp, extraction: Installer coordinator).

Agreed order, each behind green gates and Installer review:

1. Console parity with the Installer TUI (MUI-023): transliteration of all drawn text, selection and warnings readable without colour, branding colours mapped to the console, pinned footer, golden 80 x 24 buffers and a conformance replay showing a superset of the Installer TUI's visible text with identical selection.
2. An interactive example driving a real in-memory Installer session, used as the review harness on `TERM=linux` and `TERM=vt100`.
3. On-screen-only content for the recovery key and its QR code (MUI-018 amendment): approved by Installer and merged in manyui-rs on 2026-12-11. The Installer-side wiring (step 2) is Installer's.
4. Structured activity and progress widgets, mainly for the GUI: progress, steps and elapsed time, merged in manyui-rs (6a6bca8); text renderers draw exactly the Installer text.
5. An ASCII border mode for serial consoles without UTF-8: merged in manyui-rs.

The command line follows from the 2026-12-10 decision: a line-oriented frontend (Installer `cli` kind) built on `manyui-cli`, whose line-to-key mapping Installer approved on 2026-12-11. Typed lines become keys for the Installer session only; a line applies only to the screen it was typed on and is dropped if it was received before that screen was printed; secrets are refused until Installer's console proof (UI-011); a recovery key is printed only on a terminal, after Installer's history warning. Installer will take this frontend into its `installer-manyui` crate once its review is complete.

Then the Installer TUI migration (KmsConsole), the command line's adoption into `installer-manyui` (Installer) and a Slint adapter in the GPL `gui` repository before the Installer GUI migration (DesktopApp).

## DiskMap: second consumer

On 2026-12-12, the owner decided that the standalone DiskMap app (CLI, TUI and GUI on NixOS) is built by extending ManyUI-rs, and that windowing is part of the first cut. Proposed order, each on a branch, with DiskMap's review and Installer's review for anything in `manyui-core` or `manyui-cli`; the Installer track keeps priority:

1. Specification: `Tree`, `Table`, windowing, revisions, `Tiles` and tones (MUI-024 to MUI-031), approved by DiskMap and Installer on 2026-12-12.
2. Core types and validation, CLI and TUI renderers for `Tree` and `Table`, revisions and windowing in the document controller.
3. `Tiles` in the TUI, with spatial navigation.
4. The GUI in `manyui-slint` with DesktopApp: keyboard through the same controller, pointer hit-testing, host-supplied theme colours.

GUI progress (2026-12-12): DesktopApp could not take step 4, so ManyUI-rs did it, reviewed by Installer and checked by DesktopApp against the Installer GUI (tests, KMS and keymap VM). `gui` main `daba4c9` draws trees, tables and tiles (selection outlined and named, read by assistive technology) and offers light and dark themes with the desktop's accent; DiskMap pins it. Then `gui` main `3dff4f9` (asked by DiskMap, reviewed by Installer) adds clicks: the window calls `item-pointed(widget, item)` on each click on a tree or table row or a tile, and `item-activated` on the second click of a double click, never while withheld or under About. It also gives tiles default tones kept apart under simulated colour vision deficiency (A11Y-003, indicative: Machado severity 1, ΔE76 ≥ 14). The IDs come from the window's current model, which may hold a document not yet presented, so the application checks each one against the document it last saw drawn (`check_item_intent`). Not done: key handling inside `manyui-slint` (applications map keys to `ListKey` and `TileKey`). Agreed with Installer: a focused choice or row is acted on only after a `show` that returned `Ok`, while `Surface::focus_in_view` holds (not withheld, not under About, not paged away). Follow-up, for choices and rows alike: `Ok` means the window holds the screen, not that a frame was presented, so an Enter queued in the same event-loop turn could precede the frame; where the backend supports it, tie `shown` to Slint's after-rendering notification (`Window::set_rendering_notifier`, `RenderingState::AfterRendering`) and keep the current rule as the fallback. The Installer GUI takes this branch only once `installer-manyui` is on the same `manyui-core` revision.

Licences stay as intended: MIT ManyUI crates; GPL-3.0-only `gui`; DiskMap core and TUI Apache-2.0 and a GPL `diskmap-gui`, subject to the licence review before any release.

Superseded on 2026-12-24 for the desktop: see the next section.

## Decision: our permissive desktop backend

On 2026-12-24 the owner decided that ManyUI-rs does not use `gui-slint` for its desktop front ends: desktop versions use our own backend under a permissive licence, never the GPL. `gui-slint` (formerly `gui`) is archived. Its `main` stays readable at `c6f3072` for existing pins. `gui-desktop` (MIT) was created the same day. Order, each stage on a branch, with Installer's review for anything in `manyui-core` or `manyui-raster` ([desktop backend](architecture/desktop-backend.md)):

Priority: DiskMap stops depending on GPL code first. `manyui-raster` gets its own MIT repository, created the same day.

1. `manyui-raster` in its own repository, with its history and the licence check (MUI-054).
2. Trees, tables and tiles in `manyui-raster`, for KMS and desktop.
3. `manyui-desktop`: a `winit` window presented with `softbuffer`, keyboard and pointer, headless golden images, and what DiskMap uses from `manyui-slint` today.
4. DiskMap's graphical application moves to `manyui-desktop`, after which DesktopApp updates its pin and DiskMap may relicense it.
5. Accessibility with AccessKit.
6. Rings (DiskMap VIEW-005), once specified as a widget.

## Sketcher: drawing area and pen input

On 2026-12-24 the owner asked for Sketcher, a ManyUI-rs application to test and configure graphics tablets without root. It needs MUI-055: `Widget::Drawing` in `manyui-core`, its drawing in `manyui-raster`, its text equivalent in the text renderers, and pen input from `tablet-v2` in `manyui-desktop`. Order: specification, core type and JSON encoding (Installer review), raster drawing with goldens, desktop pen input with headless tests, then a VM test with a virtual tablet in Sketcher/nixos.

## Instruments: anywidget-instruments

On 2026-12-24 the owner asked that ManyUI-rs documents can carry the widgets of anywidget-instruments (BSD-3-Clause), starting with the industrial library. He chose a hybrid integration and display first (MUI-056, [instruments](architecture/instruments.md)): one `Widget::Instrument` validated by the library's trait contract; the library's own front end in `web`; native drawings of a subset in `manyui-raster`; the text equivalent in text renderers. Order: specification (Installer, KmsConsole, ClusterConsole), core and JSON (Installer review), raster drawings with goldens, the web AFM host, then a first consumer. Controls that send a value come after, as their own reviewed step.

On 2026-12-25 the owner asked for more input fields, Rust first (MUI-048, [text entry](architecture/text-entry.md)): a public one-line `TextEntry` whose value the host owns, edited through relative intents, with forms as screens of entries and OK. Order: specification (Installer, KmsConsole, DesktopApp, ClusterConsole), core and JSON with TUI edits, raster, desktop with IME, web, then Installer's host name and the example application.

## MailClient: desktop adopter

On 2026-12-25 MailClient, a desktop mail client in Rust on Qt Quick today, asked to move to ManyUI-rs with thirteen needs. The owner decided the same day ([desktop adopter](architecture/desktop-adopter.md)):
- accepted as drafts: an image widget whose pixels the host decodes (MUI-058), a multiline plain text area (MUI-059), macOS and Windows (MUI-060), item commands and host shortcuts (MUI-061), loading, empty and error states (MUI-062), system font fallback on the desktop (MUI-063), GPU presentation for speed only (MUI-064), and multiple windows with file drop (MUI-065);
- under study, with no number yet: rich text and a rich clipboard, a host-painted area for HTML mail, richer theme tokens, short animations;
- refused: free layout and colours in documents, an app-drawn title bar, variable row heights;
- not now: crates.io; already covered: full Unicode (MUI-057 stage 4) and long lists (collection windows).

Proposed order, after review by Installer, DesktopApp, KmsConsole and ClusterConsole, with MUI-057 stage 4 in parallel: MUI-059 and MUI-058, then MUI-061 and MUI-062, then MUI-060 once macOS and Windows test machines exist, then MUI-063, MUI-064 (measured first) and MUI-065.

## FileManager: file manager adopter

On 2026-12-26 FileManager, a file manager on `manyui-core`, `manyui-tui` and `manyui-desktop`, relayed by Installer, asked for modified keys (Ctrl, Alt and Shift with a key, F2, Delete) in the TUI and on the desktop, a context menu on rows, and native multi-selection instead of its own "Marked" column. The owner asked for drafts. MUI-068 ([modified keys and row menus](architecture/modified-keys-menu.md)) completes MUI-061 with how each renderer receives a declared shortcut and how a row's menu behaves; multi-selection is drafted separately as MUI-069. Installer's conditions: modified keys stay out of private views and secret entries, and a menu's entries are the document's commands, checked like any intent. Proposed order, after the owner's go and the reviews of Installer and FileManager: core and JSON, the TUI, raster, the desktop with AccessKit, then `web`.

## FileManager: layout regions, icons and grid views

On 2026-12-26 FileManager, a file manager on `manyui-core`, `manyui-tui` and `gui-desktop`, relayed by Installer, asked for a sidebar of places, a path bar, a preview pane and a status bar with draggable splits, and for icons, thumbnails and a grid view of its files. The owner asked for two drafts: layout regions (MUI-070, [layout regions](architecture/layout-regions.md)) and row icons, thumbnails and grid views (MUI-071, branch `icons-grid-views`). Order for MUI-070: specification (Installer, FileManager, then DesktopApp, KmsConsole and ClusterConsole), core and JSON with every renderer drawing regions stacked, the TUI's arrangements and F6, raster and desktop splits with landmarks, `web`, templates, then FileManager's pilot.

## FileManager: initial focus chosen by the host

On 2026-12-28 FileManager, relayed, asked that its browser, shown again after a question screen such as "Forget Server" started from the sidebar, gets the focus back on the sidebar row the person came from, where today a new screen always starts in `Main` (LR-17), and LR-19's memory of each region's focus ends with the controller. The owner let it go to drafting: MUI-075 ([initial focus](architecture/initial-focus.md)), a draft reviewed by FileManager and Installer and approved by Installer and by the owner on 2026-12-28. The document names the zone a new screen starts in, checked by the core, which refuses an invalid one and one inside a region the person collapsed, and honoured by every renderer; keeping LR-19's memory across screens in the renderer is an alternative not chosen. Order: the specification (Installer and FileManager, then DesktopApp, KmsConsole and ClusterConsole,), core and JSON with the gate, the TUI and line mode, then raster and the desktop, then `webterminal` and `web`, templates, and FileManager's pilot.

## Installer and FileManager: detached focus in long collections

On 2026-12-28 Installer and FileManager asked that a focused row stay the focus when the window of a long tree or table moves away from it. `manyui-raster`'s wheel now asks for rows past the window (`need`, 256 rows), and when the answer no longer holds the focused row, MUI-027 leaves the list without focus, so the next Down goes to row 0; FileManager, with folders of 50,000 entries, sees it often. The draft amends MUI-027 ([detached focus](architecture/detached-focus.md), MUI-027a to MUI-027z): the focus stays detached on its item and position, comes back by ID, the keys start from there and bring the view back, and the host is told with a new navigation intent, `Detach`. Reviewed by FileManager and Installer on 2026-12-28, Installer agreeing with it after its second reading; the owner took its four decisions the same day (`Detach(String)`, the clamp, Enter acting on nothing, `Detach` accepted on a later revision). The owner approved the specification on 2026-12-31; KmsConsole's and DesktopApp's questions are answered during their steps. Order: the gate's release, which closes actions only when it delivers a held key (a separate, earlier ticket), `manyui-core` with JSON and the gates, the TUI, then `manyui-raster` on top of `focus-fixes` and the desktop's accessibility, then `web`, and FileManager's pilot.

## Temporix Studio: multichannel trends

On 2026-12-28 Temporix Studio, whose logic analyser draws four channels and whose Measurements view already exposes them as a windowed table, proposed a shared trend widget, reviewed by the coordinator; it also answers MUI-076's question 8 and the charts that MUI-056 left for later. On 2026-12-31 the owner approved starting a draft: MUI-078 ([trends](architecture/trends.md), TR-01 to TR-46). A trend draws a host-reduced, integer series and names a mandatory equivalent table, as Tiles do; the pointer reaches rows through `select` and `need`, and no intent is added. Order, after review by Installer, KmsConsole, ClusterConsole, DesktopApp and Temporix Studio and the owner's approval: core and JSON with digital channels, line mode and the TUI's fallback; the pointer path in the controller; raster and the desktop with AccessKit, then a measurement on the S31 to fix the limits; `web` and `webterminal`; Studio's pilot, then numeric channels for the 7" panels.

## Browser adapters

On 2026-12-12 the owner asked for `web` and `webterminal`, with the ClusterConsole console's treemaps as the first use. `webterminal` is a console-style renderer local to the page. Proposed order, after the core types for `Tree`, `Table` and `Tiles`:

1. Specification (MUI-032 to MUI-037), approved by ClusterConsole and DiskMap on 2026-12-12, then the `manyui-document/1` JSON encoding of public documents and its JSON Schema.
2. `manyui-core` and the document controller built for wasm32, with a validating entry point.
3. `web`: an embeddable component drawing `Tiles` and its equivalent, keyboard and touch. ClusterConsole keeps its current treemap until this can replace it.
4. `webterminal`: `manyui-tui` over an in-memory buffer drawn as a cell grid, with buffer parity tests.

## Proposal: product consoles

On 2026-12-12 the owner asked what ManyUI-rs lacks to carry the whole AgentConsole and ClusterConsole consoles to CLI, TUI, GUI, web and webterminal. The [gap analysis](architecture/product-consoles.md), reviewed by AgentConsole, ClusterConsole and Installer, is not a decision: remote transport and authentication (blocked by MUI-010), multi-screen navigation, live documents, action descriptors, forms, charts and rich text, and an embedded surface for what stays browser-specific. The consoles keep their own requirements and stack; nothing is ported before the ConsoleHub decision and a transport specification.

## Product consoles: ClusterConsole whole, computer and phone

On 2026-12-13 the owner decided that the ClusterConsole console goes whole through ManyUI-rs (the ConsoleHub direction), and that ManyUI-rs must serve a computer and a phone. Answer, approved by Installer and AgentConsole on 2026-12-13 (AgentConsole also adopts it for its console, WEB-031): [console engine](architecture/console-engine.md) and MUI-038 to MUI-045.
- A product-owned, sans-IO console engine runs in every front end: WebAssembly in the browser, native in GUI, TUI and CLI.
- The product's public API stays the only network protocol, with the browser's session cookie or the product's token, so there is no ManyUI server and no credential relay.
- Width classes (compact, medium, expanded) fit the same documents to a phone or a computer.

Next, after review:
1. `manyui-app` and the core additions: links, badges, table filter and paging, provenance.
2. `web` compact and medium layouts.
3. ClusterConsole's node list, node page and Events as the first engine screens; the engine is a crate in `clusterconsole-console`, with a budget of 512 KiB compressed (the owner, 2026-12-13).

## Open decision: relationship to ConsoleHub

ConsoleHub and ManyUI-rs overlap in their screen and renderer models. the owner is considering a single ManyUI-rs umbrella, retaining ConsoleHub’s separation into several repositories. The [convergence proposal](architecture/consolehub-convergence.md) records both the wider responsibilities and the source requirement IDs. This is an open decision, not an accepted migration: product engines, sessions, protocols, authorization and audit remain with their current owners. the owner and the owners are to decide before extraction after 2026-12-10. Until then, experiments are limited to fail-closed in-memory projection; do not modify product pins or wire protocols.
