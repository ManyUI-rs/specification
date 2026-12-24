# Permissive desktop backend (`gui-desktop`)

Status: draft for review (the owner's decision of 2026-12-24). Requirements MUI-053 and MUI-054. Not implemented.

## 1. Decision

the owner, 2026-12-24: ManyUI-rs does not use `gui-slint` for its desktop front ends. Desktop versions use our own backend under a permissive licence, never the GPL.

- `gui-slint`, formerly `gui`, is archived. Its `main` stays readable at `c6f3072` for the revisions already pinned. No new dependency on it is allowed.
- `gui-desktop` is the desktop backend. The repository was created on 2026-12-24 and is MIT.
- Its current consumer, DiskMap's graphical application, moves to `gui-desktop`. Once it no longer depends on `gui-slint`, it is relicensed from GPL-3.0-only to MIT (the owner, its sole author, 2026-12-24).
- Priority (the owner, 2026-12-24): DiskMap must stop depending on GPL code. The stages below are ordered for that.
- `manyui-raster` moves to its own MIT repository, created on 2026-12-24, so that `gui-desktop` and KMS share it without depending on the whole `manyui-rs` workspace. `manyui-rs` keeps its copy until every consumer pins the new repository.

## 2. What exists already

`manyui-raster` (MIT, in `manyui-rs` until it moves to its own repository) draws public documents into its own XRGB8888 canvas for Linux KMS (design [KMS graphical renderer](kms-graphical-renderer.md)). It shapes text with the embedded Noto Sans font, which is data under OFL 1.1. It draws choices, buttons, progress and masked fields in light and dark schemes. It keeps damage per buffer and pointer targets per frame (MUI-052). Its own dependencies are all permissive: `swash`, `zeno`, `unicode-linebreak`, `resvg` and `zeroize`.

`manyui-kms` (MIT) puts that canvas on a DRM card, with a `ControllerGate` per frame: a key acts only on the frame on screen.

The desktop backend reuses both ideas. The renderer stays the same. Only the platform changes: a desktop window instead of a DRM card.

## 3. The backend

`gui-desktop` provides one crate, `manyui-desktop`:

- A window on Wayland and X11, opened with `winit` (Apache-2.0 OR MIT). The canvas is presented with `softbuffer` (MIT OR Apache-2.0), whose `u32` XRGB buffer is the canvas format of `manyui-raster`. Damage rectangles from `GraphicalRenderer::damage_into` go to `Buffer::present_with_damage`.
- Drawn is not presented, as on KMS. `GraphicalRenderer::draw` returns a `FrameToken`. The host passes it to `ControllerGate::presented` only after `present` returned `Ok` for that very buffer. On a desktop, `Ok` means the frame was committed to the compositor. That is the closest observable point, and it is documented as such. A key or click received before then acts on the previous frame or on nothing.
- Keys: `winit` key events map to the same keys as the TUI and KMS (`ListKey`, `TileKey`). Input-method composition and auto-repeated activation keys are ignored (MUI-022).
- Pointer: hit-testing uses the targets of the frame on screen, with `Clicks` (MUI-052). A click acts only on what that frame drew.
- Scale: the window draws at its physical size. If `manyui-raster` lacks a scale factor, it gains one, with the same refusal of frames that do not fit.
- Theme: the host supplies light or dark and the accent colour. `manyui-desktop` reads no desktop settings by itself.
- Private content: `Slot` and `PrivateView` are refused. A compositor copies client buffers, so the wiping guarantees of MUI-050 cannot hold in a window.
- No network, no files, no privileges. Like every renderer, it emits checked intents and the application acts on them.

## 4. Collections

Trees, tables and tiles (MUI-024 to MUI-031) are drawn in `manyui-raster`, not in `manyui-desktop`, so that the KMS interface gains them too. Until then, a document holding one of these widgets is refused as today, and the host falls back to `manyui-cells`. The behaviour follows what `gui-slint` qualified:

- the selection is outlined and named;
- a row or tile under the pointer is the item found in what was drawn (MUI-029);
- tiles get colour-vision-safe tones (MUI-030 and MUI-034);
- a click on a tree's expander toggles it.

The application checks each clicked ID against the document it last saw drawn.

Characters the embedded font lacks (the owner, 2026-12-24): by default the renderer refuses the whole frame, as it does today; Installer keeps that. A host may opt in to drawing each missing character as a visible replacement symbol, never dropped and never mistaken for real text. DiskMap, whose file names are arbitrary, opts in. Masked and private content is never replaced: it keeps refusing.

A rings view, the sunburst of DiskMap VIEW-005, is a new widget. It is specified separately, for every front end, before it is drawn.

## 5. Accessibility

`gui-slint` exposed its widgets to assistive technology. `manyui-desktop` must reach the same level before it replaces `gui-slint` for a product that relies on it. The permissive option is AccessKit (MIT OR Apache-2.0) with its `winit` adapter. Until then, the README says that the backend is not exposed to assistive technology.

## 6. Licences (MUI-054)

Every ManyUI-rs repository and every crate it publishes are under a permissive licence: MIT, or MIT with Apache-2.0. Each repository checks its whole dependency graph in its tests with `cargo deny check licenses`.

- **Allowed:** MIT, Apache-2.0, Apache-2.0 WITH LLVM-exception, BSD-2-Clause, BSD-3-Clause, ISC, Zlib, BSL-1.0, CC0-1.0, Unicode-3.0 and Unicode-DFS-2016. OFL-1.1 is allowed for embedded font data only, with its notice shipped.
- **Refused:** GPL, LGPL, AGPL, MPL, EUPL, SSPL, any other copyleft licence, and unknown or missing licences.

The check also refuses any git dependency on `gui-slint`. An exception needs the owner's written decision, recorded in the repository.

## 7. Stages

Ordered so that DiskMap stops depending on GPL code first:

1. `manyui-raster` in its own repository, with its history, depending on `manyui-core` and `manyui-gate` by revision. The licence check (MUI-054) runs there from the first commit.
2. Trees, tables and tiles in `manyui-raster` (§4), with goldens shared by KMS and desktop.
3. `manyui-desktop`: the window, present, keyboard and pointer (§3), headless goldens and the licence check. It exposes what DiskMap's application uses from `manyui-slint` today: a surface that shows a document and reports whether it fits, the collections controller, themes and schemes.
4. DiskMap's graphical application on `manyui-desktop`, reviewed by DiskMap. DesktopApp then updates its pin, and DiskMap's dependency graph no longer holds any GPL code.
5. Accessibility with AccessKit (§5).
6. Rings, once specified.

`manyui-slint`'s own logic, without Slint, is the owner's code: key mapping (`keys.rs`), row flattening (`rows.rs`) and theme contrast (`theme.rs`). the owner, their sole author, relicensed these three files under MIT on 2026-12-24 (« Relicence MIT de `keys.rs`, `rows.rs` et `theme.rs` »), as of `gui-slint` `c6f3072`. They are ported into `manyui-raster` or `manyui-desktop` with that note. Nothing derived from Slint or from `document.slint` is ported.

Each stage is on a branch, reviewed by Installer for anything in `manyui-core` or `manyui-raster`.

## 8. Qualification

- The synthetic fixtures and scenarios used for the KMS interface, drawn headless into the canvas and compared with golden images.
- One VM test per stage under a Wayland compositor, and one under X11: the window opens, a key and a click each act only once the frame has been presented, and a screenshot is taken.
- `cargo deny check licenses` passes in CI, and the licence list of the package's dependencies is published with each release.
