# A graphical renderer for Linux KMS

Status: **approved by the owner on 2026-12-18** ("selon ta reco": the recommendations of section 10 are adopted). Not implemented. Code is merged only with the owner's go or the AI ManyUI agent's review (back on 2026-12-22). The text interface, `manyui-tui` and `manyui-cells` are unchanged by this design.

## 1. The problem

Installer/gui (main `df25241`, MIT) owns the display, the keyboards and the virtual console through `manyui-kms-platform` (`b60a75f`). But it draws with `manyui-cells`: a fixed-width Terminus cell grid laid out by `manyui-tui` in its console presentation (`Presentation::console`, `Theme::from_tokens`). The captures (`installer-gui-plan.png`, `installer-gui-disk.png`, 1280 × 800) look like the TUI. They show:

- line borders, lists of text rows, and a reverse-video highlight;
- a key-hint line;
- no proportional font, no buttons, no logo, no pointer, and no free layout;
- the product's identity reduced to three colours: accent, text on the accent, and warning.

The goal is a second renderer for the same ManyUI documents. It is a real graphical one, an alternative to the cells, and not a replacement for the TUI.

## 2. What stays the same

These are the invariants every stage must keep. Each has a test (section 9).

- **Public documents only (MUI-018).** The renderer receives a `manyui_core::Document`, never a `PrivateView`, and refuses any `Slot` before writing a pixel (`OnScreenOnly`). Recovery keys and QR codes stay on the TUI on the second console until UI-013's clearing contract is qualified. This design does not change that.
- **The product keeps input and secrets.** Installer's Session is the only input path. A secret field reaches the renderer as `Widget::SecretEntry` (MUI-047): a count, never a character.
- **Keys act only on the frame on screen (MUI-022, MUI-029).** The same frame-token rules as `ControllerGate`:
  - draw, submit, then commit only on the platform's report of that submission;
  - host focus (`replace_document_focused`);
  - exits always pass, navigation only while on screen, and actions only while `can_act`.
- **Errors carry no screen text.**
- **The platform is unchanged:** DRM master, two dumb XRGB8888 buffers and page flips, VT_PROCESS, EVIOCGRAB keyboards decoded with the engine's XKB tuple, input generations (`kms-input.md`), tty recovery, and the card chosen by property. The renderer only fills a public back buffer.
- **MIT.** The renderer is MIT; its dependencies are MIT, Apache-2.0, BSD or Zlib; fonts are OFL-1.1. There is no Slint and no GPL (LIC-004).

## 3. Where it lives

### 3.1 Crates

```
manyui-core          documents, widgets, labels (unchanged; one optional addition, 6.3)
manyui-gate (new)    ControllerGate and FrameToken, moved out of manyui-cells, renderer-neutral
manyui-tui           unchanged
manyui-cells         unchanged API; re-exports manyui-gate's types
manyui-raster (new)  the graphical renderer: layout, text, shapes, logo, into public pixels
```

**`manyui-gate`.** Today the frame-token logic lives in `manyui-cells` and stores a `manyui-tui` `DocumentController` and `PageInfo`. The new crate makes it generic over a small `Controller` trait:

- `focused_choice`;
- `set_focused_choice`;
- `handle(key) -> Outcome`;
- `page()`.

Both renderers then share one audited implementation of the epoch, frame, `presented` and `can_act` rules, including their tests. `manyui-cells` re-exports the types, so Installer/gui's code does not change for the cells path.

**`manyui-raster`.** It depends on `manyui-core` and `manyui-gate`, and on no terminal crate. It owns:

- **a layout engine:** boxes, text runs, line breaking;
- **a text engine:** shaping, hinting, glyph cache;
- **a painter:** rectangles, rounded rectangles, coverage-masked glyphs, a vector logo;
- **its own controller:** focus and scroll in layout units. It reuses `manyui-core`'s `Navigation`, `ListFocus` and `TileFocus` for the semantics, so keys mean the same as in the TUI.

Its draw call mirrors the cells renderer:

```rust
let mut renderer = GraphicalRenderer::new(fonts, style, width, height)?;
let token = renderer.draw(&mut gate, &labels, &mut target)?;   // FrameToken, as today
```

### 3.2 The target, and damage

The cells target trait has only `fill_rect`. That is too narrow for antialiased text. `manyui-raster` draws into its own off-screen public canvas: `u32` XRGB, bounded like `PublicImage`, and never holding a secret by construction (section 2). It then gives the host the **damaged rectangles** of that frame. The host copies them into the mapped back buffer.

With two buffers, the damage the host copies is the union of this frame's and the previous frame's changes. The renderer keeps both, so the host does not have to. A full repaint is always correct, and is what happens after `Lost`, on the first frame, and on a size change.

`manyui-kms-core::surface::Surface` already offers `copy_xrgb8888_le`. This renderer asks for two small platform additions, both on KmsConsole's `kmsconsole/kms-platform` branch for an AI agent's review and both after this design is approved:

- a rectangle variant, `copy_rect_xrgb8888_le`, public-pixel only;
- the connector's physical size, `mmWidth`/`mmHeight` (4.3).

### 3.3 How Installer chooses

- **Installer/gui** gains a renderer choice:
  - `--renderer graphical|cells`, default `graphical` once Stage 1 is qualified;
  - automatic fallback to cells (section 4.4).
  - The loop, the ports, the gate and the input stay as they are. Only `Frames` holds a `Renderer` enum instead of a `CellRenderer`.
- **installer-manyui**:
  - The graphical path uses `project_window`, which already exists. It uses the window layout: no cursor glyph, and the structured activity (steps, progress, elapsed) is projected.
  - The cells path keeps `project`.
  - A new `brand_style(screen) -> Option<BrandStyle>` returns the **chosen scheme's** full colours and logo (UI-007..UI-010: accent, on-accent, background, surface, text, muted, focus, warning, error, and `logo_svg`). This replaces the three-token `brand_tokens` for this path. `brand_tokens` stays for the cells and the TUI.
