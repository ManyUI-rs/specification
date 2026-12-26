<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Playground and examples on the website (MUI-067)

Status: **draft** (the owner, 2026-12-25: an editor on https://manyui-rs.github.io/ with the TOML code on one side and the view on the other, with a tab per kind of interface, and examples of interfaces in TOML), reviewed by ClusterConsole, KmsConsole, Installer, DesktopApp and a web adopter (a notes application), findings folded in, not implemented. It depends on MUI-066 (document templates). Amended on 2026-12-26 with simulated hosts (section 3, PG-40 to PG-49) and the PackML example (PG-20), at the owner's request (a PackML example whose commands change the machine's state as a real PLC would); this amendment is a draft, not yet reviewed. Reviewers: DesktopApp (raster and desktop look), ClusterConsole (web), KmsConsole (raster on KMS), Installer (that nothing here touches the trust path).

## 1. Why

Someone discovering ManyUI-rs should see within a minute what one document gives on each renderer, without installing anything. A product author should be able to try a screen and copy a working template. The same document drawn side by side by the web component, the terminal, line mode and the raster renderer also shows the project's main promise: one semantic document, many renderers.

## 2. The page

- **Left column: the source.** Two tabs: **Template** (the `manyui-template/1` TOML of MUI-066) and **Values** (a TOML table giving each parameter a sample value). Below them, the errors of the check, each with its line and column; a click puts the cursor there.
- **Right column: the view.** One tab per renderer, drawing the filled document:
  - **Web**: the `web` component (MUI-034);
  - **Web terminal**: the `webterminal` component, which runs `manyui-tui` over a cell buffer, so it is also the TUI's view;
  - **Line mode**: what `manyui-cli` writes;
  - **Raster (KMS and desktop look)**: `manyui-raster`'s frame in a canvas, drawn at the page's `devicePixelRatio` so that it is sharp on HiDPI screens. There is no separate Desktop tab: the desktop draws the same pixels, and adds what a page cannot show (the window, AccessKit and AT-SPI, the input method, the pen and the clipboard);
  - **JSON**: the `manyui-document/1` document, as a host would send it.
- **Below the view: the intents.** What the person does in the view (a choice, a key on a row, an edit) is shown as the `manyui-intent/1` event the host would receive. Nothing is executed (MUI-004).
- **Examples**: a gallery (PG-20). Each opens in the editor.
- **A simulated host**, for an example that opts in (PG-40): the page then also acts as that example's host, a small machine simulated in the page, such as a PLC under the PackML state model, so that a command changes the screen as a real host would. It has a control to run it again, and it stops when the source is edited.

## 3. Requirements

**Behaviour**
- **PG-01 (M).** When the template or the values change, the page shall check and fill the template and redraw the open view, within one frame of a pause in typing (about 300 ms). If the template does not check, the page shall show the errors and keep the last good drawing, marked as out of date.
- **PG-02 (M).** Each view shall be drawn by the real renderer compiled to WebAssembly, at a pinned revision shown on the page, never a re-implementation in the page, so that what the page shows is what a product gets.
- **PG-03 (M).** The intents pane shall show each event as JSON, newest first, and execute nothing. In the playground, the page acts as the host: an edit in a text entry is applied (with `TextEdit::apply`) to the parameter named by the entry's `value` (TP-10b) and the document is filled again, so that typing works as in a real product (MUI-048). Edited values shall go into an overlay shown next to the Values tab, with a **Reset** action, and never rewrite the Values text, which would lose the person's comments and layout. The page shall say that it is a demonstration acting as the host. In the raster view, pointer input shall go through `Targets::hit` and `Clicks` (press then release, double click), as on KMS, after converting the pointer's coordinates from CSS pixels to frame pixels (offset by the canvas's position, multiplied by `devicePixelRatio`), so that clicks land on target on HiDPI screens, so that the intents shown are the ones a KMS product gets.
- **PG-04 (S).** A size control should set the view's size: width classes for the web view (MUI-044), columns and rows for the terminal, and, for the raster view, the common KMS sizes (1024×768, 1280×800, 1920×1080), each with the scale `Scale::for_display` gives it (4, 5, 6 or 8 quarters) shown next to it, rather than a free scale.
- **PG-05 (S).** A theme control should switch the web and raster views between light and dark.
- **PG-06 (S).** A **Share** button should put the template and values in the URL's fragment (`#…`, compressed), which browsers never send to the server. Opening such a link loads them under PG-15. **(C)** A draft may be kept in the browser's local storage, if the person asks for it.
- **PG-07 (M).** The raster view shall show its `MissingGlyphs` choice and offer both. A **KMS** preset, the default, uses Refuse, as KmsConsole and Installer do. Under Refuse, the refusal shall be shown like the template's errors, with its script and offset, and the last good drawing kept and marked out of date (PG-01). The view shall never be blank without an explanation.
- **PG-08 (S).** The raster view should say that its text input goes through the browser's input method, whereas on KMS there is none: dead keys and composition arrive already resolved by xkb.

