# Text entry and forms (MUI-048, draft)

Status: draft, not implemented. DesktopApp reviewed the desktop, speech and model points on 2026-12-25; they are folded in below. the owner asked on 2026-12-25 for more input fields, Rust first. The KMS graphical renderer's plan reserved MUI-048 for "a public text-entry widget" (kms-graphical-renderer §6.3), for fields such as a host name. Reviewers: Installer (`manyui-core`, `manyui-cli`, `manyui-tui`), KmsConsole (`manyui-raster` on KMS), DesktopApp (desktop, speech) and ClusterConsole (`web`).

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
- Errors: `DocumentError::InvalidEntry { widget, problem: EntryProblem }`, with `Label`, `Value` (a control character), `Direction`, `TooLong`, `Caret` (beyond the value or inside a cluster) and `Error`; `#[non_exhaustive]`.
- Where it may appear: in the body. The footer is refused (`EntryInFooter`), as it is for the other controls (`ControlInFooter`). A document holding one is never a `PrivateView` (`EntryInPrivateView`). It is never a choice.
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
- for an `Insert`, that the text is not empty, is at most 1024 bytes, and has no control character. A renderer removes control characters before it sends, and turns a pasted line break into a space;
- for `Caret(To(n))`, that `n` is at most the value's count and on a cluster boundary.
- for an `Insert`, that it holds no right-to-left character (`IntentError::Direction`).

It does not check that the result fits `max_length`. The host clips or refuses, and words why in `error`.

**Revisions.** An edit is relative: it applies at the host's caret, never to a value the renderer copied. So edits typed before the next document arrives still compose in order. An `Insert`, `Backspace`, `Delete` or relative caret move (`Left`, `Right`, `Home`, `End`) made on an earlier revision of the **same screen** is therefore accepted by the check, as long as the widget is still an enabled `TextEntry`. `Caret(To(n))` is absolute, computed on the frame shown, and would point elsewhere after pending inserts: it stays revision-bound (`StaleRevision`), as every other intent does under MUI-027 (DesktopApp's review). This is the one exception, and section 9 asks Installer about it.

**Keys, on the renderer side.** While a text entry has the focus:
- printable characters, and the input method's committed text, give `Insert`;
- Backspace and Delete give their edit. Left, Right, Home and End move the caret by grapheme cluster, and a press in the field gives `Caret(To(n))` at the nearest cluster boundary;
- Ctrl+V pastes the clipboard as one `Insert`, line breaks turned into spaces and controls removed; Ctrl+C may copy the value, which is public;
- Enter is the screen's Enter (OK, MUI-052), Escape is Back, and Tab and Shift+Tab move the focus;
- no key gives type-ahead in a list.

**Input methods (IME).** The text being composed is the renderer's. It is drawn at the caret, underlined, and is never in the document or an intent. Only the committed text becomes an `Insert`. The desktop takes it from winit's `Ime` events, and the web from composition events. KMS has no input method in this stage: dead keys and compose come committed through xkb. `manyui-raster` takes the composing text and its cursor as a **draw-time parameter**, outside the document, so it is golden-tested yet never enters a frame's document or an intent.

## 5. Renderers

**Text renderers (line mode, TUI, cells).**
- When not focused, the field is drawn as `{label}{separator}{value}`, exactly as a `Text` holding that text, as `SecretEntry` is. The TUI marks the caret with reverse video when the entry has the focus.
- The `error`, when present, is drawn on the next line, as a `Warning` holding it.
- Line mode cannot edit. A product in line mode reads its own input, as it does today.
- The TUI controller gives `EntryIntent`s with the keys of section 4.
- While an entry has the focus, the TUI also places the **terminal's real cursor** at the caret, and hides it otherwise: speakup and braille follow the hardware cursor, not reverse video (DesktopApp's review).

**`manyui-raster`.**
- A one-line box with the label above it, and the value in the body text.
- The caret is a 2 px bar at scale 1, drawn only when the box has the focus. It does not blink, so frames stay deterministic for the goldens.
- A value too long for the box scrolls so that the caret stays visible.
- The error is drawn under the box in the error colour, with the warning prefix, so that it does not rely on colour.
- Focus order: the list, the entries in document order, then Back and OK.
- A pointer press focuses and places the caret.

