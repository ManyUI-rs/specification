# Changelog

## [Unreleased]

### Added

- MUI-026 and MUI-027 clarified from DiskMap's review of the core types: more than 4,096 rows need a window, ancestors match the first held row's depth, and an equal revision is allowed only for the same document. Assisted-by: AI.
- MUI-032 to MUI-037, approved by ClusterConsole and DiskMap, for the `web` and `webterminal` browser adapters (requested by the owner on 2026-12-12; first use: ClusterConsole console treemaps): MIT, local to the page with no network, validation and controller in WebAssembly, a `manyui-document/1` JSON encoding, CSS tone properties, accessible equivalents in the DOM, touch gestures as intents, `webterminal` as `manyui-tui` over a buffer, layout kept with the host; a `Tiles` shading hint. DiskMap's review folded in: gesture directions and targets, Ctrl+wheel only over the tiles, zero-size entries in the equivalent only, a JSON Schema, item IDs up to 8,192 bytes, escaped non-UTF-8 names, `x, y, w, h` geometry, cushions from geometry and depth alone, validation errors reported to the host. ClusterConsole's review folded in: size and pixel ratio reported to the host, frame labels in the band above the children and a secondary detail line, `touch-action: manipulation`, tooltips allowed when redundant, 8,000 tiles on a phone with a canvas fallback, packaging (prebuilt `.wasm` with source revisions and a Nix build, fetched by revision, same origin, no `eval`, service-worker cacheable, size targets). Assisted-by: AI.
- Draft MUI-024 to MUI-031 for DiskMap, the second consumer (decision of 2026-12-12): `Tree`, `Table`, windowing with exact totals and `need` intents, revisions with stale-intent rejection, `Tiles` with integer coordinates and a mandatory accessible equivalent, semantic tones and line-mode rendering; record the DiskMap track in the roadmap. DiskMap's review folded in: tiles may reach items the equivalent reveals later, window depth from the first held row with optional ancestors, confirmations bound to target identity, rounding of edges, a single sort key, toggle on a leaf invalid. Approved by Installer for `manyui-core` and `manyui-cli` with its conditions: `Widget` stays exhaustive and unsupported widgets are refused, revisions are opt-in, existing line-mode output stays byte-identical under golden tests, the new widgets' text is public, changelog entries for any change to existing widgets; line mode refuses a document whose numbers could name two things. Assisted-by: AI.
- MUI-018 amendment: approved by Installer and implemented (2026-12-11); a refused screen forwards only cancellation. Assisted-by: AI.
- MUI-018 amendment: record Installer's 2026-12-11 design approval (slot placeholder in a public document, content in a separate private view), slot-ID-only errors, exact-capacity buffers, zeroized renderer copies, full redraw after clearing, and the product's history warning before the slot. Assisted-by: AI.
- Record the 2026-12-10 decision that ManyUI-rs renders all Installer installer views, the agreed step order, the console profile (MUI-023) and a proposed MUI-018 amendment for on-screen-only content pending security review. Assisted-by: AI.
- Record the decision to keep refusing on-screen-only content (recovery keys, QR codes) until an actual Installer frontend adoption. Assisted-by: AI.
- Widen the experimental Installer projection to every screen kind, display-only, with session-derived focus, complete view for plans and warnings, and continued refusal of on-screen-only content (MUI-020), at the user's request and reviewed by the Installer agent. Assisted-by: AI.
- Allow printable scroll-only fallbacks for serial consoles and record which Installer screens stay refused, after coordination with the Installer agent. Assisted-by: AI.
- Specify a toolkit-independent TUI document key controller with distinct cancellation and interruption (MUI-022). Assisted-by: AI.
- Specify grapheme-safe document paging with an always-visible focused choice. Assisted-by: AI.
- Record the documentation-only roots of the five new component repositories. Assisted-by: AI.
- Propose a multi-repository layout for the UI core, frontends, local console and NixOS integration. Assisted-by: AI.
- Draft a multi-repository convergence proposal and requirement map from ConsoleHub 5f6b69e and ClusterConsole bb29c55. Assisted-by: AI.
- Record the proposed ConsoleHub/ManyUI boundary as an open decision. Assisted-by: AI.
- Specify fail-closed, in-memory projection of a limited public Installer screen. Assisted-by: AI.
- Specify public read-only fields and check states for prospective product adapters, without exporting sensitive data. Assisted-by: AI.
- Specify a minimal ordered widget tree and its projection to the existing choice interaction. Assisted-by: AI.
- Record the ManyUI.jl architecture study and initial CLI and TUI interaction requirements. Assisted-by: AI.
- Draft interaction and adapter boundaries, safety requirements and initial prototype roadmap. Assisted-by: AI.