**Privacy and safety**
- **PG-10 (M).** The page shall run entirely in the browser. After loading its static files from the site, it opens no connection, sends nothing anywhere, and loads nothing from another origin: no analytics, no fonts or scripts from a CDN. GitHub Pages sends no custom headers, so its content security policy is a `<meta http-equiv>` element:
  `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; font-src 'self'; base-uri 'none'; form-action 'none'`
  (`connect-src 'self'` lets PG-32 fetch modules on demand; no other origin is reachable). A policy in a meta element ignores `frame-ancestors`, `report-uri` and `sandbox`, so this host gives no protection against framing (clickjacking). That is acceptable only because the page holds nothing of value (PG-13, PG-14).
- **PG-11 (M).** Text typed in the editor is data. It reaches the renderers only through `manyui-template` and `manyui-core`'s checks, as in a product (TP-20). Links in a drawn document are shown, never followed (MUI-040, MUI-046).
- **PG-12 (M).** The playground is a demonstration. It is not on any product's trust path, and no product loads templates from it (TP-22).
- **PG-13 (M).** The characters typed in a secret entry (MUI-047) shall never appear in the edited-values overlay, the Values text, the intents pane, a Share link or local storage: only their count changes and the submit is shown, as in a product (MUI-018, MUI-047); the intents pane shows the intent with the characters replaced. The page shall keep them in memory only, until the next fill. A test shall check this.
- **PG-14 (M).** The raster module shall be built without the `private` feature, so that no `PrivateView` can exist in the page. A template with a `Slot` or other on-screen-only content shall show the `OnScreenOnly` refusal and draw nothing. The gallery shall have no recovery key example, not even a fictitious one.
- **PG-15 (M).** A shared link is input chosen by whoever wrote it. Opening one shall bound the decompression itself (a small fragment must not inflate to gigabytes) and apply TP-20b's bounds to the result, show the content as an unchecked draft until it passes the check, and write nothing from it to local storage unless the person asks. **(S)** The page should say that it was opened from a shared link ("Shown from a shared link, not an example of this site") and never present it as a gallery example, since a fragment can make the site draw any convincing screen.
- **PG-16 (M).** Every example's values shall be fictitious: generic names (node-a, node-b…), documentation addresses (192.0.2.0/24, 2001:db8::/32), made-up serial numbers, no real host, address or MAC, and no product's name.

**Examples**
- **PG-20 (M).** The site shall offer a gallery of templates, each with its values and a sentence on what it shows. A first set:
  - a confirmation with a disk table and a warning, the whole table marked literal as a trust-path screen does, so that people copy the safe form. A model contains U+202E to show what literal marking does (UT-13); a variant with a CJK character under Refuse shows the refusal (PG-07). Its text says that such a screen, copied into a product, is embedded with `include_str!` and never loaded from a file (TP-22);
  - a settings form with text entries and choices, marked OK and Back;
  - a node list with filter, pager and table: Name marked literal, Labels untrusted, with plausible labels (`role=worker`, `ci-priority=10`) and one holding a bidi or control character to show untrusted marking at work. Once MUI-062 exists, its state is a parameter (loading, error, list), with an **Error** variant showing an API that cannot be reached. Activating a row shows an intent in the pane, and nothing else;
  - a tree of files, windowed;
  - a treemap (`tiles`) with its equivalent table;
  - instruments (a tank, a gauge, a LED);
  - a screen in Arabic or Hebrew, right to left (MUI-057);
  - a notice screen;
  - a supervisory screen of a fictitious packaging machine after the PackML state model (ISA-TR88.00.02): its state as a status and a stack light in the usual PackML colours, the unit mode (Production, Maintenance, Manual) as choices, the speed as a gauge with a setpoint entry, good and rejected packs and availability as KPI tiles, the batches completed as a seven-segment display, and the nine PackML commands (Reset, Start, Stop, Hold, Unhold, Suspend, Unsuspend, Abort, Clear) as actions, each enabled by a parameter so that the host enables exactly the commands the state allows. Its values are Idle, with Execute, Held and Aborted variants, and its host is simulated in the page (PG-40). It has no emergency-stop control, and its description and its footer say that a real emergency stop is hard-wired (PG-48);
  - a notes application, in French (`lang`) with fictitious notes (A, B, « Idées », « Plan », tags projet, été), in several screens that share one vocabulary, so the gallery also shows how a real product is cut into documents:
    - the workspace: a header with the vault's name and kind (plain or encrypted); an explorer, folders first then notes, without the `.md` suffix, with a search field holding a value and the tree already filtered (filtering as one types is the host's work); the open notes as a small table with a « modified » mark, until a tabs widget exists; the selected note's text marked untrusted (MUI-043), since it is the person's content; beside it the outgoing links in three fixed groups (notes, vault files, links that lead nowhere), each with a count, and nested tags (projet, projet/plan) with end-aligned counts; a status line with the save state on one side and the counts (« 5 mots · 25 caractères ») on the other;
    - a quick switcher: a text entry above a windowed table of matching notes (name and folder) and a shortcut hint (MUI-048, MUI-061);
    - incoming links and unlinked mentions: a tree of citing notes, each with extract lines marked untrusted;
    - creating a vault: a name entry, a choice between plain and encrypted storage, and the sentence the product shows: vaults live in this browser and clearing the site's data clears them; an encrypted vault whose password is lost cannot be recovered. OK and Back;
    - unlocking an encrypted vault: a secret entry (PG-13), with the refusal shown after a wrong password;
    - closing a note with unsaved changes: a confirmation whose default keeps the draft;
    - deleting a vault: a destructive confirmation (MUI-042) naming the vault and advising an export first, whose default does not delete;
    - the results of a saved view: a list with filter and sort, each row opening a note.
