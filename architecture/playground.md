<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Playground and examples on the website (MUI-067)

Status: **draft** (the owner, 2026-12-25: an editor on https://manyui-rs.github.io/ with the TOML code on one side and the view on the other, with a tab per kind of interface, and examples of interfaces in TOML), not reviewed, not implemented. It depends on MUI-066 (document templates). Reviewers: DesktopApp (raster and desktop look), ClusterConsole (web), KmsConsole (raster on KMS), Installer (that nothing here touches the trust path).

## 1. Why

Someone discovering ManyUI-rs should see within a minute what one document gives on each renderer, without installing anything. A product author should be able to try a screen and copy a working template. The same document drawn side by side by the web component, the terminal, line mode and the raster renderer also shows the project's main promise: one semantic document, many renderers.

## 2. The page

- **Left column: the source.** Two tabs: **Template** (the `manyui-template/1` TOML of MUI-066) and **Values** (a TOML table giving each parameter a sample value). Below them, the errors of the check, each with its line and column; a click puts the cursor there.
- **Right column: the view.** One tab per renderer, drawing the filled document:
  - **Web**: the `web` component (MUI-034);
  - **Web terminal**: the `webterminal` component, which runs `manyui-tui` over a cell buffer, so it is also the TUI's view;
  - **Line mode**: what `manyui-cli` writes;
  - **Raster**: `manyui-raster`'s frame, the look of the KMS and desktop renderers, in a canvas;
  - **JSON**: the `manyui-document/1` document, as a host would send it.
- **Below the view: the intents.** What the person does in the view (a choice, a key on a row, an edit) is shown as the `manyui-intent/1` event the host would receive. Nothing is executed (MUI-004).
- **Examples**: a gallery (section 4). Each opens in the editor.

## 3. Requirements

**Behaviour**
- **PG-01 (M).** When the template or the values change, the page shall check and fill the template and redraw the open view, within one frame of a pause in typing (about 300 ms). If the template does not check, the page shall show the errors and keep the last good drawing, marked as out of date.
- **PG-02 (M).** Each view shall be drawn by the real renderer compiled to WebAssembly, at a pinned revision shown on the page, never a re-implementation in the page, so that what the page shows is what a product gets.
- **PG-03 (M).** The intents pane shall show each event as JSON, newest first, and execute nothing. In the playground, the page acts as the host: an edit in a text entry is applied to the matching value (with `TextEdit::apply`) and the document is filled again, so that typing works as in a real product (MUI-048).
- **PG-04 (S).** A size control should set the view's size: width classes for the web view (MUI-044), columns and rows for the terminal, and the frame size for the raster view.
- **PG-05 (S).** A theme control should switch the web and raster views between light and dark.
- **PG-06 (S).** A **Share** button should put the template and values in the URL's fragment (`#…`, compressed), which browsers never send to the server. Opening such a link loads them. **(C)** A draft may be kept in the browser's local storage, if the person asks for it.

**Privacy and safety**
- **PG-10 (M).** The page shall run entirely in the browser. After loading its static files from the site, it opens no connection, sends nothing anywhere, and loads nothing from another origin: no analytics, no fonts or scripts from a CDN. Its content security policy allows `script-src 'self' 'wasm-unsafe-eval'` and no other origin.
- **PG-11 (M).** Text typed in the editor is data. It reaches the renderers only through `manyui-template` and `manyui-core`'s checks, as in a product (TP-20). Links in a drawn document are shown, never followed (MUI-040, MUI-046).
- **PG-12 (M).** The playground is a demonstration. It is not on any product's trust path, and no product loads templates from it (TP-22).

**Examples**
- **PG-20 (M).** The site shall offer a gallery of templates, each with its values and a sentence on what it shows. A first set:
  - a confirmation with a disk table, literal model and serial, and a warning;
  - a settings form with text entries and choices, marked OK and Back;
  - a node list with filter, pager and table (once MUI-062 exists, with its states);
  - a tree of files, windowed;
  - a treemap (`tiles`) with its equivalent table;
  - instruments (a tank, a gauge, a LED);
  - a screen in Arabic or Hebrew, right to left (MUI-057);
  - a notice screen.
  - a notes application, in several screens that share one vocabulary, so the gallery also shows how a real product is cut into documents:
    - the workspace: a vault selector, an explorer of notes as a tree with a search field, the open notes as tabs (a dirty one marked), a tags panel with counts, the selected note's text read only, and a status line;
    - creating a vault: a name entry, a choice between plain and encrypted storage with a sentence on what losing the password means, OK and Back;
    - unlocking an encrypted vault: a secret entry, with the refusal shown after a wrong password;
    - closing a tab with unsaved changes: a confirmation whose default keeps the draft;
    - the results of a saved view: a list with filter and sort, each row opening a note.
- **PG-21 (M).** The gallery's templates shall be the same files as fixtures in `manyui-template`'s tests, checked and filled in its CI, so that no example on the site can stop working without a test failing.
- **PG-22 (S).** Each example should open in the playground in one click, and its TOML should be copyable as is.

**Build and site**
- **PG-30 (M).** The playground shall be static files in the `manyui-rs.github.io` repository (MIT): HTML, CSS, TypeScript built with Bun (as MUI-036 builds `web`), and the WebAssembly modules. There is no server-side code.
- **PG-31 (M).** The WebAssembly modules shall be built reproducibly, as `web`'s packages are: pinned revisions, the toolchain from `nix/pins.json`, built twice and compared, and a `MANIFEST.md` with each file's SHA-256 and the revisions it was built from.
- **PG-32 (M).** The page shall load a renderer's module only when its tab is first opened, so that opening the page costs the web view and the template filler only. The raster module, with its embedded fonts, is the largest (about 2 MiB).
- **PG-33 (M).** The page shall show the licences of what it ships: MIT for ManyUI-rs, and the OFL notices of every embedded font (`FONT_NOTICES`).
- **PG-34 (S).** The editor should be a plain text area with line numbers, usable with the keyboard alone. A code editor library could come later, only if its licence is permissive (MUI-054) and it is served from the site itself.
- **PG-35 (M).** The page shall be accessible: tabs as an ARIA tab list, errors announced, every control reachable with the keyboard, and the views keeping the accessibility of each renderer (MUI-009).

## 4. What it needs first

1. MUI-066 stage 1 (`manyui-template`), with filling in WebAssembly (TP-34, brought forward for this page; the size budget of a console engine does not apply here).
2. A small engine for the page, in WebAssembly, that fills a template and draws it with `manyui-cli` into text and with `manyui-raster` into RGBA pixels. `web` and `webterminal` already have their own modules.
3. The examples as fixtures of `manyui-template` (PG-21).

## 5. Order

1. This specification, reviewed.
2. The gallery's templates as fixtures, alongside MUI-066 stage 1.
3. The page with the Template, Values, Web and JSON tabs.
4. The Web terminal, Line mode and Raster tabs, then Share.

## 6. Questions for review

1. All: are these the right views? Should a **Desktop** tab exist apart from Raster? Today they draw the same pixels; the desktop adds the window and AccessKit, which a page cannot show.
2. DesktopApp and KmsConsole: is about 2 MiB for the raster module acceptable for a page loaded on demand?
3. All: should the playground act as the host for text entries (PG-03), or only show the intents?