- **The TUI** on the second console is untouched: speech (UI-012), recovery and QR screens, serial use.

## 4. Text

### 4.1 Rasteriser: `swash`

| Crate | Licence | Shaping (kerning, marks) | Hinting | Notes |
|---|---|---|---|---|
| `swash` 0.2 (+ `skrifa`, `zeno`) | Apache-2.0 OR MIT | yes (GPOS, GSUB) | yes (skrifa: TrueType interpreter and autohinter) | subpixel positioning, variable fonts; pure Rust; used by cosmic-text |
| `ab_glyph` 0.2 | Apache-2.0 | no | no | simple outline coverage |
| `fontdue` | MIT OR Apache-2.0 OR Zlib | `kern` table only | no | fast, simple layout |
| `cosmic-text` | MIT OR Apache-2.0 | yes (rustybuzz) | via swash | brings fontdb and a full text system: more than an installer needs |

The proposal is **`swash`**:

- **Hinting** matters at 1024 × 768 and on 13" panels at 100 % scale, the installer's common case. Unhinted 13–15 px text is visibly blurrier.
- **Correct French:** GPOS kerning, combining marks for decomposed input, and `'`/`’` and `«  »` spacing with the font's own metrics.
- **A permissive dual licence.**

Line breaking uses `unicode-linebreak` (MIT OR Apache-2.0), plus the French non-breaking space before `: ; ! ?` that Installer's texts already carry. Bidirectional text is not needed for the products' languages (fr, en) and is refused, like the cells refuse unsupported glyphs: a whole-frame refusal, then fallback.

### 4.2 Fonts

- **Embedded default:** a sans-serif family in Regular and Bold, OFL-1.1, unmodified, with the same provenance discipline as Terminus: archive hash, per-file hashes, `OFL.TXT` installed with the package, and the Reserved Font Name respected.
  - Proposed: **Noto Sans** (hinted static TTF, broad Latin coverage, packaged in nixpkgs).
  - Alternative: **Atkinson Hyperlegible Next**, designed for low-vision legibility. It is worth a side-by-side capture before choosing.
  - The choice follows a coverage test like the Terminus corpus: ASCII, Latin-1, Latin Extended-A, French punctuation and spaces (U+00A0, U+202F), `œ Œ æ Æ ’ « » … – —`, every glyph present in both weights.
- **A product's font** (optional, later): a profile could name its own OFL or Apache font. It would get the same coverage test, and refusal means the embedded default is used. Not needed for Stage 1.
- **Size of the payload:** about 0.5–1 MiB for two weights of a Latin subset. It is measured at Stage 1 and reported against UI-005 (start time) and the medium's size.

### 4.3 Scale

The text size follows the display:

- the base size is chosen so that a line of body text holds about 70–90 characters in the content column, and the content column is capped at 960 px;
- from the connector's physical size when the connector reports one: a DPI-based scale, 1×, 1.25×, 1.5× or 2×, rounded to a whole pixel size. The platform does not read it yet (KmsConsole, 2026-12-18). It needs a small addition: the DRM connector's `mmWidth`/`mmHeight`, where 0 means unknown, as under QEMU;
- otherwise, including whenever the size is 0, from the mode's height: 768 → 1×, 1080 → 1.25×, 1440 → 1.5×, 2160 → 2×.

The scale is fixed for the session, so the layout does not move between frames.

### 4.4 Fallback to cells

The graphical renderer refuses a whole frame, before writing, when:

- a character has no glyph in the embedded font;
- the text is bidirectional;
- a widget is not yet drawn by this stage;
- the content cannot be laid out at the display's size.

Then **Installer/gui draws that screen with the cells**, exactly as today. The refusal carries only a category, never text, and the reason is counted in the session log. Font loading failing at start (a corrupt or missing font file) selects the cells for the whole session. Nothing is ever shown partially.

## 5. Layout and widgets

### 5.1 Page structure

```
┌──────────────────────────────────────────────────────────────┐
│ [logo]  Product name                         step 3 of 7     │  header (surface colour)
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   Title (large)                                              │
│   Body text, warnings, lists, fields …                       │  content column, ≤ 960 px,
│                                                              │  scrolls when it must
│                                       [ Retour ] [Continuer] │  actions
├──────────────────────────────────────────────────────────────┤
│  ↑↓ choisir   ⏎ valider   Échap retour   Ctrl+C arrêter      │  hint bar (footer)
└──────────────────────────────────────────────────────────────┘
```

- **Header:**
  - the product name and the logo from `BrandStyle`;
  - the logo is SVG rasterised with **`resvg`/`usvg`** (Apache-2.0 OR MIT), with the `text`, `raster-images` and system-font features disabled, so a logo can neither load anything nor depend on fonts;
  - it is rendered once per scheme and size, and cached as public pixels.
- **Content column:** centred, with margins. The document title is large, and groups become sections with their label as a heading.
- **Footer:**
  - pinned, as in every ManyUI renderer;
  - Installer's footer holds the field, feedback and the hint line;
  - hints are drawn as key caps followed by their label, parsed only from the projection's hint widget, otherwise drawn as text (6.3).

### 5.2 Widgets

| Widget | Drawn as |
|---|---|
| `Text`, `Muted` | paragraphs, with muted colour for `Muted` |
| `Warning` | a box in the warning colour, with an icon drawn as shapes and the `Labels::warning` prefix kept as text: the colour is never the only cue |
| `Field` | label/value rows in two aligned columns |
| `Check`, `Step` | a row with a drawn mark (✓, ✗, …) and the state word kept as text |
| `Choice` | **list rows** (radio-like, full-width, focus ring and fill) or **buttons** (section 6.3); disabled ones are greyed with the `[unavailable]` word kept |
| `Progress` | a bar, with the amount as text beside it |
| `Elapsed` | the time as text, with an activity mark drawn by the renderer from `frame` |
| `Tree`, `Table` | rows under column headers with real columns (proportional text, measured widths, ellipsis), focus as in the TUI; Stage 2 |
| `Tiles` | not drawn in Stage 1 or 2 (cells fallback) |
| `Link`, `Status`, `Filter`, `Pager`, `Untrusted` | as text rows in Stage 1, with tone marks kept; boxed in Stage 2 |
| `SecretEntry` | an input box with the label, `length` dots (●), and a caret when `cursor` is set; the dots are drawn as shapes, not glyphs (MUI-047) |
| text field (hostname…) | Stage 2, after a public text-entry widget is specified (MUI-048, 6.3) |
| `Slot` | refused (`OnScreenOnly`): the screen goes to the TUI, as today |