- **PG-21 (M).** The gallery's templates shall be the same files as fixtures in `manyui-template`'s tests, checked and filled in its CI, so that no example on the site can stop working without a test failing. **(S)** The copies may come from a later `manyui-rs` revision than the page engine's pin, so that a new example needs no new pin for every module, only where that revision descends from the pin and changes nothing the page engine builds from (the workspace's manifest and lock, and the crates but for `manyui-template`'s tests); the site's copying script checks it, and the page shows both revisions (PG-02).
- **PG-22 (S).** Each example should open in the playground in one click, and its TOML should be copyable as is.

- **PG-23 (S).** Line mode should be shown in a monospace `pre` that keeps the bidi isolation `manyui-cli` emits. A browser may order isolates in a `pre` differently from a terminal; the right-to-left example shall be checked in this view, and any difference noted on the page.

**Simulated hosts**

The page is the host of what it draws (PG-03). For most examples it only shows intents. An example may instead have a small host simulated in the page, such as a PLC under the PackML state model, so that a person sees a command change the machine's state as a real host would answer it. It is a demonstration of the host contract, never a model of a real machine's safety.

- **PG-40 (M).** Where an example's entry in the gallery's index names a simulation, the page shall act as that example's simulated host while the example is open. No other example, no shared link (PG-15) and no template typed by the person shall start one.
- **PG-41 (M).** The simulated host shall be deterministic: the same commands, given at the same steps, shall give the same states, values and revisions. It shall use no random number, and its timers shall only decide when a step happens, never what it does.
- **PG-42 (M).** When an intent from any view (Web, Web terminal, Raster) names one of its commands, the simulated host shall check it against its own state, not the screen shown, which may be out of date. If the command is allowed, the host shall apply it. If it is not, the page shall answer it with a refusal note in the intents pane, naming the command and the state, and shall leave the screen unchanged.
- **PG-43 (M).** The simulated host shall change the screen only by writing the template's parameters into the edited-values overlay (PG-03): values read as any values are (TP-15) and filled and checked by the page engine as any document (TP-20). It shall never rewrite the Values text or the template, build a document itself, or touch a secret entry (PG-13).
- **PG-44 (M).** When the simulated state changes, the page shall fill exactly one new revision of the screen, as the host contract asks of a host. A step that changes nothing the screen shows shall give none, and a refused command none.
- **PG-45 (M).** When the person edits the template or the Values, presses Reset, opens another example or opens a shared link, the page shall stop the simulated host and all its timers. **(S)** The page should offer a control to run it again ("Run the simulated PLC"), which starts it from the Values text.
- **PG-46 (M).** The simulated host shall run entirely in the page: it shall open no connection, send nothing anywhere and store nothing (PG-10). **(W)** No connection to a real controller or field protocol (OPC UA, Modbus, MQTT) in the playground.
- **PG-47 (M).** When the simulated state changes, the page shall announce the new state through its live region, at most once per change, in place of its "no errors" announcement; a refusal shall be announced once too. The simulation's status and its control shall be reachable with the keyboard (PG-35).
- **PG-48 (M).** A simulated host shall never be presented as a safety function. An example that has one shall have no emergency-stop control, and its description and its screen shall say that a real emergency stop is hard-wired, outside any HMI (MUI-056, section 4). The page shall present it as a supervisory mock-up.
- **PG-49 (S).** The PackML example's host should follow ISA-TR88.00.02: its 17 states and 9 commands; the acting states ending with state complete, Execute ending with state complete when its batch is made; Stop allowed from every state but Stopped, Stopping, Aborting, Aborted and Clearing; Abort from every state but Aborting and Aborted; Clear from Aborted to Clearing to Stopped; Reset from Stopped or Complete to Resetting to Idle; Start from Idle to Starting to Execute; Hold and Unhold, Suspend and Unsuspend through their acting states; and the unit mode changing only where no batch is under way, Manual allowing no Start. Its delays should be configurable, about 1 s per acting state and one simulated second per second in Execute, Held and Suspended. The gallery's tests should check that each of its values enables exactly the commands its state allows, and the browser check should go through Start, Hold and Unhold, Abort, Clear and Reset, a refusal, the announcements and the stops. **(C)** Other examples could have simulated hosts later, such as the instruments' pumping station.