**Desktop (gui-desktop).** The raster drawing, plus (DesktopApp's review):
- IME only while an entry has the focus: `set_ime_allowed(true)` when one gains it, `false` when it leaves, so the input method never swallows list keys or shortcuts. On a focused `SecretEntry`, `ImePurpose::Password`;
- `set_ime_cursor_area` with the caret's rectangle, in physical pixels, on every frame that moves the caret or scrolls the box;
- one text source: `Ime::Commit` while the IME is enabled, `KeyEvent.text` only when it is not (XIM can deliver both); the `Ime::Preedit` cursor is in bytes and is converted to scalar values;
- AccessKit: a `TextInput` node with label, value and disabled, and one `TextRun` child built from the raster's glyph positions (`character_lengths`, positions and widths, `word_lengths`) with a collapsed `text_selection` at the caret: without it Orca has no caret and cannot read by character. `invalid` is set and the error is kept in the description; that `invalid` reaches AT-SPI is checked with the atspi-probe in the a11y VM test before it is relied on (accesskit_atspi_common 0.21.2 drops some states);
- assistive-technology actions: `Focus`; `SetTextSelection` collapsed gives `Caret(To(n))`; `ReplaceSelectedText` with an empty selection gives `Insert`; `SetValue` is refused, since the host owns the value.

**`web`.** A real `<input>` would keep its own value, which breaks the rule of section 2. So the web draws the field like the raster does and listens for `beforeinput` and composition events on a focused element marked `contenteditable` with no content of its own, turning them into `TextEdit`s. This choice is for ClusterConsole's review; the alternative is an `<input>` that is reset from the document after each event.

**Speech** (DesktopApp's review).
- On focus: the label, the role (`Labels::text_field`, « zone de texte »), the value or `Labels::empty`, `Labels::unavailable` when disabled, then the error: « Nom d'hôte, zone de texte, kmsconsole-01 ».
- On an edit, speak only when the host's new document arrives, never from the key, by comparing the old and new value: an insert speaks what was inserted, as the reader's echo is set (the value is not secret); Backspace and Delete speak the removed character; Left and Right the character at the new caret; Home and End `Labels::start` and `Labels::end`.
- When the host refuses or clips an edit (the value unchanged, or shorter than the insert), speak the error, or `Labels::refused` when there is none, so the person knows why nothing happened.
- An error is spoken once, politely, when it appears or changes, not on each key while it stays the same.
- The composing text of an input method is never spoken; the input method voices its own candidates.
- `Labels` gains `text_field`, `start`, `end` and `refused`, with English defaults.

## 6. JSON

`manyui-document/1` gains the widget type `text_entry`, with its fields in this order: `type`, `id`, `label`, `value`, `caret`, `max_length`, `enabled`, and `error` only when present.

The codes are `entry-in-footer`, `entry.label`, `entry.value`, `entry.too-long`, `entry.caret`, `entry.error` and `entry.invalid`.

`manyui-intent/1` gains the event `entry`:
```json
{"type": "entry", "screen_id": "s", "revision": 4, "widget": "hostname", "edit": {"insert": "a"}}
```
or `"backspace"`, `"delete"`, `{"caret": "left"}` and `{"caret": {"to": 3}}`.

A document without a text entry encodes byte-identically.

## 7. Forms

A form is a screen with several `TextEntry`s, perhaps other controls, and OK (MUI-052). This adds nothing to the model:
- Tab goes through the entries in document order;
- OK gives `RasterOutcome::Confirm` (or `Select` when the screen has choices), and the host reads its own values;
- the host checks each field and sets its `error`, then puts the focus on the first field in error with `replace_document_focused`.

## 8. Order

1. This specification, reviewed by Installer, KmsConsole, DesktopApp and ClusterConsole.
2. `manyui-core` and `manyui-json`, with CLI and TUI drawing, TUI edits and the gate check.
3. `manyui-raster` (the manyui-raster repository): the box, the caret, the pointer and the goldens.
4. Desktop: text, IME and AccessKit. This is done by the gui-desktop session.
5. `web`.
6. First consumers: a host-name field in Installer (on its own schedule, by its own review), and the example application (MUI-056).

## 9. Questions for review

1. Installer: should edits made on an earlier revision of the same screen be accepted (section 4), or should every intent stay revision-bound and the renderer hold keys until the new document arrives?
2. Installer: should a text entry be refused in the footer, as proposed, or allowed, as `SecretEntry` is for your passphrase line?
3. KmsConsole: the caret bar, the scroll rule, and an error drawn under the box. Are the minimum width and the 1024-character limit right for KMS?
4. ClusterConsole: should the web use an element marked `contenteditable` with no content of its own and `beforeinput`, or an `<input>` reset after each event?
5. DesktopApp (answered 2026-12-25, folded in): speech on focus and after each new document, never from the key; winit's IME events are enough with the rules of section 5; AccessKit needs a `TextRun` child for the caret; `Caret(To(n))` stays revision-bound; grapheme clusters; no right-to-left text yet.