### 5.3 Light and dark, and contrast

`BrandStyle` carries the chosen scheme (UI-010). The renderer:

- checks every pair it uses: text on background, text on surface, on-accent on accent, focus ring against background, muted text. The thresholds are WCAG 2 (4.5:1 for text, 3:1 for the focus ring and borders), using the helpers already in `manyui-cells` (`Rgb::contrast`);
- uses a built-in, accessible fallback scheme for the failing pair, never a colour that fails. UI-008 makes the engine check the scheme already, so this is a second line of defence;
- keeps every non-colour cue: focus has a ring and a fill, a warning has an icon and its word, and a disabled choice has its word. This covers the ROADMAP request (`kmsconsole/roadmap-scheme-colours` `e19ad53`) for this renderer. The cells' `Theme` can follow separately.

### 5.4 Drawing areas: the stroke cache (MUI-055, the owner 2026-12-26)

Sketcher, a graphics-tablet tester, shows a new document on each pen frame, its strokes growing. Each frame repainted every stroke, so drawing slowed as the person drew: in a 1280 × 900 window, a frame took 6 ms with 1,000 points, 14 ms with 10,000 and 58 ms with 60,000 (Sketcher's measurements), past a 60 Hz frame (16.7 ms) from about 10,000 points. The owner approved a cache of the pixels of the strokes already drawn on 2026-12-26.

Strokes are painted one after the other, each blended over the pixels the earlier ones left, inside the area's clip. The area's pixels after all its strokes but the last are therefore exactly what a full repaint of the next frame reaches before its own later strokes, as long as nothing else that is painted under or with those strokes changed. Restoring those pixels and painting only the strokes after them gives the same bytes as a full repaint.

MUI-055 said the renderer never stores the strokes. That stays: the cache holds pixels, derived data like the canvas, never strokes as data. To know the earlier strokes again it keeps a keyed fingerprint of them. A compare of their length and prefix would need the strokes kept, which MUI-055 forbids. A hint from the host that strokes are only appended would trust the host, and a wrong hint would draw wrong pixels.

Requirements use EARS. Priorities use MoSCoW, as in 6.4.

- **SC-01 (S).** Where the host turns the stroke cache on, the renderer shall keep, for each drawing area of a public frame, the area's pixels after all its strokes but the last (the stroke being drawn). On a later public frame whose earlier strokes are unchanged (SC-03), it shall start the area from those pixels and paint only the strokes after them. The cache is off by default, and the host turns it on for screens that show a new document on each pen frame.
- **SC-02 (M).** The renderer shall keep only derived pixel data, as its canvas does, and a keyed fingerprint of the strokes those pixels hold. It shall never keep the strokes, their points or the document. The kept pixels shall stay in the renderer's memory only: never written to a file, never sent, never exposed through the public API, and never given to assistive technology (Sketcher's constraint).
- **SC-03 (M).** The renderer shall use an area's kept pixels only when everything that decides them is what they were painted with:
  - the area's widget ID, its place on the canvas, its clip and the scroll offset;
  - the scale (the line widths), the ink and the scheme;
  - what lies under the strokes. The pixels are kept only when it is one colour, as the area's own opaque surface is, and that colour is checked again on each frame;
  - every earlier stroke. They are compared by a 128-bit fingerprint keyed with a random key of the renderer, which takes each stroke with its number of points and each value by its bits, as `StrokePoint`'s equality does. Two different sequences of strokes then match only by chance, about once in 2^128, and no document can be made to match on purpose.

  Otherwise the renderer shall paint the area whole, then keep it again.
- **SC-04 (M).** When a new screen is drawn, the canvas is resized, the theme or the scale changes, or the host sets the cache's size, the renderer shall drop every kept pixel. When a frame does not paint an area, the renderer shall drop that area's pixels after the frame.
- **SC-05 (M).** The renderer shall never keep anything of a private frame (MUI-047, MUI-050). A private draw shall paint every area whole, keep nothing, and drop the pixels kept from the public frames before it. A document holding a drawing area is never private (MUI-055), so this rule is a second line of defence.
- **SC-06 (M).** Every frame drawn with the cache shall be byte-identical to the same frame repainted whole. Tests shall compare the two over sequences of frames in which strokes are appended, the last stroke grows, an earlier stroke changes or is removed, the scheme and the scale change, the area moves and scrolls, a new screen is shown and a private frame is drawn. The goldens, drawn without the cache, shall stay unchanged.
- **SC-07 (M).** The cache's memory shall be bounded: one image per drawing area, of the area's visible part only, for at most a fixed number of areas. An area's image shall be freed when the area disappears. Between frames, all the images together shall take no more than the canvas.
- **SC-08 (S).** The renderer should count the areas started from kept pixels and those painted whole, as a diagnostic for a host checking its wiring.

In `manyui-raster`:

- `GraphicalRenderer::set_stroke_cache(areas)` turns the cache on for up to `areas` areas, at most `MAX_STROKE_CACHE_AREAS` (8); 0, the default, keeps none.
- `stroke_cache_stats()` gives the counts of SC-08.
- A resize, a new theme and a new scale make a new renderer, whose cache is empty (SC-04).

