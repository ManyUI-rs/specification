# Text entry and forms (MUI-048)

Status: implemented in `manyui-rs` for core, JSON and the TUI (stages 1 and 2), in `manyui-raster`, and in `web` (main 2218eee, reviewed by ClusterConsole), with product console engines receiving entry edits (`manyui-app`, `AppIntent::Entry`, manyui-rs main f08946c); the desktop stage is not implemented. The web stage has not yet been run on real Android and iOS devices; that run is pending (the owner's choice, 2026-12-25). Since MUI-057 ([Unicode text](unicode-text.md), UT-02 and UT-06), a value accepts right-to-left text and every character but a line break (LF, VT, FF, CR, NEL, U+2028, U+2029: `entry.value`), and controls are drawn escaped; `entry.direction` is no longer given for right-to-left text. The rules below that refuse right-to-left characters or controls in a value are replaced by those. An insert still holds no control or separator, and bidirectional formatting characters may be typed.

Earlier status: draft. DesktopApp reviewed the desktop, speech and model points, Installer answered its two questions, and KmsConsole reviewed the raster and KMS points, on 2026-12-25; all are folded in below. ClusterConsole's web question, open then, was answered later (question 4). the owner asked on 2026-12-25 for more input fields, Rust first. The KMS graphical renderer's plan reserved MUI-048 for "a public text-entry widget" (kms-graphical-renderer §6.3), for fields such as a host name. Reviewers: Installer (`manyui-core`, `manyui-cli`, `manyui-tui`), KmsConsole (`manyui-raster` on KMS), DesktopApp (desktop, speech) and ClusterConsole (`web`).

## 1. Why

Today a ManyUI document can show a field (`Field`, read only) and a masked count (`SecretEntry`, MUI-047), but a person can only choose. Every text a product asks for, such as a host name, a user name, a search or a label, has to be read by the product itself, outside ManyUI. The TUI products do this, but a graphical renderer (KMS, desktop, web) owns the keyboard and the pointer, so it cannot work there.

## 2. Rule: the host owns the value

The design follows `SecretEntry` and the drawing area (MUI-055). The document holds the value, and the renderer never keeps one of its own.

- A renderer draws the value **from the document only**. It never echoes a key locally.
- What the person types goes to the host as **edits**: insert this text, delete one character back, and so on. The host applies each edit to its own value and sends a new document with the new value and caret.
- Edits are intents of the frame on screen, through the gate (MUI-022). A renderer executes nothing.

Why not a value kept in the renderer and sent on OK?
- One source of truth: the host can refuse, filter or complete as the person types (a host name in lower case, at most 63 characters per label), and every renderer shows the same result.
- The line, TUI and graphical outputs stay functions of the document, and the goldens stay valid.
- A host keeps working when a renderer is replaced (the KMS-to-TUI handover, MUI-039).

The cost is a round trip per key. Every host this targets runs in process with its renderer (KMS, desktop, TUI, and the web through the engine in WebAssembly, MUI-038), so the trip takes microseconds. `webterminal` over a network can predict locally later, as its own step.

**Never a secret.** A `TextEntry` value is public (MUI-018). It is serialized, drawn, kept in frames and spoken. A product MUST use `SecretEntry` for a passphrase, a PIN or a key, and MUST NOT put a secret in a `TextEntry`. The renderer cannot check this. The product's review checks it, and a product such as Installer keeps its own projection check.

## 3. Model

```rust
Widget::TextEntry {
    id: String,
    label: String,          // the accessible name, not empty, such as "Host name"
    value: String,          // the host's public value
    caret: u32,             // in Unicode scalar values, 0..=value's count
    max_length: u32,        // 1..=MAX_ENTRY_LENGTH scalar values
    enabled: bool,
    error: Option<String>,  // the host's message for this field, such as "Letters, digits and hyphens only"
}
```

- `value` holds at most `max_length` scalar values and `MAX_ENTRY_BYTES` (4096) bytes. `MAX_ENTRY_LENGTH` is 1024. A value has **no control character**: no C0 or C1 control, no line break, and no bidi control (`is_bidi_control`). A text entry has one line.
- `caret` counts scalar values, as `SecretEntry::length` does, and falls on a grapheme-cluster boundary of `value` (Unicode extended grapheme clusters, `unicode-segmentation`, MIT/Apache), so no renderer draws a caret inside a combining sequence or an emoji. There is no selection in this stage.
- `value` holds no right-to-left character in this stage, since `manyui-raster` refuses right-to-left text: `EntryProblem::Direction` (`entry.direction`), and `check_entry_intent` refuses an `Insert` holding one, so a frame is never refused for a typed character (DesktopApp's review).
- `error`, when present, is not empty and is bounded like `label`. The renderer shows it with the field and gives it as the field's description, so the person hears it on the field and not only somewhere else on the screen. A form's other messages stay ordinary `Warning` widgets.
- Errors: `DocumentError::InvalidEntry { widget, problem: EntryProblem }`, with `Label`, `Value` (a control character), `Direction`, `TooLong`, `MaxLength` (0 or more than `MAX_ENTRY_LENGTH`), `Caret` (beyond the value or inside a cluster) and `Error`; `#[non_exhaustive]`. `label` and `error` hold at most `MAX_ENTRY_TEXT_BYTES` (1024) and no control character.
- Where it may appear: in the body or in the footer, as `SecretEntry` may (Installer's question pattern keeps the input line in the footer, next to the hints and OK, so that it never scrolls away from its prompt; the footer is always shown whole, and one line fits). In the footer, a `TextEntry` is the only entry, text or secret (`DocumentError::EntriesInFooter`); secret entries without a text entry keep their rule, so a passphrase typed twice still has its two lines (the build machine found the existing case). A document holding one is never a `PrivateView` (`EntryInPrivateView`). It is never a choice.
- `Document::has_entry()`.

Later kinds use the same mechanism: a number entry with bounds and a step, a toggle, and instrument controls (MUI-056, stage 2 of controls). They are separate proposals.

## 4. Edits: `EntryIntent`

```rust
struct EntryIntent {
    screen_id: String,
    revision: Option<u64>,
    widget: String,
    edit: TextEdit,
}

enum TextEdit {
    Insert(String),   // typed, committed by an input method, or pasted; at most 1024 bytes
    Backspace,        // the grapheme cluster before the caret
    Delete,           // the grapheme cluster after it
    Caret(CaretMove), // Left, Right, Home, End, or To(n) for a pointer press
}
```

`Document::check_entry_intent(&intent)` checks the following:
- the screen;
- that the widget is an enabled `TextEntry`;
- for an `Insert`, that the text is not empty, is at most 1024 bytes, and has no control character. A renderer removes control characters before it sends, turns a pasted line break into a space, and turns each TAB (U+0009) into one space (U+0020) instead of removing it (the owner, 2026-12-31, at Installer's suggestion);
- for `Caret(To(n))`, that `n` is at most the value's count and on a cluster boundary.
- for an `Insert`, that it holds no right-to-left character (`IntentError::Direction`).

The errors are `StaleScreen`, `UnknownWidget`, `Disabled`, `InvalidText`, `Direction`, `InvalidCaret`, and `StaleRevision` for `Caret(To(n))` only. `TextEdit::apply(value, caret, max_length)` applies an edit by grapheme cluster, as a host may, cutting an insert between clusters to fit and saying so (`clipped`).

It does not check that the result fits `max_length`. The host clips or refuses, and words why in `error`.

**Revisions.** An edit is relative: it applies at the host's caret, never to a value the renderer copied. So edits typed before the next document arrives still compose in order. An `Insert`, `Backspace`, `Delete` or relative caret move (`Left`, `Right`, `Home`, `End`) made on an earlier revision of the **same screen** is therefore accepted by the check, as long as the widget is still an enabled `TextEntry`. `Caret(To(n))` is absolute, computed on the frame shown, and would point elsewhere after pending inserts: it stays revision-bound (`StaleRevision`), as every other intent does under MUI-027 (DesktopApp's review). This is the one exception, and section 9 asks Installer about it. Installer's review adds three rules:
- **Order.** The renderer sends entry intents in key order, and the host applies them in arrival order.
- **Everything else stays revision-bound** (MUI-027), Enter (OK) and Escape (Back) included. A renderer with edits in flight holds Enter and Escape until the document that follows its last edit arrives, then sends them on that revision. Otherwise typing then pressing Enter fast either loses the Enter (stale) or confirms a value the person has not seen.
- **Every edit is answered.** The host answers every entry intent, whether accepted, clipped or refused, with exactly one new revision of the same screen, even when the value is unchanged, and never answers several edits with one revision: the renderer counts its edits in flight, each new revision counting one off, and the hold ends at zero. An edit typed while a key is held drops the held key, keeping key order: the person goes on typing and presses Enter again on the value they see. That is what releases a held key. A new `screen_id` also releases it: the held key is dropped, since its screen is gone (Installer's review of stage 1).
- **Other revisions while edits are unanswered.** The renderer cannot tell an answer from any other new revision, such as a timer refreshing live values. A revision the host sends between an edit and its answer counts that edit off, so a held Enter goes out early, on that revision. The host has already applied the edit in arrival order and sent its answer, so it refuses that Enter as stale. That fails closed, but the key is lost and the person presses Enter again. An asynchronous host that wants no such loss holds its other revisions of the screen while edits are unanswered, and sends them after its answers. A synchronous host, which answers each edit before the renderer reads the next key, never meets this (Installer's review of the example application).
- **A focus move drops a held key** (Installer's review, 2026-12-31). Any focus move by the person drops the held key, as an edit does, since the person has gone on: Tab and Shift+Tab, F6, an arrow that moves between zones or moves the focused choice or row, a pointer press that focuses elsewhere, and later a focus shortcut. Released after it, the key would act on where the focus went, as another act on the current revision that the host cannot refuse: Enter pressed as the screen's OK came out as the activation of a table's row or the selection of a later choice. A key that moves nothing, such as Down on the last choice or in an entry, is no focus move and keeps the held key. A focus the host gives is not the person's move.
- **What is held.** While an edit is in flight, every other intent the renderer would send is held: Enter (OK), Escape (Back), a choice's activation, and a focus move when that is an intent. Cancel and interrupt (Ctrl+C) are **never** held and always go through at once: on Installer they are the safe-stop path.
- **Only the host's own echo.** The exception covers edits composing on the host's echo of earlier edits, nothing else. A host that changes the value itself (clears it after an error, fills a default) gives a new `screen_id`, or marks the revision after which earlier edits are refused (`Widget::TextEntry` carries no such mark in this stage, so a new `screen_id` is the way). Otherwise keys typed before the change would apply to a value the person never saw.

**Keys, on the renderer side.** While a text entry has the focus:
- printable characters, and the input method's committed text, give `Insert`;
- Backspace and Delete give their edit. Left, Right, Home and End move the caret by grapheme cluster, and a press in the field gives `Caret(To(n))` at the nearest cluster boundary;
- Ctrl+V pastes the clipboard as one `Insert`, line breaks turned into spaces, each TAB turned into one space and the other controls removed, so that `name<TAB>size` gives `name size`, never `namesize` (the owner, 2026-12-31, at Installer's suggestion); Ctrl+C may copy the value, which is public; on the desktop on Linux and Windows it shall copy the whole value and is never Interrupt there, whether or not the screen declares Copy, Ctrl+Q staying Interrupt (the owner, 2027-01-01, [modified keys](modified-keys-menu.md) SC-06a), while `manyui-kms`, `manyui-tui` and line mode keep Ctrl+C as Interrupt (SC-07);
- Enter is the screen's Enter (OK, MUI-052) on a screen marked OK, and nothing elsewhere (**Enter in a field**, section 5), Escape is Back, and Tab and Shift+Tab move the focus;
- no key gives type-ahead in a list.

**Input methods (IME).** The text being composed is the renderer's. It is drawn at the caret, underlined, and is never in the document or an intent. Only the committed text becomes an `Insert`. The desktop takes it from winit's `Ime` events, and the web from composition events. KMS has no input method in this stage: dead keys and compose come committed through xkb. `manyui-raster` takes the composing text and its cursor as a **draw-time parameter**, outside the document, so it is golden-tested yet never enters a frame's document or an intent.

**TUI key API** (Installer's review of stage 1). `DocumentKey` gains `Edit(TextEdit)` and becomes `#[non_exhaustive]`. `DocumentController::decode_key(&self, event)` knows the focus and turns printable characters into inserts only while an entry has it; the free `decode_key` is unchanged for documents without an entry. `Outcome` gains `Entry(EntryIntent)`. Entries are focus zones after the lists, reached with Tab and Shift+Tab.

## 5. Renderers

**Enter in a field** (every renderer; the owner, 2026-12-31, at FileManager's request, **breaking**). Enter in a `TextEntry`, or in a `SecretEntry` where it is a zone (MUI-073 SI-07), answers only a screen marked OK (MUI-052), and does nothing elsewhere.
- **The first choice, only if enabled.** Enter in a field and OK are one act: both answer with the screen's first choice when it is enabled and is not an action (CA-03), and otherwise with nothing. They never fall through to a later choice: with Connect disabled and Save and connect enabled, Enter selects nothing; with Next disabled and Back enabled, Enter does not take Back.
- **No choices.** On a screen marked OK without choices, both give the `confirm` outcome (`RasterOutcome::Confirm`, `confirm` in `web`), as before: Installer's text, secret and phrase questions.
- **A list's cursor** (the owner, 2026-12-31). Where a renderer draws a list's cursor as the selected option (`manyui-raster`, KG-06), a cursor the person moved there on purpose answers instead of the first choice, for OK and Enter in a field alike: an arrow or a press on a row of the list, the host's focus given for the person's key (`FocusCause::Person`, which a new screen's focus is), or its initial focus on a choice (MUI-075). The host's focus also counts whenever it moves the cursor to another choice: with `FocusCause::Revision` it is confirmed first (KG-08d), then answers (Installer's review: a disk list whose selection the host moves). A cursor the renderer put there by itself, which nobody chose, neither the person nor the host, never answers by itself: the first enabled choice a new screen starts on, a screen marked OK whose entry or table holds the initial focus included, the one a revision falls back to, the one Tab puts into a list without a cursor, and the host repeating such a cursor. Such a cursor is not a KG-08d move for OK, Enter in a field and Primary+Enter (TA-23, TA-23a) when nothing answered before the revision, the cursor being on nothing, on an action, on a disabled choice, or on a choice that OK would not take (not the first, chosen by nobody), as the document on screen before the revision says, never the new one (the owner, 2027-01-01; Installer's review): on a screen marked OK, while a text entry, a text area or OK has the focus, a revision that changes the screen's choices places it on the new first enabled choice, and when that is the first choice, the first of these presses takes it at once (KG-08e). When a choice already answered before the revision, its dot shown, and the revision puts another choice first, the move is a KG-08d move: the first press only shows the new target, and the next one acts. While the list has the focus, a choice still enabled keeps the cursor by its ID, and a cursor a revision moved needs the confirming Enter (KG-08d; Installer's review, 2027-01-01). Where no revision placed a cursor nobody chose, as when the revision came while the list had the focus or changed no choice (a letter typed and echoed), the first press in a field or on OK still only puts the cursor on the first choice and shows it, and the next one acts. A cursor the person or the host chose is still confirmed first when a revision moves it. The radio dot and the accessibility tree mark exactly what OK and Enter would take (KG-07), so nothing is marked on a screen without OK while a field has the focus.
- **Guards kept.** A target not drawn whole in view is shown first (KG-08a), and so is a cursor the person or the host chose that a revision moved (KG-08d); where a renderer draws a list's cursor, never one nobody chose that a revision placed while nothing answered (KG-08e; for `web`, a note of KG-08e leaves it to the owner); Enter is held while an edit is in flight (section 4), never behind a secret key (SI-11). A first choice in a region the renderer has collapsed is not revealed: OK and Enter in a field give nothing there, and F6 or Tab reaches the region. A host should put the screen's answer in the same region as its entry (Installer's review, 2026-12-31; revealing the region, as LR-20 does for a focus move, is a later ticket).
- **`manyui-tui`** draws no cursor in the choices while an entry has the focus, so Enter there takes the first choice, even after the person moved the cursor in the choices and came back to the entry. It already follows KG-08e when nothing answered before the revision: a first choice a revision enabled is taken by the first Enter once drawn, with no confirming press. When another choice answered before and a revision puts a new one first, the first Enter in the entry only shows the new one, paging to it as KG-08a does, and gives nothing; the next Enter takes it (the owner, 2027-01-01, as KG-08e). Since the TUI shows no dot from an entry, only that confirming Enter clears the pending move: Tab, the arrows and the scroll keys do not, unlike KG-08d in the raster. A second known difference: where a middle revision leaves nothing answering in the TUI but moves the raster's cursor, the raster shows first and the TUI takes at once, following KG-08e's text (nothing answered just before) once the new choice is drawn. Two such sequences: `a` answers, `a` is disabled while a second choice stays enabled, then `new` comes first; and `a` answers, `new` comes first as an action, then an option `c` comes first (Installer's review, 2027-01-01). If the TUI later marks the chosen option there, it shall follow the raster's rule above. Enter takes the first choice only once a frame has drawn it enabled and whole in view: a revision that puts another choice first is drawn before Enter takes it, and Enter on a first choice that is not drawn whole in view pages to it and gives nothing, the next Enter taking it (KG-08a). The page stays there until another key. It has no `confirm` outcome (MUI-052: the TUI does not change): on a screen marked OK without choices, Enter in an entry still gives `Outcome::Continue`, and a host that answers such a screen reads `DocumentKey::Activate` with `focused_entry()` itself. No host does today; Installer's only entry is a `SecretEntry`, which is not a TUI zone.
- A host marks OK only where its first choice is the screen's answer, never on a delete, power or drain screen. A host form with an entry and choices but no `with_ok()` loses Enter in its fields.

**Text renderers (line mode, TUI, cells).**
- When not focused, the field is drawn as `{label}{separator}{value}`, exactly as a `Text` holding that text, as `SecretEntry` is. The TUI marks the caret with reverse video when the entry has the focus.
- The `error`, when present, is drawn on the next line, as a `Warning` holding it.
- Line mode cannot edit. A product in line mode reads its own input, as it does today.
- The TUI controller gives `EntryIntent`s with the keys of section 4.
- While an entry has the focus, the TUI also places the **terminal's real cursor** at the caret, and hides it otherwise: speakup and braille follow the hardware cursor, not reverse video (DesktopApp's review).

**`manyui-raster`.**
- A one-line box with the label above it, and the value in the body text. The box takes the column's full width, and never less than 12 body ems; in a narrower column the entry is drawn in the text form (`{label}{separator}{value}`) instead, as an instrument falls back to its text, and the frame is never refused for it (KmsConsole's review).
- The caret is a 2 px bar at scale 1, in the text colour, which keeps at least 3:1 against the box fill in both schemes. It is drawn only when the box has the focus, and the focused box also gets the focus ring, so the focus never rests on the caret alone. It does not blink, so frames stay deterministic for the goldens.
- Scrolling, a pinned rule so that every renderer and golden agrees: the box scrolls as little as it can to keep the caret visible, with a margin of one body em on the side the caret is moving towards; `Home` shows the value's start and `End` its end; a value that fits is never scrolled. A pointer press maps through the scroll offset to the nearest cluster boundary.
- The error is drawn under the box in the error colour, with the warning prefix, so that it does not rely on colour.
- In the footer, the box, its label and an error take about three lines: the footer grows by that much and the body shrinks (and pages) to make room, nothing overlaps, and the hints line is unchanged.
- Focus order: the list, the entries in document order, then Back and OK.
- A pointer press focuses and places the caret.
- The 1024-scalar value limit and the 4096-byte budget are fine for KMS. If shaping a long value is slow there, only the visible run is shaped.
- On KMS there is no input method: an `Insert` comes only from decoded keys (xkb, with dead keys and compose already committed).

**Desktop (gui-desktop).** The raster drawing, plus (DesktopApp's review):
- IME only while an entry has the focus: `set_ime_allowed(true)` when one gains it, `false` when it leaves, so the input method never swallows list keys or shortcuts. On a focused `SecretEntry`, `ImePurpose::Password`;
- `set_ime_cursor_area` with the caret's rectangle, in physical pixels, on every frame that moves the caret or scrolls the box;
- one text source: `Ime::Commit` while the IME is enabled, `KeyEvent.text` only when it is not (XIM can deliver both); the `Ime::Preedit` cursor is in bytes and is converted to scalar values;
- AccessKit: a `TextInput` node with label, value and disabled, and one `TextRun` child built from the raster's glyph positions (`character_lengths`, positions and widths, `word_lengths`) with a collapsed `text_selection` at the caret: without it Orca has no caret and cannot read by character. `invalid` is set and the error is kept in the description; that `invalid` reaches AT-SPI is checked with the atspi-probe in the a11y VM test before it is relied on (accesskit_atspi_common 0.21.2 drops some states);
- Control+C copies the whole value to the platform's clipboard and is never Interrupt while the entry has the focus, outside a document holding a `SecretEntry` (MK-06), Control+Q staying Interrupt; on macOS, Cmd+C copies and Control+C stays Interrupt (the owner, 2027-01-01, SC-06a);
- assistive-technology actions: `Focus`; `SetTextSelection` collapsed gives `Caret(To(n))`; `ReplaceSelectedText` with an empty selection gives `Insert`; `SetValue` is refused, since the host owns the value.

**`web`.** A real `<input>` would keep its own value, which breaks the rule of section 2. So the web draws the field like the raster does and listens for `beforeinput` and composition events on a focused element marked `contenteditable` with no content of its own, turning them into `TextEdit`s. ClusterConsole approved this design on 2026-12-25 (question 4); the alternative was an `<input>` reset from the document after each event. As implemented, following the review:
- **Phone keyboards.** At `compositionend`, the field's text is compared with the text drawn. Text added at the caret is one `Insert`. Any other change replaces the smallest range it changed: `Caret(To(end))`, one `Backspace` per grapheme cluster, then one `Insert`, all on the revision drawn. Gboard and iOS prediction recompose a committed word when the caret enters it, and this keeps the word from being inserted twice. It is refused while an edit is in flight, since the caret's place is absolute: the recomposition is lost rather than text the person has not seen being deleted.
- **Enter in a field** answers only a screen marked OK (MUI-052), with its first choice, only if enabled, and does nothing elsewhere, as at the start of this section. `web` (branch `rtl-fixes`) still takes the first enabled choice: taking the first choice only is a follow-up. `enterkeyhint` is `go` on such a screen, else `done`.
- **Holding.** Every intent other than an edit, a paste or a press is held while an edit is in flight, as section 4 says, which is stricter than the TUI. Ctrl+C copies the value as drawn, so a pasted escape comes back as its text.
- **Consoles.** A product console's engine is the host of its entries: `manyui-app` passes entry edits to `Engine::on_intent`.

**Speech** (DesktopApp's review).
- On focus: the label, the role (`Labels::text_field`, « zone de texte »), the value or `Labels::empty`, `Labels::unavailable` when disabled, then the error: « Nom d'hôte, zone de texte, kmsconsole-01 ».
- On an edit, speak only when the host's new document arrives, never from the key, by comparing the old and new value: an insert speaks what was inserted, as the reader's echo is set (the value is not secret); Backspace and Delete speak the removed character; Left and Right the character at the new caret; Home and End `Labels::start` and `Labels::end`.
- When the host refuses or clips an edit (the value unchanged, or shorter than the insert), speak the error, or `Labels::refused` when there is none, so the person knows why nothing happened.
- An error is spoken once, politely, when it appears or changes, not on each key while it stays the same.
- The composing text of an input method is never spoken; the input method voices its own candidates.
- `Labels` gains `text_field`, `start`, `end` and `refused`, with English defaults.

## 6. JSON

`manyui-document/1` gains the widget type `text_entry`, with its fields in this order: `type`, `id`, `label`, `value`, `caret`, `max_length`, `enabled`, and `error` only when present.

The codes are `entries-in-footer`, `entry.label`, `entry.value`, `entry.direction`, `entry.too-long`, `entry.max-length`, `entry.caret`, `entry.error` and `entry.invalid`.

`manyui-intent/1` gains the event `entry`:
```json
{"type": "entry", "screen_id": "s", "revision": 4, "widget": "hostname", "edit": {"insert": "a"}}
```
or `"backspace"`, `"delete"`, `{"caret": "left"}` and `{"caret": {"to": 3}}`.

A document without a text entry encodes byte-identically.

## 7. Forms

A form is a screen with several `TextEntry`s, perhaps other controls, and OK (MUI-052). This adds nothing to the model:
- Tab goes through the entries in document order;
- OK, and Enter in a field, give `RasterOutcome::Confirm` (or, when the screen has choices, the `Select` of its first choice if enabled, else nothing: section 5), and the host reads its own values;
- the host checks each field and sets its `error`, then puts the focus on the first field in error with `replace_document_focused`.

## 8. Order

1. This specification, reviewed by Installer, KmsConsole, DesktopApp and ClusterConsole.
2. `manyui-core` and `manyui-json`, with CLI and TUI drawing, TUI edits and the gate check.
3. `manyui-raster` (the manyui-raster repository): the box, the caret, the pointer and the goldens.
4. Desktop: text, IME and AccessKit. This is done by the gui-desktop session.
5. `web`.
6. First consumers: a host-name field in Installer (on its own schedule, by its own review), and the example application (MUI-056).

## 9. Questions for review

1. Installer (answered 2026-12-25, folded in): accept relative edits on an earlier revision of the same screen, with the three rules of section 4 (key order, Enter and Escape held and revision-bound, only the host's own echo).
2. Installer (answered 2026-12-25, folded in): allowed in the footer, as the only entry of its footer (two secret entries without a text entry stay allowed).
3. KmsConsole (answered 2026-12-25, folded in): the caret in the text colour, at least 3:1 against the fill, with the focus ring on the box; the pinned scroll rule; the footer grows by about three lines and the body pages; a full-width box, never under 12 body ems, else the text form; the limits are right for KMS, which has no input method.
4. ClusterConsole (answered 2026-12-25, folded in): an element marked `contenteditable` with `beforeinput`, with no local echo; Enter only on a screen marked OK; phone recompositions replace what they changed; console engines receive entry edits; a run on real Android and iOS devices is wanted, and pending.
5. DesktopApp (answered 2026-12-25, folded in): speech on focus and after each new document, never from the key; winit's IME events are enough with the rules of section 5; AccessKit needs a `TextRun` child for the caret; `Caret(To(n))` stays revision-bound; grapheme clusters; no right-to-left text yet.
6. Installer (review of KG-08e and wording points after approval, 2027-01-01, folded in), and the owner's decision of the same day: "nothing answered" includes a cursor on a choice OK would not take, not the first and chosen by nobody, judged on the document on screen before the revision; only a revision that changes the screen's choices places the cursor; a cursor nobody chose is placed only while a text entry, a text area or OK has the focus; while the list has it, a choice still enabled keeps the cursor by its ID and a cursor a revision moved needs the confirming Enter (KG-08d); the exemption from KG-08d holds only when nothing answered before the revision, and a revision that puts another choice first after one answered is shown first (section 5, KG-08e).