**Build and site**
- **PG-30 (M).** The playground shall be static files in the `manyui-rs.github.io` repository (MIT): HTML, CSS, TypeScript built with Bun (as MUI-036 builds `web`), and the WebAssembly modules. There is no server-side code.
- **PG-31 (M).** The WebAssembly modules shall be built reproducibly, as `web`'s packages are: pinned revisions, the toolchain from `nix/pins.json`, built twice and compared, and a `MANIFEST.md` with each file's SHA-256 and the revisions it was built from (manyui-rs, manyui-raster, web), covering the template filler and the page engine too.
- **PG-32 (M).** The page shall load a renderer's module only when its tab is first opened, so that opening the page costs the web view and the template filler only. The raster module, with its embedded fonts, is the largest (about 4.9 MB raw, fonts included, as built at step 4b). The MANIFEST shall give each module's raw, gzip and brotli sizes against a stated budget: at most 1.5 MiB brotli for the raster module, so that it cannot grow silently. The budget was 1 MiB until step 4b measured 1,235,228 bytes with brotli, about 684 KB of them the six embedded Noto fonts; the owner chose to raise it rather than draw with fewer fonts than KMS does (2026-12-26).
- **PG-33 (M).** The page shall show the licences of what it ships: MIT for ManyUI-rs, the OFL notices of every embedded font (`FONT_NOTICES`), and any bundled JavaScript or TypeScript dependency (with a plain text area, PG-34, there should be none beyond `web`'s own).
- **PG-34 (S).** The editor should be a plain text area with line numbers, usable with the keyboard alone. A code editor library could come later, only if its licence is permissive (MUI-054) and it is served from the site itself.
- **PG-35 (M).** The page shall be accessible: tabs as an ARIA tab list, errors announced, every control reachable with the keyboard, and the Web view keeping its accessibility (MUI-009). The Raster view is a visual preview: its canvas is labelled as an image and points to the Web and Line mode views for assistive technology. Line mode is plain text in a text region.

## 4. What it needs first

1. MUI-066 stage 1 (`manyui-template`), with filling in WebAssembly (TP-34, brought forward for this page; the size budget of a console engine does not apply here).
2. A small engine for the page, in WebAssembly, that fills a template and draws it with `manyui-cli` into text and with `manyui-raster` into RGBA pixels. `web` and `webterminal` already have their own modules.
3. The examples as fixtures of `manyui-template` (PG-21).

## 5. Order

1. This specification, reviewed.
2. The gallery's templates as fixtures, alongside MUI-066 stage 1.
3. The page with the Template, Values, Web and JSON tabs.
4. The Web terminal, Line mode and Raster tabs, then Share.
5. Simulated hosts (PG-40 to PG-49), with the PackML example's PLC.

## 6. Questions for review

1. Settled: no separate Desktop tab (ClusterConsole, KmsConsole, Installer); see the Raster tab in section 2.
2. Settled: about 2 MiB for the raster module, loaded on demand, is acceptable (KmsConsole, Installer, DesktopApp), under PG-32's budget. Measured at step 4b: 4.9 MB raw and 1.18 MiB with brotli; PG-32's budget is raised to 1.5 MiB brotli (the owner, 2026-12-26).
3. Settled: the playground acts as the host for text entries (PG-03), with PG-13 for secrets (ClusterConsole, Installer).
4. Later, once the widgets exist: a tabs widget for the notes workspace, and a settings page with its modules as checks (editable toggles).