Each frame still takes the fingerprint of the earlier strokes, which grows with them but costs far less than rasterising them, checks the area's surface and copies the area's pixels. The time left is to be measured by Sketcher. Turning the cache on in `manyui-desktop` is a later step.

## 6. Input

### 6.1 Keyboard (Stage 1)

Keyboard input is unchanged: the same keys from the platform, the same Session, the same gate admission. Up/Down move within a list or between buttons, Tab moves between zones (list, then actions), Enter acts, and Escape goes back. These are the TUI's keys, so the hints stay true.

A host that keeps its own selection and sends every key to its session (Installer's gui) may leave out Tab traversal to OK and Retour: there Enter is OK and Escape is Retour, so the buttons add nothing to the keyboard, and a focus on Retour would make Enter go back, a reflex risk on passphrase and confirm-phrase screens (Installer, 2026-12-20). The focus then stays on the list, and OK and Retour are reached with the pointer or with Enter and Escape. This is a host choice, not a gap; if the owner asks for Tab, it is revisited.

### 6.2 Pointer and touch (required, the owner 2026-12-20)

the owner, 2026-12-20: « on devrait pouvoir tout faire à la souris ». Every step of a screen can be done with the pointer alone, as with the keyboard alone; typing text (a passphrase, a host name) stays a keyboard step, since there is no on-screen keyboard. This replaces decision 4 of section 10.

**Platform (`manyui-kms`, KmsConsole).**
- Pointer devices are grabbed too (`EVIOCGRAB`): relative mice and touchpads (`REL_X`, `REL_Y`), absolute devices (`ABS_X`, `ABS_Y`: QEMU's tablet, touch screens), the left button and the wheel. Their events carry the platform's input generation; events of an older generation are dropped, as keys are (`kms-input.md` §5, §6).
- The platform gives the renderer positions in display pixels, clamped to the display, a button press and release, and wheel steps. It keeps no history of positions.

**Renderer (`manyui-raster`).**
- **Hit-test against the presented frame.** The layout of each drawn frame is kept with its `FrameToken`; a pointer event is tested against the layout of the frame on screen, never the one being drawn.
- **One click.** A press on a choice focuses it and is drawn. The release on the same choice acts, through the gate, only if the frame on screen shows that focus (`can_act`, the rule of Enter). A release elsewhere, or before the focused frame is on screen, only focuses: nothing acts on a frame the person has not seen.
- **OK and Retour** (the owner, 2026-12-20: « il manque OK cancel »; he then chose « Retour » = Escape for the second button, since Escape goes back on Installer's questions and stopping the install is a separate, confirmed path). The product says which of the two keys a screen takes (MUI-052, below), and the renderer draws, not the product:
  - **OK** (`Labels::ok`) on a screen marked `with_ok()` (Enter answers it) that has no action of its own (MUI-051). It does what Enter in a field does: on a question with choices, `Select` of its first choice, only if it is enabled and an option, or of the option the person selected on purpose, and otherwise nothing, never a later choice the renderer picked by itself (the owner, 2026-12-31: [text entry §5](text-entry.md)); or `RasterOutcome::Confirm` on a screen without choices (text, secret), which the host handles as its Enter;
  - **Retour** (`Labels::back`) on a screen marked `with_back()` (Escape goes back). It does exactly what Escape does.
  They are not choices of the document, so the protocol, the engine and the TUI do not change. No pointer action stops the installation.
- **Selection is not focus.** On such a screen, the list's cursor (the selected option) and the focus are kept apart: arrows move both together in the list; Tab moves the focus to Retour, then OK (list, Retour, OK), and the cursor stays; Enter on the list acts on the cursor, and OK acts on it once the person selected it, else on the first choice if enabled (text entry §5). The radio dot marks the cursor wherever Enter or OK acts on it (6.4, KG-06): while OK has the focus it stays on the selected option; while Retour has it, every ring is empty. With the pointer, a click on an option selects it, a double click acts on it, and a click on OK or Retour acts. A click on an action of the document (a button) acts.
- **Scrolling.** The wheel scrolls the content column; the scrollbar (Stage 2) can be clicked and dragged.
- **Hover.** None: focus moves only on a press, so the keyboard and the pointer share one focus and never disagree.
- **The cursor** is drawn by the renderer as a sprite (an arrow, black with a white outline, 2 × the unit), damage-tracked, shown on the first pointer event and hidden after a key.
- A new screen starts with the focus on the list, never on Retour, so a reflexive Enter cannot go back. It opens at the top, not scrolled to that focus (6.4, KG-01). While OK or Retour has the focus, a masked field's box loses its focus colour; its caret stays.
- **The private notice** (MUI-050) has no cursor yet: its acknowledgement can be clicked, but the pointer is not shown there until the private frame draws the cursor too (a follow-up, Installer 2026-12-20).
- A pointer never enters text, and never into a secret field. Touch: a tap is a click; there are no gestures.

**Model (MUI-052).** Two flags: `Document::with_ok()` and `has_ok()` (Enter answers this screen), `Document::with_back()` and `has_back()` (Escape goes back on it). `manyui-document/1` gains optional `"ok": true` and `"back": true`, each absent otherwise, so documents without them keep their bytes. Renderers that draw no buttons ignore them. `web` draws them too (web branch `rtl-fixes`, 2026-12-26), as `manyui-raster` does: Back then OK at the end of the screen, in the document's direction, named by the host's labels (`ok`, `back`, as `Labels::ok` and `Labels::back`). OK is drawn on a screen marked `with_ok()` that has no action of its own (MUI-051) and does what Enter does: it chooses the screen's target, the first choice, only if it is enabled, else nothing (the owner, 2026-12-31: never a later choice; in the raster, the option the person selected on purpose instead, text entry §5), or, on a screen without choices, gives the `confirm` outcome. Back is drawn on a screen marked `with_back()` and gives the `cancel` outcome. Outcomes are no `manyui-intent/1` events: the component gives them to the host's `onOutcome`, which handles them as its Enter and Escape, and does not draw a button whose outcome no host hears (Back, and OK without choices). Both are held while an edit is in flight, as Enter is (MUI-048). The choice OK answers is marked (CA-01): a dot before its label and bold, never colour alone, `aria-current="true"`, and it describes OK (`aria-describedby`). One predicate decides what OK and Enter from a text entry take and what is marked (KG-07's rule): never an action (CA-03), and not a target a revision moved by itself until an Enter or OK confirms it, the next one acting (KG-08d). A choice clicked still acts at once, as before, and Escape keeps the meaning the page gives it: it is not bound to Back.

**Product (Installer).** Installer sets `with_ok()` on its questions (choice, disk, text, secret, confirm phrase, notice) and `with_back()` exactly when the screen's hints contain Escape; so a question asked within an install step (the recovery notice, a FIDO2 PIN), where the engine refuses `back`, gets OK but no Retour. Neither is set on the plan, Running, Finished, Failed or Connecting; it marks its own actions (MUI-051) and sets `Labels::ok` and `Labels::back` (« OK », « Retour »). Screens that have their own actions (the plan's Retour/Installer, the notice's acknowledgement) get no OK or Retour. The hints stay as they are: they describe the keyboard, and the buttons describe themselves.

**Tests.** Unit tests of the hit-test against the presented frame, of press/release across frames, and of the cursor's damage; DesktopApp's VM test drives a whole install with QEMU's absolute tablet only, no key except text entry.

### 6.3 What the model may need (proposals, each separately reviewed)

- **Actions versus list.** Today a screen's list items and its Back/Continue are all `Choice`s. Stage 1 uses a rule:
  - trailing choices after the last non-choice widget, at most three, are buttons;
  - a run of choices before them is a list.
  Stage 2 replaces the rule with an explicit grouping by the projection, for example a `Group` whose id is `actions`, or a small role on `Group` (MUI-04x). That needs Installer's approval.
- **Key hints.** The hint line is text today. A structured `Widget::Hints(Vec<(key, action)>)` would let the renderer draw key caps without parsing. This is optional; Stage 1 draws the text.
- **Text entry.** A public `TextEntry { label, value, cursor }` for non-secret fields (host name), specified with the rule that no secret is ever typed into a document (MUI-039, MUI-047).

### 6.4 The first frame of a screen and the radio mark (the owner, 2026-12-26)

Two decisions of the owner, for `manyui-raster` on KMS and on the desktop alike. Before them, a new screen was scrolled at once to its first focus (the first text entry, for example), which could push the heading and the state off the screen; and a list drew a dot in the ring of its cursor even while another zone had the focus, so that the first enabled choice, the cursor by default, read as the current option.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

- **KG-01 (M).** When a new screen is drawn for the first time, the renderer shall lay it out at scroll offset 0, whatever has the focus. The first focus is unchanged: the first tree, table or tiles, else the first enabled text entry, else the list.
- **KG-02 (M).** When a key moves the focus or acts on it (Tab and Shift+Tab, the keys that move the focus in a list, a tree, a table or tiles, a press on a target), the next frame shall scroll the focus into view. Page, line, Top and Bottom keys that only scroll shall not.
- **KG-03 (M).** When an edit or a caret move is sent for the focused text entry, the next frame shall scroll that entry into view, so that a person never types into an entry they cannot see.
- **KG-04 (M).** When the host sets the focus on a screen already drawn (`replace_document_focused`, after its own key), the next frame shall scroll it into view. When it sets the focus of a new screen (`new_focused`, or `replace_document_focused` with another screen ID), KG-01 applies.
- **KG-05 (M).** When a new revision of the screen on display is drawn, the renderer shall keep the scroll offset, clamped to the new content, and shall scroll only when the revision moves the focused row or tile (MUI-027).
- **KG-06 (M).** The renderer shall draw a dot in the ring of the list's cursor whenever Enter or OK would act on it: while the list has the focus, and, when the cursor is an option that OK or Enter in a field would take (text entry §5), while OK, or a text entry or a text area on a screen marked OK (TA-23, TA-23a), has the focus. Where nothing acts on the cursor (while Back or a tree, table or tiles has the focus, or an action drawn as a row (MUI-051) while the list does not have the focus, or a cursor a revision moved until a press confirms it, KG-08d, which a cursor nobody chose is not when nothing answered before the revision, KG-08e), it shall draw every ring of the list empty. The row highlight and the focus ring are unchanged.
- **KG-07 (M).** The accessibility tree shall say what is drawn: a choice drawn as a row shall be `selected` exactly when KG-06 draws its dot; otherwise no row of the list is selected. One predicate shall decide for activation, the dot and the selected state, so that the three never disagree. Rows of trees and tables and the selected tile keep their own rule.
- **KG-08 (M).** Activation of a row or a tile shall still need it drawn whole and in view (MUI-029): on a new screen whose focused row is below the fold, a first Enter scrolls to it and acts on nothing.
- **KG-08a (M).** When Enter in the list, OK, or Enter in a text entry would act on the list's cursor, and the frame on screen did not draw the cursor's row whole in view, the renderer shall only scroll that row into view and act on nothing; the next press, once a frame shows it, acts. A choice drawn as a button is always in view. This is MUI-029's rule, for list rows.
- **KG-08b (M).** OK and Enter in a text entry shall act on the list's cursor only when it is an option; an action (MUI-051) acts only from its own list (Enter there, or a click), so that a list of commands is never run from a field or from OK.
- **KG-08c (M).** Where the host acts on Enter or OK itself (its session owns the selection, and the gate only gives it the focus), the gate shall not admit that action while the frame on screen did not draw the list's cursor whole in view, or while the cursor is one a revision moved and nobody has acknowledged (KG-08d), and shall offer the host a way to reveal the cursor, which scrolls it whole into view in the next frame and acknowledges it, and says whether anything changed. The host shall then consume the press and act on nothing; it shall act on a later press, once the frame showing the cursor is presented. Both answers shall come from the frame on screen, so that between a new document and its first presented frame nothing is admitted. The host's session moves its own selection, and shall declare why with each focus (KG-08d). In `manyui-raster` (Installer's request, accepted in this form): `HostActivation::can_act_on_choice()` and `HostActivation::reveal_focused_choice() -> bool`, implemented by `ControllerGate`, through `RasterKey::ShowCursor` and `RasterPage::cursor_unseen`; the focus and its cause through `ControllerGate::replace_document_focused_by(document, focus, FocusCause)` (`manyui-gate`, re-exported by `manyui-raster` and `manyui-cells`). `ControllerGate::can_act()` itself stays the gate's rule.
- **KG-08d (M).** When a new revision of the screen on display moves the list's cursor to another choice by itself (the choice it was on became unavailable or was removed, or the list had no cursor) and not because of a key of the person's, the next Enter or OK shall only confirm where the cursor went: it scrolls the cursor's row into view when it is not drawn whole in view, and acts on nothing; the press after that, once a frame shows it, acts (the owner, 2026-12-26: show, then act; the principle of KG-08a). Until that press, Enter and OK do not take the moved cursor, so KG-06 draws its ring empty (its highlight and focus ring stay) and KG-07 does not select it; the dot appearing is what the confirming press shows. The person's own navigation shall acknowledge the cursor at once: the arrows, Home and End outside a text entry (in one they move its caret), Tab and Shift+Tab, the line and page keys and the wheel, and a press or a click on a choice. A cursor that the revision keeps by its ID, even on another row, has not moved. Where the host owns the selection (KG-08c), it shall declare the cause with each focus it gives on the screen on display: the person's key in this turn (`FocusCause::Person`), which acknowledges the cursor, or anything else (`FocusCause::Revision`), to which this rule applies: a focus on another choice than the cursor before is moved, and the same choice keeps the cursor as it was. When the host declares no cause, the renderer shall take it as a revision, the safe default (`replace_document_focused`). The focus of a new screen (`new_focused`, or another screen ID) moves nothing. For OK, Enter in a text entry and Primary+Enter, a cursor that nobody chose is not moved in this sense when nothing answered before the revision (KG-08e).
- **KG-08e (M).** A cursor that nobody chose, neither the person nor the host, shall not be a KG-08d move for OK, Enter in a text entry and Primary+Enter (TA-23, TA-23a) when nothing answered them before the revision, that is when the cursor was on nothing, on an action, on a disabled choice, or on a choice that OK would not take (not the first, chosen by nobody) (the owner, 2027-01-01; Installer's review, 2027-01-01). The renderer shall decide whether the cursor answered from the document that was on screen before the revision, never from the new one. A cursor nobody chose is the first enabled choice a new screen starts on, the one a revision falls back to, the one Tab puts into a list without a cursor, and the host repeating such a cursor (text entry §5). On a screen marked OK, while a text entry, a text area or OK has the focus, when a new revision of the screen on display that changes the screen's choices leaves the list's cursor one that nobody chose, the renderer shall place it on that revision's first enabled choice. A revision that changes no choice, such as a letter typed and echoed, shall not place the cursor: with the cursor on `a` below a first choice `new`, after the person came back from the list, the first Enter shows `new` and the second takes it. When nothing answered before the revision and that choice is the first choice and an option (CA-03), the first OK, Enter in a text entry or Primary+Enter shall take it at once, with no confirming press: with `a` disabled and `b` enabled, the cursor on `b` without a dot, a revision that enables `a` places the cursor on `a`, and the first Enter takes `a` (Installer's check, 2027-01-01). When a choice already answered before the revision, its dot shown, and the revision puts another choice first, the move shall be a KG-08d move: the first OK, Enter in a text entry or Primary+Enter only shows the new target, and the next press acts (the owner, 2027-01-01). While the list has the focus, the renderer shall not place the cursor: a choice still enabled keeps it by its ID, and a cursor a revision moved needs the confirming Enter (KG-08d; Installer's review, 2027-01-01), so that the defect of decision 4 (section 11) stays fixed. When the focus then goes to a text entry, a text area or OK with a cursor nobody chose that no revision placed, and the first choice is enabled and an option, the first OK, Enter in a text entry or Primary+Enter only puts the cursor on that choice and shows it, and the next press acts. KG-08a still applies: a choice not drawn whole in view is revealed first, and the next press acts. KG-08d still applies to a cursor that the person or the host chose, when a revision moves it. KG-06 and KG-07 shall follow the same predicate, so that the radio dot, the accessibility tree's selected row and what activation takes always agree: the placed cursor's dot is drawn, and its row selected, exactly when OK, Enter in a text entry or Primary+Enter would take it. The owner's case: a reply screen marked OK whose first choice, Send, is disabled until there is text, and whose Discard is an action; the cursor nobody chose sits on Discard and OK takes nothing, so nothing answered; once a revision enables Send while the message has the focus, the cursor is placed on Send, and the first Primary+Enter sends. `manyui-tui` already behaves this way when nothing answered before the revision, since it takes the first choice from an entry (text entry §5). *Notes (2027-01-01), left to the owner: `web` draws no list cursor and confirms a target a revision moved by itself before acting (MUI-052, and the `web` paragraph of [actions and options](choice-actions.md)), and whether it should take such a target at once too is open; `manyui-tui`, which draws no dot from an entry, takes a new first choice once a frame has drawn it even when another choice answered before, and whether it should show it first there is open.*
- **KG-09 (S).** A product whose screens relied on the first frame being scrolled to the focus should check them, and record its capture goldens again; the renderer's own goldens are reviewed by the owner from their image diffs.

A private notice (MUI-050) never scrolls, so KG-01 to KG-05 change nothing there.

### 6.5 A pen outside drawing areas (MUI-055, a fix reported by the owner via Sketcher, 2026-12-26)

The owner found, through Sketcher, on KWin/Wayland with a Wacom One, that a pen could not click a button, a choice, a tree row or a tile in a `manyui-desktop` window, while the mouse and the keyboard worked. Once a client binds `tablet-v2` on its connection, the compositor delivers the tool through that protocol only and no longer emulates the pointer for it, and `manyui-desktop` dropped every pen event outside a drawing area: the pen then gave neither pointer input nor a `PenEvent`. GTK and Qt treat a tablet tool outside a canvas as the pointer, and so does `manyui-desktop` now. Requirements use EARS, priorities MoSCoW.

- **PP-01 (M).** Where a tablet tool is outside every drawing area, `manyui-desktop` shall treat tip down, tip up and motion as the pointer's press, release and hover, through the same targets and gate; proximity out clears hover. A tap on a button then acts as a click does, and a tap on a choice, a tree row or a tile as a click on it does (6.2).
- **PP-02 (M).** When the tip goes down over a drawing area, `manyui-desktop` shall report it as pen events until the tip comes up, and never to the pointer, even where the tool leaves the area (the stroke is closed for the host at the area's edge and reopened where the tool comes back, as before). When the tip goes down outside every drawing area, it shall be the pointer's press until the tip comes up, and give no pen event, even over an area.
- **PP-03 (M).** The emulated events shall take the mouse's own path, on the event loop's thread: positions in physical pixels of the window, converted from the tablet's surface coordinates with the window's scale factor as the mouse's are, hit-tested against the frame on screen only (MUI-022), and acting only through the gate and its show-then-act rules (6.4, KG-08). Over a drawing area, pen events stay `PenEvent`s.
- **PP-04 (S).** When the tool leaves proximity or is removed with its tip down, the pointer should leave the window before the release, so that the release acts on nothing. The tool's barrel buttons are not mapped to the pointer, and assistive technology needs nothing new.

## 7. Guarantees and how they are tested

| Guarantee | Mechanism | Test |
|---|---|---|
| A masked secret is never rendered, cached or logged | the renderer only gets `SecretEntry { length }`; dots are shapes; the glyph cache is keyed by public text only; errors carry categories | unit: two frames differing only in `length` differ only inside the field's box; property test over documents: no `DrawError` `Debug` contains document text; review: no `log`/`tracing` of text in the crate (clippy `disallowed-macros`) |
| No private content on KMS | `Slot` refused before any write | unit, as in `manyui-cells` |
| Keys act on the frame on screen | `manyui-gate`, shared with the cells | the 18 `authority.rs` tests run against both renderers |
| tty recovery after `kill -9` | the platform and Installer/nixos's `tty-recover` | the existing NixOS VM tests re-run with `--renderer graphical` (see the note below the table) |
| Card chosen by property, not simpledrm | Installer/gui `card.rs`, unchanged | the existing VM tests with a firmware framebuffer plus virtio-gpu |
| VT switch | platform `Lost`/`Acquired`, `gate.invalidate()`, full repaint on return | VM test: tty1 ↔ tty2 during a screen, then a capture after return |
| UI-012 speech on the TUI | unchanged: speakup on tty2 | DesktopApp's existing speech VM test |
| Performance | glyph cache, logo cache, damage rectangles, no per-frame allocation after warm-up | bench in the VM: first frame and a focus move, at 1024 × 768, 1280 × 800 and 1920 × 1080, on simpledrm/efidrm (no flip, set on CRTC), on bochs-drm (std VGA) and on virtio-gpu. Proposed budgets: focus move ≤ 16 ms, full repaint ≤ 100 ms at 1080p on the VM's CPU; reviewed after the first measurement |
| A drawing area's kept stroke pixels change no frame | kept only for public frames, only pixels and a keyed 128-bit fingerprint, used only when the area, its clip and scroll, widths, ink, background and earlier strokes are unchanged (5.4) | unit: every frame drawn with the cache byte-identical to one without it, over appended, growing, changed and removed strokes, a new scheme and scale, a moved and a scrolled area, a new screen and a private frame; hit and miss counts; goldens unchanged |
| Deterministic rendering | pure-Rust integer and float paths (Rust does not fuse FMA), fixed fonts, a fixed scale per mode, no time-based animation in drawing (the `Elapsed` frame comes from the product) | golden PNGs per screen and per size, in light and dark, byte-compared (`png` crate, dev-only, MIT OR Apache-2.0); crate versions pinned by `Cargo.lock`; any dependency bump re-goldens in a reviewed commit with before/after images |

Re-running the KMS VM tests with the graphical renderer needs a way to pass the flag. Installer/nixos's `modules/media.nix` (main `e952115`) builds a fixed `ExecStart` for the interface and has no `gui.extraArgs` yet (only `engine.extraArgs`). KmsConsole proposes to add it to Installer/nixos once the flag exists in Installer/gui, and to add a `renderer` parameter to its tests. The tests concerned:

- Installer/nixos `checks/media-vm` and `checks/tty-recovery-vm`;
- KmsConsole `tests/installer-proxmox.nix` through `installer-manyui-kms.nix`: full install, `kill -9` and its oracle, VT switch;
- KmsConsole `tests/installer-kms-secret.nix`: masked secret, `EVIOCGRAB`, `K_OFF`/`TIOCINQ` probes, partial entry erased on a VT switch, OCR. Not run yet.

The goldens' reference display is **1280 × 800, virtio-gpu's default mode under QEMU `-vga virtio`**, as the KMS tests run it. 1024 × 768 and 1920 × 1080 are secondary sizes. The mode of `-vga std` (bochs-drm) is measured by a KmsConsole run before its budget is set.

Golden tests run on Installer's real screens: the projections of `installer-frontend` fixtures (the screens already captured: language, keyboard, disk, plan, confirm, running, finish, restore-mode), drawn at three sizes and in two schemes.

## 8. Stages

**Stage 0: this design.** Approval by the owner; review by the AI ManyUI agent on its return.

**Stage 1: usable minimum.**
- Code:
  - `manyui-gate` extracted, with all existing gate tests passing unchanged;
  - `manyui-raster` with the embedded font, header, logo, content column, text, warnings, fields, checks and steps, choices as list rows and buttons (the trailing-choice rule), the progress bar, `SecretEntry` dots, the hint text bar, light and dark;
  - whole-frame refusal with fallback to cells;
  - goldens.
- Installer: `brand_style` in installer-manyui, and `--renderer` plus fallback in Installer/gui. These go on Installer's branches, with Installer's review.
- Qualification: the existing KMS VM tests (tty-recover, card choice, VT switch, keyboard proof) pass with the graphical renderer, plus the performance measurement. the build machine builds and VM runs are booked with the DesktopApp session.

**Stage 2: the rest of the console widgets.**
- Tables and trees with columns (the disk list as a table), and scrolling with a scrollbar.
- Explicit actions grouping and structured hints (model proposals, 6.3).
- The text-entry widget, and boxed console widgets (link, status, filter, pager, untrusted).

**Stage 2b: the pointer** (brought forward by the owner, 2026-12-20): section 6.2.

**Stage 3: options.**
- A product font.
- Tiles.

**Not in these stages:** recovery keys and QR codes on KMS, which need UI-013's clearing and non-export contract first; the GUI's own speech (UI-012, later), which will use `secret_entry_spoken` and `has_secret_entry`.

## 9. Impact

- **Installer/gui:**
  - `Frames` holds either renderer;
  - `--renderer` and per-screen fallback;
  - `project_window` for the graphical path;
  - the package installs the new font's `OFL.TXT` next to Terminus's.
  - No change to the loop, the ports, the platform, the card choice or input.
- **installer-manyui:**
  - `brand_style(screen)`;
  - later, the actions grouping and structured hints;
  - no change to `project`, `project_window` or the goldens of the line or TUI paths.
- **manyui-kms:** the rectangle copy and the connector's physical size (3.2, 4.3), and nothing else.
- **Installer/nixos:** a `gui.extraArgs` option, so the VM tests can choose the renderer (section 7).
- **ManyUI-rs:**
  - two new crates;
  - `manyui-cells` re-exports the gate;
  - the TUI and cells outputs stay byte-identical.

## 10. Decisions (the owner, 2026-12-18)

the owner adopted the recommendations:

1. **Font:** Noto Sans, Regular and Bold, embedded. Atkinson Hyperlegible Next is shown beside it in Stage 1 captures, for a later choice if wanted.
2. **Fallback:** per screen. A screen the graphical renderer refuses is drawn with the cells, and the next screen is tried graphically again. A failure to load the font selects the cells for the session.
3. **Buttons:** at the bottom right of the content column, above the hint bar.
4. **Pointer:** not on the first media. Keyboard only through Stages 1 and 2; the pointer stays the optional Stage 3. *Replaced on 2026-12-20:* « on devrait pouvoir tout faire à la souris »; the pointer is required (section 6.2, Stage 2b).

## 11. Decisions (the owner, 2026-12-26)

1. **First frame:** a new screen opens at the top; the focus is scrolled into view only once a key moves it or acts on it, typing in a text entry included (6.4, KG-01 to KG-05).
2. **Radio mark:** the dot marks the list's cursor wherever Enter or OK acts on it: in the list, and an option from OK or a text entry; elsewhere every ring is empty, and the accessibility tree selects no row (6.4, KG-06, KG-07). This replaces a first, stricter rule of the same day (the dot only while the list has the focus).
3. **Reveal, then act:** Enter or OK on a list's cursor not drawn whole in view first scrolls it into view, and acts on the next press (6.4, KG-08a); OK and Enter in a text entry never act on an action row (KG-08b).
4. **Show, then act:** when a revision moves the list's cursor by itself, because the choice it was on became unavailable or was removed, the next Enter or OK only confirms where it went, and the press after that acts; the person's own navigation acknowledges it (6.4, KG-08d). A defect found by the build gate in the PackML example: in the Aborted state Enter ran Clear, Clear became unavailable, the cursor went to Abort, and a second Enter ran Abort. A host that acts on Enter itself gets the same rule from the gate (KG-08c, Installer's request).
5. **Stroke cache:** `manyui-raster` may keep the pixels of the strokes already drawn in each drawing area, so that a pen frame paints only the stroke being drawn. It keeps pixels, never strokes; it is never used for a private frame; every frame is byte-identical to a full repaint (5.4, SC-01 to SC-08, for Sketcher).
6. **A cursor nobody chose** (the owner, 2027-01-01): a cursor that neither the person nor the host chose (the default first enabled choice, a revision's fallback, Tab into the list) is not a KG-08d move when nothing answered before the revision (the cursor on nothing, on an action, on a disabled choice, or on a choice that OK would not take (not the first, chosen by nobody), judged on the document on screen before it): on a screen marked OK, while a text entry, a text area or OK has the focus, a revision that changes the screen's choices places it on the new first enabled choice, and the first OK, Enter in a text entry or Primary+Enter takes it at once, a choice not drawn whole in view still revealed first. When a choice already answered and a revision puts another first, the move is a KG-08d move: show, then act. Enter in the list, and a cursor the person or the host chose, keep show, then act (6.4, KG-08e).
   - *Installer's wording points* (2027-01-01, after approving): "nothing answered" includes a cursor on a choice that OK would not take, not the first and chosen by nobody; only a revision that changes the screen's choices places the cursor, a typed letter echoed placing nothing; whether the cursor answered is decided from the document on screen before the revision.
   - *Installer's review* (2027-01-01): while the list has the focus, a choice still enabled keeps the cursor by its ID, a cursor a revision moved needs the confirming Enter (KG-08d), and the cursor is placed only while a text entry, a text area or OK has the focus. *The owner's decision* (2027-01-01): the exemption holds only when nothing answered before the revision; the reply screen (Send disabled, the cursor on Discard, then Send enabled) still sends on the first press.
