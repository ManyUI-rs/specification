<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Desktop adopter needs (MailClient)

Status: draft. It records the owner's decisions of 2026-12-25 below. Not implemented. Reviews needed: Installer (`manyui-core`, `manyui-cli`, `manyui-tui`), DesktopApp (`manyui-desktop`, `manyui-raster`), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`). Requirements MUI-058 to MUI-065.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

MailClient is a desktop mail client written in Rust. Its interface is built with Qt Quick today, and it asked to move to ManyUI-rs. Its request has thirteen points:

1. Full Unicode in `manyui-raster` and `manyui-desktop`: every script, both directions, CJK and emoji, since mail comes from anyone.
2. Images: inline pictures in messages, avatars, attachment previews.
3. macOS and Windows, not only Linux.
4. GPU rendering up to 240 Hz, with shadows and blur.
5. A host-painted area to show HTML mail.
6. A multiline rich-text editor to write mail.
7. Free layout, rich theme tokens and visual states (hover, pressed, selected).
8. Popups, menus, tooltips, modals, drag and drop, multiple windows, and a client-side title bar.
9. Animations.
10. A rich clipboard (HTML and images, not only text).
11. Very long virtualized lists (a mailbox of 100,000 messages), with kinetic scrolling and variable row heights.
12. Configurable keyboard shortcuts.
13. Publication of the crates on crates.io.

ManyUI-rs keeps its principles, and each answer below is checked against them:
- the same interaction on CLI, TUI, KMS, web and desktop;
- documents are semantic, with no layout, no colour and no code;
- the host owns the state;
- every widget has a text equivalent;
- renderers execute nothing, and intents go through the gate (MUI-022);
- accessibility (MUI-009), and colour is never the only cue (MUI-030);
- untrusted text is kept apart and escaped (MUI-043);
- permissive licences only (MUI-054);
- on-screen content is never serialized (MUI-018).

## 2. Decisions (the owner, 2026-12-25)

| Point | Decision | Where |
|---|---|---|
| 1. Full Unicode | Already covered | MUI-057 stage 4 (UT-33, UT-34); CJK and colour emoji are (C). System fonts on the desktop: MUI-063 |
| 2. Images | Accepted as a draft | MUI-058 |
| 3. macOS and Windows | Accepted as a draft | MUI-060 |
| 4. GPU, 240 Hz | Accepted as a draft, for performance only | MUI-064. Shadows and blur: under study with theme tokens (§2.9.3) |
| 5. Host-painted area | Under study | §2.9.2 |
| 6. Multiline editor | Plain text accepted as a draft; rich text under study | MUI-059; §2.9.1 |
| 7. Free layout and colours | Refused | §2.10 |
| 7. Rich theme tokens | Under study | §2.9.3 |
| 7. Visual states | Semantic states accepted as a draft; hover and press stay the renderer's | MUI-062 |
| 8. Menus, shortcuts in them | Accepted as a draft | MUI-061 |
| 8. Multiple windows, file drop | Accepted as a draft; drag from the app to the file system is (W) | MUI-065 |
| 8. Popups, tooltips, modals | Read as covered, to be confirmed (§4, question 1) | Menus are MUI-061; a modal is a screen, or a window (MUI-065); a tooltip only repeats text shown elsewhere (MUI-034) |
| 8. Client-side title bar | Refused | §2.10 |
| 9. Animations | Under study | §2.9.4 |
| 10. Rich clipboard | Under study, with rich text | §2.9.1. Plain multiline text: MUI-059 |
| 11. Long lists | Already covered | Collection windows (`offset`, `total`, `need`, MUI-026) |
| 11. Kinetic and pixel scrolling | Acceptable as renderer work | No requirement change |
| 11. Variable row heights | Refused | §2.10 |
| 12. Configurable shortcuts | Accepted as a draft | MUI-061 |
| 13. crates.io | Not now | §2.11 |

### Rules for every accepted draft

- **CR-01 (M).** Each addition shall be opt-in. A document that uses none of them shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output and TUI output byte-identical, and the existing raster goldens shall not change.
- **CR-02 (M).** `Widget` stays exhaustive. Until a renderer draws a new widget, it shall refuse it with an explicit error that names no content (MUI-010), never with a partial drawing.
- **CR-03 (M).** Every new text a document carries (alt text, labels, notes, titles) shall be public (MUI-018) and shall follow MUI-057: accepted in every script, drawn as an isolate, controls drawn escaped, and escaped visibly where the host marks it untrusted (MUI-043) or literal (UT-13).
- **CR-04 (M).** No new widget shall be placed in a `PrivateView`, and no on-screen content shall ever be carried by one.
- **CR-05 (M).** Every new limit shall be counted by `Document::new`, so that the Rust API and JSON agree, and shall have a stable JSON error code.
- **CR-06 (M).** Every new dependency shall pass `cargo deny check licenses` (MUI-054), on every target it is built for.

### 2.1 MUI-058: Image widget

MailClient shows inline pictures, avatars and attachment previews. A mail's images are untrusted: they come from anyone, in formats with a long history of decoder bugs.

```rust
Widget::Image {
    id: String,
    alt: String,         // required, the text equivalent, such as "Photo of the team at the stand"
    pixels: ImagePixels, // decoded by the host
}

struct ImagePixels {
    width: u32,          // in image pixels, 1..=MAX_IMAGE_SIDE
    height: u32,
    scale: u8,           // image pixels per logical pixel: 1, 2 or 3 (HiDPI art)
    rgba: Arc<[u8]>,     // straight-alpha RGBA8 in sRGB, row-major, width × height × 4 bytes
}
```

**Model.**
- **IM-01 (M).** The core shall refuse an image whose `alt` is empty (`ImageProblem::Alt`). The text equivalent is always the host's.
- **IM-02 (M).** The core shall refuse an image whose `rgba` length is not `width × height × 4` (`ImageProblem::Length`), whose `width` or `height` is 0 or more than `MAX_IMAGE_SIDE` (4096) (`ImageProblem::Size`), or whose `scale` is not 1, 2 or 3 (`ImageProblem::Scale`).
- **IM-03 (M).** `Document::new` shall refuse an image of more than `MAX_IMAGE_BYTES` (16 MiB of RGBA) and a document whose images hold more than 64 MiB in total or number more than 64 (`ImageProblem::TooLarge`). The values are proposed for review (§4, question 2).
- **IM-04 (M).** Cloning a document shall not copy pixels: they are shared (`Arc`). Equality shall compare the bytes, and may first compare the pointers.
- **IM-05 (M).** The `Debug` of an image shall print its width, height, scale and byte length, never its bytes.
- **IM-06 (M).** An image shall appear in the body only, never in the footer, never as a choice and never in a cell of a tree, table or tile (`DocumentError::ImageInFooter`). A document that holds one is never a `PrivateView` (`OnScreenError::ImageInPrivateView`). A recovery key's QR code is never an `Image`: it stays a slot (MUI-018).
- **IM-07 (M).** An image shall never be an action by itself. A pointer press on it emits nothing. A host that wants a clickable picture puts a choice, a link or an item command (MUI-061) next to it, with its own label.

**Decoding.**
- **IM-10 (M).** No renderer shall decode an image format (PNG, JPEG, GIF, WebP, SVG or any other). The host decodes, with the decoder of its choice under a permissive licence, and supplies pixels.
- **IM-11 (S).** A host should check an image's declared dimensions against the limits of IM-02 and IM-03 before it decodes it, so that a decompression bomb fails before allocating.
- **IM-12 (M).** `web` shall draw the same pixels on a canvas (`ImageData`, `putImageData` or `createImageBitmap` from raw RGBA), and shall never create an `<img>`, a `data:` URL or a blob URL from a document, so that the browser decodes nothing for it.
- **IM-13 (W).** SVG images, this time.

**Drawing.**
- **IM-20 (M).** Text renderers (`manyui-cli`, `manyui-tui`, `manyui-cells`, `webterminal`) shall show an image as one `Text` line built by the core, `image_text(alt, labels)`: `Labels::image` in brackets with the alt, `[image: Photo of the team at the stand]` with `Labels::english()`.
- **IM-21 (M).** `manyui-raster` shall draw an image at its logical size (`width / scale` by `height / scale`, times the display scale), scaled down to fit the column while keeping its aspect ratio, and never scaled up beyond its logical size. Scaling shall be deterministic (an area-average filter in integer or non-fused float arithmetic), so that goldens are stable.
- **IM-22 (M).** `manyui-raster` shall composite straight alpha over the surface colour, and shall never draw an image over another widget or over the footer.
- **IM-23 (S).** A renderer should not rescale an image whose pixels and target size have not changed since the previous frame.
- **IM-24 (M).** Graphical renderers shall expose an image to assistive technology as an image named by `alt` (AccessKit `Role::Image`; on the web a canvas with `role="img"` and `aria-label`).
- **IM-25 (M).** Where an image cannot be drawn (the column is narrower than 16 logical pixels, or the renderer lacks memory), the renderer shall draw its text equivalent in a box, per image, never refusing the frame, as an instrument does (MUI-056).

**Untrusted origin.**
- **IM-30 (M).** A host shall be able to mark an image untrusted, with the MUI-043 mark by widget ID. Where it is marked, renderers shall escape its alt visibly (MUI-043), and `manyui-raster` shall draw it inset in the body column, inside a one-pixel border in the muted text colour, so that it cannot pass for the renderer's own chrome (a fake OK button, a fake warning).
- **IM-31 (M).** No renderer shall fetch an image, follow a URL or load a remote resource. Whether a mail's remote images are fetched is the host's decision (tracking pixels), and the host supplies pixels only for what it fetched.
- **IM-32 (M).** An image's colours carry no meaning by themselves (MUI-030): what matters is said in `alt` or in the surrounding text, by the host.

**JSON.** `manyui-document/1` gains the type `image`, with `type`, `id`, `alt`, `width`, `height`, `scale` and `rgba` (standard base64, padded) in this order. The limits apply to the decoded bytes. The codes are `image.alt`, `image.size`, `image.length`, `image.scale`, `image.too-large`, `image.invalid` and `image-in-footer`.

### 2.2 MUI-059: Text area

A mail is written in more than one line. A text area is MUI-048 with line breaks.

```rust
Widget::TextArea {
    id: String,
    label: String,         // the accessible name, not empty, such as "Message"
    value: String,         // the host's public value, LF line breaks only
    caret: u32,            // in Unicode scalar values, on a grapheme-cluster boundary
    max_length: u32,       // 1..=MAX_AREA_LENGTH scalar values
    max_lines: u32,        // 1..=MAX_AREA_LINES logical lines
    enabled: bool,
    error: Option<String>,
    marks: Vec<TextMark>,  // host-supplied, such as spelling
}

struct TextMark { start: u32, end: u32, kind: MarkKind, note: Option<String> }
enum MarkKind { Spelling, Grammar, Other } // #[non_exhaustive]
```

**Following MUI-048.**
- **TA-01 (M).** The host shall own the value. A renderer shall draw the value, the caret and the marks from the document only, and shall never echo a key locally.
- **TA-02 (M).** What the person types shall reach the host as relative edits, the `EntryIntent` and `TextEdit` of MUI-048 naming the text area, through the gate. The revision rules of MUI-048 §4 shall apply unchanged: key order, one answer per edit, every other intent held while edits are in flight, Cancel and interrupt never held.
- **TA-03 (M).** A `TextArea` value is public and shall never hold a secret (MUI-018). A product shall use `SecretEntry` for secrets.
- **TA-04 (M).** A text area shall appear in the body only, never in the footer and never in a private view.

**Line breaks.**
- **TA-10 (M).** LF (U+000A) is the only line break of a value. The core shall refuse a value holding CR, VT, FF, NEL, U+2028 or U+2029 (`AreaProblem::Value`, `area.value`). Line breaks are allowed only in a `TextArea`; `TextEntry` keeps refusing them.
- **TA-11 (M).** When a renderer sends an `Insert`, it shall first turn CR LF, CR, NEL, U+2028 and U+2029 into LF and remove the other controls. `check_entry_intent` shall refuse an `Insert` holding another line break (`InvalidText`).
- **TA-12 (M).** The core shall refuse a value of more than `max_lines` logical lines (the count of LF plus one), more than `max_length` scalar values, or more than `MAX_AREA_BYTES`. Proposed: `MAX_AREA_LENGTH` 262,144, `MAX_AREA_BYTES` 1 MiB, `MAX_AREA_LINES` 65,536 (§4, question 4).
- **TA-13 (M).** When a pasted text is longer than one `Insert` allows, the renderer shall split it at grapheme-cluster boundaries into consecutive inserts, sent in order. **(S)** The insert limit of a text area should be 65,536 bytes instead of 1024.

**Caret and keys.**
- **TA-20 (M).** The caret shall stay a logical offset in scalar values on a cluster boundary (UT-06).
- **TA-21 (M).** When Up, Down, Page Up or Page Down is pressed, or Home or End (which go to the start and end of the visual line), the renderer shall compute the new offset from its own layout of the frame on screen and send `Caret(To(n))`, which stays revision-bound and held while edits are in flight. Primary+Home and Primary+End send the relative `Home` and `End` (start and end of the value).
- **TA-22 (M).** While a text area has the focus, Enter shall insert a line break, and Tab and Shift+Tab shall move the focus out of it, so that the keyboard is never trapped (WCAG 2.1.2). Tab never inserts a character.
- **TA-23 (S).** On the desktop and the web, Primary+Enter should be the screen's OK (MUI-052) while a text area has the focus. In the TUI, OK is reached by leaving the area with Tab (§4, question 5).
- **TA-24 (S).** A selection, held by the host as an `anchor` beside the caret, should let Shift with a caret key extend it, an `Insert` replace it, and Backspace or Delete remove it. This changes `TextEdit`, shared with MUI-048, and needs Installer's review. Until then there is no selection, as in MUI-048.
- **TA-25 (C).** Undo and redo could be intents (`TextEdit::Undo`, `Redo`) applied by the host, which keeps the history.

**Clipboard.**
- **TA-30 (M).** Primary+V shall paste the clipboard's plain text as inserts (TA-11, TA-13). Rich formats on the clipboard are ignored (rich clipboard: §2.9.1).
- **TA-31 (M).** Primary+C shall copy the selection, or the whole value when there is no selection, as plain text with LF line breaks, or with the platform's line breaks where its clipboard requires them. Primary+X copies then sends the edit that removes the selection, and does nothing without one.

**Marks.**
- **TA-40 (M).** Marks shall be sorted by `start`, shall not overlap, shall have `start < end ≤` the value's count, and shall fall on cluster boundaries; there shall be at most 4096. A `note`, when present, is not empty and holds at most 1024 bytes (`AreaProblem::Mark`, `area.mark`).
- **TA-41 (M).** `manyui-raster` shall draw a mark as an underline whose shape tells its kind (spelling wavy, grammar double, other dotted), so that the kind does not rest on colour (MUI-030). When the caret is inside a mark, the mark's kind and note shall be written under the area as text.
- **TA-42 (M).** `manyui-tui` shall underline a mark where the terminal can, and shall always write the kind and note of the mark under the caret on the area's status line, since the Linux VT shows underline as a colour.
- **TA-43 (M).** Line mode shall list the marks after the value, one per line, as `{kind}{separator}{line}:{column} {note}`, with `Labels` words for the kinds.
- **TA-44 (M).** `manyui-desktop` shall expose marks to assistive technology, with the spelling or grammar state on the text runs that hold them, where AccessKit has one (§4, question 6).
- **TA-45 (C).** A mark could carry item commands (MUI-061), such as suggested corrections, applied by the host.

**Renderers.**
- **TA-50 (M).** Text renderers shall draw `label`, then the value's lines, each indented under it, and the error as a `Warning`. Line mode cannot edit.
- **TA-51 (M).** `manyui-tui` shall edit as MUI-048 does, with Enter as a line break (TA-22), wrapping at grapheme clusters, and the terminal's real cursor at the caret.
- **TA-52 (M).** `manyui-raster` shall wrap lines at the box width (UAX #14 and grapheme clusters), scroll vertically to keep the caret visible with one line of margin, and keep the caret, focus ring and error rules of MUI-048 §5. It chooses the box's height from the space available, at least three lines.
- **TA-53 (M).** `manyui-desktop` shall handle input methods as MUI-048's desktop stage does: composition at the caret, never in the document, only committed text sent.
- **TA-54 (S).** `manyui-raster` should shape only the lines that changed since the previous frame.
- **TA-55 (S).** Speech should follow MUI-048 §5, and Up and Down should speak the line reached.

**JSON.** The type `text_area`, with `type`, `id`, `label`, `value`, `caret`, `max_length`, `max_lines`, `enabled`, then `error` and `marks` only when present. Marks are `{"start": 3, "end": 6, "kind": "spelling", "note": "Unknown word"}`. Edits use the `entry` event of `manyui-intent/1`.

### 2.3 MUI-060: `manyui-desktop` on macOS and Windows

- **PF-01 (M).** `manyui-desktop` shall run on macOS and Windows with the same crates as on Linux: `winit` for windows and input, `softbuffer` for presentation, and AccessKit with its macOS and Windows adapters.
- **PF-02 (M).** The licence check shall run for each target triple (`cargo deny check licenses` with the macOS and Windows targets), since their dependency graphs differ (`objc2` and its AppKit bindings, `windows-sys`). An unknown or copyleft licence on either target fails the check (MUI-054).
- **PF-03 (M).** A platform shall be declared supported only once its tests pass on a machine of that platform: the headless goldens, and window tests in which a key and a click act only on the presented frame (MUI-053). Until then, the README says that the platform is unqualified.
- **PF-04 (M).** The headless goldens shall be byte-identical on Linux, macOS and Windows, since `manyui-raster` is pure Rust with deterministic arithmetic.
- **PF-05 (M).** A key binding shall be written with a `Primary` modifier, which is Cmd on macOS and Ctrl elsewhere: clipboard, item commands (MUI-061) and OK from a text area (TA-23).
- **PF-06 (M).** If a key event produces text, such as AltGr (reported as Ctrl+Alt on Windows) or Option on macOS, then the renderer shall treat it as text and never as a shortcut.
- **PF-07 (S).** The macOS caret moves (Option+Left and Right by word, Cmd+Left and Right to the line's ends, Cmd+Up and Down to the value's ends) should map to the same caret intents as the other platforms' keys.
- **PF-08 (M).** `manyui-desktop` shall draw at the platform's scale factor, including fractional ones (125 % and 150 % on Windows). Where `manyui-raster` supports only integer scales, it shall draw at the next integer scale and let the platform scale down, and say so (§4, question 7).
- **PF-09 (S).** One screen-reader run per platform (VoiceOver on macOS, Narrator or NVDA on Windows) should check names, roles, text entries and instruments, as the Orca run did on Linux.
- **PF-10 (M).** What stays Linux-only shall be stated: `manyui-kms` (the KMS interface) and the `tablet-v2` pen input of MUI-055. Drawing areas are drawn on every platform, but report pen events only on Wayland. `Slot` and `PrivateView` stay refused in every window (MUI-053).
- **PF-11 (M).** The platforms' SDKs and toolchains (Xcode, the Windows SDK) are build tools under their own licences, never in a crate's dependency graph. This is to be acknowledged by the owner, as Bun was (MUI-036) (§4, question 8).
- **PF-12 (W).** Signing, notarisation and installers. They are the product's.

### 2.4 MUI-061: Item actions and host shortcuts

A mail list needs reply, forward, move and delete on a message, from a context menu or a key. MUI-042 already lets a view describe actions on an item; this is its first concrete form. The existing enum `ItemAction` names the intents of a collection (select, activate, toggle, sort), so the new type is called `ItemCommand` (§4, question 9).

```rust
struct ItemCommand {
    id: String,
    label: String,              // public, such as "Reply"
    enabled: bool,
    destructive: bool,
    shortcut: Option<Shortcut>,
}

struct Shortcut { primary: bool, shift: bool, alt: bool, key: ShortcutKey }
enum ShortcutKey { Letter(char), Digit(u8), F(u8), Delete, Insert } // #[non_exhaustive]

// Document marks, by widget ID, absent when empty:
Document::with_item_commands(widget, Vec<ItemCommand>)
Document::with_item_command_set(widget, item, &[command IDs]) // (S) per item
Document::with_shortcut(choice, Shortcut)                     // on a choice marked as an action (MUI-051)

struct CommandIntent { screen_id, revision, widget, item, command }
```

**Model.**
- **IA-01 (M).** A host shall be able to declare commands for a `Tree`, `Table` or `Tiles` widget, as a document mark by widget ID, so that no existing struct gains a field. A command ID is unique within its widget; a label is public and not empty; at most 32 commands per widget.
- **IA-02 (S).** A host should be able to say which commands apply to a held item. Without that, every enabled command applies to every held item.
- **IA-03 (M).** Choosing a command shall give a `CommandIntent` naming the screen, the revision, the widget, the item and the command. It is revision-bound (MUI-027). `Document::check_command_intent` shall refuse an unknown or disabled command, a command that does not apply to the item, and an item that the current revision does not hold.
- **IA-04 (M).** A command shall be an intent and never an operation (MUI-004). A destructive command shall be confirmed by the host on a screen naming the exact object (MUI-007, MUI-031, MUI-042). The `destructive` flag only lets a renderer set the command apart; it is never a check.
- **IA-05 (M).** Untrusted text shall never become a command (MUI-043), and a command's label shall be canonical.

**Shortcuts.**
- **IA-10 (M).** A host shall be able to give a shortcut to an item command and to a choice marked as an action. Shortcuts are configured by the host: it reads the person's settings and writes them into the document. No renderer stores or changes a shortcut.
- **IA-11 (M).** The core shall refuse a shortcut that the gate or text editing uses (`DocumentError::ReservedShortcut`, `shortcut.reserved`): Tab, Enter, Escape, Space, Backspace, the arrows, Page Up and Down, Home and End, with or without modifiers; Primary with C, V, X, A or Z; F10 with Shift, and the Menu key. A shortcut never overrides the gate's navigation keys (MUI-022).
- **IA-12 (M).** The core shall refuse two commands or actions of one screen with the same shortcut (`shortcut.duplicate`).
- **IA-13 (W).** A letter or digit shortcut without Primary or Alt, this time, since MUI-022 forbids printable characters as activation (§4, question 10). `Delete` and `Insert` alone are allowed.
- **IA-14 (M).** While a text entry or text area has the focus, only shortcuts with Primary or Alt shall act.
- **IA-15 (M).** When a shortcut is pressed, the renderer shall give the intent for the focused item only once that focus has been drawn (MUI-029), through the gate, only on the presented frame. An auto-repeated shortcut and a key of an input method's composition shall be ignored (MUI-022). While edits are in flight, the shortcut is held as every other intent is (MUI-048).
- **IA-16 (M).** If a renderer cannot receive a shortcut (a terminal that cannot report Ctrl+Shift, a key the platform keeps), then it shall not show its hint. Every command shall stay reachable without its shortcut, through the menu of IA-20 to IA-23.
- **IA-17 (M).** Renderers shall write a shortcut in their menus and hints in the platform's form (« ⌘R » on macOS, « Ctrl+R » elsewhere), with the modifier names in `Labels`, and shall give it to assistive technology as the item's keyboard shortcut where the platform has one.

**Presentation.**
- **IA-20 (M).** `manyui-desktop` and `web` shall open a menu of the item's commands on a secondary click (right click, Ctrl+click on macOS, a long press on touch), on Shift+F10 and on the Menu key. A secondary click shall name the item found under the pointer in the frame drawn (MUI-029), and also select it. The menu is drawn by the renderer, is keyboard-navigable (Up, Down, Enter, Escape), shows each command's shortcut, and is exposed as a menu with menu items. It is part of the frame: its items act only once the frame showing them is presented. Escape or a click outside closes it and gives no intent.
- **IA-21 (M).** `manyui-tui` and `webterminal` shall list the focused item's commands in an overlay on a key the controller reserves (proposed: F10 with Shift, and a printable fallback limited to opening the list; §4, question 10), as numbered choices. Escape closes it.
- **IA-22 (M).** Line mode shall print the commands once under the widget, with their IDs, and shall accept a command on a numbered row with a syntax approved by Installer, as its line mapping is (§4, question 11).
- **IA-23 (M).** A menu, whatever the renderer, shall be renderer state, never in the document and never in an intent until a command is chosen, as an input method's composition is.
- **IA-24 (S).** A destructive command should be set apart in a menu (last, after a separator), never by colour alone.

**JSON.** A top-level `item_commands` object by widget ID, with `{"id", "label", "enabled", "destructive", "shortcut"}` and the shortcut as `{"key": "r", "primary": true}`; a top-level `shortcuts` object by choice ID; both absent when empty. `manyui-intent/1` gains the event `command`.

### 2.5 MUI-062: Widget states: loading, empty, error

A mailbox is being fetched, a folder is empty, a server refused. Each is a state of a widget with words, not a spinner or a colour.

```rust
enum WidgetState { Loading { text: String }, Empty { text: String }, Error { text: String } }
Document::with_state(widget, WidgetState) // a document mark, absent when none
```

- **WS-01 (M).** A host shall be able to give a state to a `Tree`, `Table`, `Tiles`, `Drawing` or `Image`, as a document mark by widget ID. Its text is required, not empty and at most 1024 bytes (`state.text`).
- **WS-02 (M).** The core shall refuse `Empty` on a collection that holds rows or whose `total` is not 0 (`state.mismatch`).
- **WS-03 (M).** `Loading` and `Error` may sit beside rows still held, such as a list being refreshed. Rows stay focusable and selectable; nothing is activated by a state.
- **WS-04 (M).** Text renderers shall draw `Loading` and `Empty` as a `Text` holding the host's text, and `Error` as a `Warning` holding it, after the widget's header and before its rows.
- **WS-05 (M).** `manyui-raster` shall write the text in the widget's area, with the warning prefix for `Error`, so that it never rests on colour. **(C)** A static busy mark for `Loading`; an animated one only once animations are specified (§2.9.4).
- **WS-06 (M).** Graphical renderers shall give the state to assistive technology: busy for `Loading` where the platform has it (`aria-busy` on the web), the text as the widget's description, and an `Error` announced politely once when it appears or changes.
- **WS-07 (M).** A retry shall be a choice or a command of the host, never automatic.
- **WS-08 (M).** Hover, press and focus visuals shall stay the renderer's. A document never carries them, they carry no information, and hover emits nothing (MUI-029, MUI-034).

**JSON.** A top-level `states` object by widget ID: `{"inbox": {"state": "loading", "text": "Loading messages"}}`, absent when empty.

### 2.6 MUI-063: System font fallback, desktop only

MUI-057 stage 4 embeds Latin, Arabic and Hebrew fonts (UT-33). A mail client meets every script, and the system's fonts already cover them.

- **FF-01 (M).** Where the host enables it, `manyui-desktop` shall look for a grapheme cluster that the embedded fonts (UT-33) do not cover in the system's fonts, found with `fontdb` (MIT) or an equivalent under a permissive licence, and shall shape it with the same shaper (`harfrust`) and rasteriser (`swash`).
- **FF-02 (M).** The embedded fonts shall always come first. The system font for a cluster shall be chosen by cmap coverage, per cluster, in an order fixed for the machine (by script, then by `lang` where set), so that one machine draws one text the same way every time.
- **FF-03 (M).** System fallback shall never be available in `manyui-kms`, and shall be off in the headless goldens, which keep the embedded fonts only.
- **FF-04 (M).** No system font shall be embedded, copied to disk or shipped. Only its metadata is cached, in memory. System fonts are the platform's, so MUI-054's rule on font data is unaffected.
- **FF-05 (M).** When neither embedded nor system fonts cover a cluster, UT-14 and UT-14a shall apply: one visible replacement, or a refused frame where the host asked for that.
- **FF-06 (S).** Where the host asks to refuse missing glyphs (UT-14a), system fallback should be off unless the host enables both, since a system font can make two names look alike (§4, question 12).
- **FF-07 (S).** Scanning the system's fonts should not delay the first frame by more than 50 ms: it runs lazily, on the first cluster not covered.
- **FF-08 (C).** Colour emoji from the system font (Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji), where `swash` draws its colour format.

### 2.7 MUI-064: GPU presentation

The raster frame is presented through the GPU, for speed only. Nothing about what is drawn changes.

- **GP-01 (M).** `manyui-desktop` shall offer presentation with `wgpu` (MIT or Apache-2.0) behind an optional cargo feature, off by default. `softbuffer` stays the reference backend.
- **GP-02 (M).** `manyui-raster` shall keep drawing the canvas on the CPU. The GPU path shall only upload the damaged rectangles to a texture in a non-sRGB format and copy it to the surface one to one, with no filtering, no colour conversion, no shader effect, no shadow and no blur, so that what is presented is pixel-identical to the `softbuffer` path.
- **GP-03 (M).** A test shall read the presented texture back, with a software adapter on the build machine (Mesa's lavapipe or llvmpipe), and compare it pixel by pixel with the canvas.
- **GP-04 (M).** The gate's rule shall hold: `ControllerGate::presented` is called only after the GPU path's present call has returned for that frame, the closest observable point, documented as such (§4, question 13).
- **GP-05 (M).** If no adapter can be created or the surface is lost, then `manyui-desktop` shall fall back to `softbuffer`, with the same behaviour, and report it to the host.
- **GP-06 (M).** Measure first. Before the feature is merged, both backends shall be measured on the same scenarios: scrolling a windowed table of 100,000 rows, typing in a text area, opening a menu, at 2560 × 1440 physical pixels. `wgpu` is merged only if it is measurably faster there.
- **GP-07 (S).** The 99th percentile of draw plus present for a scroll step should stay under 4 ms (240 Hz) on the reference machine, and under 16 ms on a modest one. Where it does not, the cause is measured first; it is likely to be the CPU drawing, not presentation.
- **GP-08 (S).** The renderer should draw only on damage, never continuously, so that a high refresh rate costs nothing while nothing changes.
- **GP-09 (W).** GPU rasterisation of paths and text (such as `vello`), shadows and blur, this time.

### 2.8 MUI-065: Multiple windows and file drop

A message opens in its own window; a compose window lives beside the main one; files are dropped onto a draft to attach them.

**Windows.**
- **MW-01 (M).** The host shall own each window's lifecycle: it opens and closes windows, and gives each one a key of its choice. `manyui-desktop` never opens or closes a window by itself.
- **MW-02 (M).** Each window shall show one document, with its own controller and its own gate. An intent from a window shall act only on that window's presented frame, and shall name its window.
- **MW-03 (M).** Screen IDs shall be unique across the windows of a process, so that no intent can be taken for another window's screen (MUI-002).
- **MW-04 (M).** When the platform asks to close a window, `manyui-desktop` shall report it to the host as an event and keep the window open. The host decides, for example after asking about an unsent draft.
- **MW-05 (M).** A window title is public text from the host, bounded like a label, drawn by the platform, and never a secret: it is shown in task switchers (MUI-018).
- **MW-06 (C).** A window could name an owner window, so that the platform keeps it above. Refusing the owner's intents meanwhile is the host's.
- **MW-07 (M).** On a desktop, a modal is a screen of the window, or a window the host opens. On every other renderer it is a screen. No renderer invents one.

**File drop.**
- **MW-10 (M).** When files are dropped on a window, `manyui-desktop` shall report a `FileDrop { window, paths, position, target }` to the host, where `target` is the widget and item found under the drop in the presented frame (MUI-029), or none. It shall report drops only over the presented frame.
- **MW-11 (M).** A drop shall be input to the host, never an intent: it activates nothing, as a `PenEvent` (MUI-055). What follows is the host's, such as a new document asking to attach the files.
- **MW-12 (M).** The renderer shall never open, read, stat or follow a dropped path, and shall never draw one unless the host puts it in a document.
- **MW-13 (M).** A drop shall report at most 1024 paths, and say that it was cut when there were more.
- **MW-14 (S).** A host should be able to mark a widget as a drop target (a document mark by widget ID), so that the renderer draws its own feedback while files hover over that widget only.
- **MW-15 (M).** Dropping shall never be the only way: a host shall offer another path to the same result (a command, a text entry for a path, the platform's file chooser), since text renderers have no drop.
- **MW-16 (S).** `web` should report a drop as the browser's `File` objects to the host's callback, never reading them (§4, question 14).
- **MW-17 (W).** Dragging from the app to the file system or to another application, this time.

### 2.9 Under study

The owner asked to reconsider these points instead of refusing them. None has a number yet. Each design must stay valid on every renderer.

#### 2.9.1 Rich text editing and rich clipboard

**Problem.** Mail is written with bold, italics, lists, links and quotes, and pasted from other applications as HTML.

**Constraints.**
- A semantic model only: paragraphs, lists (ordered or not, with a depth), quotes (with a depth), and inline strong, emphasis, code and links. No font, size or colour.
- A plain-text equivalent in CLI and TUI, defined by the core (`- ` for a list item, `> ` for a quote), so that one document serves every renderer.
- The host owns the value; edits stay relative intents through the gate, as in MUI-048 and MUI-059.
- Links follow MUI-040 and MUI-046: a route, or an allowlisted HTTP(S) URL, never opened by a renderer.
- No renderer parses an untrusted rich format. A pasted HTML fragment goes to the host as data, and the host's sanitiser turns it into the model (MUI-043).

**Options.**
- **A. A rich value.** A `RichTextArea` whose value is a list of blocks of styled runs, with structural edits (insert, delete, toggle a style on a selection, set a block's kind). It is the most faithful, but needs a selection (TA-24) and a larger review.
- **B. Constrained markup in a text area.** A `TextArea` whose value is a small Markdown subset; graphical renderers style the runs and keep the markers visible but muted. It is simple and degrades to itself in a terminal, but the markers stay in the text.

**Open questions.** What HTML subset the renderer writes to the clipboard on copy; how input methods interact with styled runs; images pasted into a draft (attachments, MUI-058); whether undo is the host's (TA-25).

#### 2.9.2 Host-painted area

**Problem.** HTML mail needs a layout engine that ManyUI-rs will not have, and its fidelity matters to the reader.

**Constraints.**
- Host-supplied pixels, bounded like images (MUI-058), with hit targets (rectangles with IDs) and an accessibility subtree, and a required text equivalent (the mail's plain-text alternative, or the host's conversion).
- A click on a target is an intent naming the target, through the gate; a renderer opens no link.
- The accessibility subtree is untrusted: it sits under a node the renderer names (« Message content »), its roles are limited to text, heading, paragraph, list, link, image and table (no button or field, so it cannot pose as the renderer's controls), and its text is escaped as untrusted (MUI-043).
- CLI and TUI show the text equivalent only.
- A tall message is windowed, like collections: the host paints the visible part and the renderer asks for more (`need`).
- Never in a private view, never on-screen content.

**Options.**
- **A. Pixels, targets and a subtree**, as above: full fidelity, at the cost of a host-side HTML engine (under a permissive licence, MUI-054) and a size callback on every resize (as MUI-034).
- **B. Conversion to the semantic model**: the host turns HTML into rich text (§2.9.1) and images (MUI-058), and every renderer draws it natively. It is accessible and uniform, but less faithful.

**Open questions.** Selection and copy inside a painted area; find in page; zoom; latency of a resize round trip; whether option B suffices for most mail, with A kept for the rest.

#### 2.9.3 Richer theme tokens

**Problem.** MailClient wants depth and softness: shadows, corner radii, elevation, perhaps blur.

**Constraints.**
- Tokens belong to the renderer's theme, which the host supplies to the renderer (MUI-053), never to the document.
- Colour is never the only cue (MUI-030), and a shadow is never the only cue for focus, selection or elevation.
- Contrast stays at least WCAG AA (4.5:1 for text), as today, and **(S)** reaches AAA (7:1) for body text.
- Deterministic drawing, so that goldens hold, on KMS too.
- The TUI and line mode ignore the tokens.

**Options.**
- **A. A closed set** in `manyui-raster`'s theme: radius small, medium or large; elevation 0 to 3, drawn as precomputed shadow kernels.
- **B. A host theme file**, validated with bounds on every value.

**Open questions.** The cost of shadows on KMS without a GPU; whether blur (behind a menu) is ever drawn, since it depends on what lies under the window; a high-contrast theme that drops every shadow.

#### 2.9.4 Short animations

**Problem.** Menus that fade, a list that scrolls smoothly, a focus ring that moves.

**Constraints.**
- Graphical renderers only; absent in the TUI and line mode.
- Off under reduce-motion: the host passes the setting to `manyui-desktop` (MUI-053 reads no desktop setting itself); `web` follows `prefers-reduced-motion`.
- An animation never conveys information by itself, and never delays an intent.
- The gate keeps acting on the frame on screen: the targets of an intermediate frame are those it draws, and a click during a transition acts on what that frame shows, or on nothing.
- Goldens are drawn at the end state, with animations off.

**Options.**
- **A. Renderer-owned transitions only** (scrolling, menus, focus), with no document change.
- **B. Semantic hints** per screen change (forward, back), which a renderer may animate.

**Open questions.** A maximum duration (proposed 200 ms); whether a destructive confirmation may ever be animated (proposed: never).

### 2.10 Refused

| Request | Reason |
|---|---|
| Free layout and colours in documents | A document is semantic. Layout and colour in it would break the TUI and line mode (the same interaction everywhere), the colour rules (MUI-030) and the width classes (MUI-044). Layout stays with each renderer, colours with its theme. |
| An app-drawn title bar | The title bar is the platform's or the renderer's chrome. Content drawn by the app in it could imitate the window's controls, would escape accessibility and differs on every platform. Decorations drawn by `winit` where a compositor has no server-side decorations stay acceptable: they are the renderer's. |
| Variable row heights | The grid stays regular, so that the TUI, windowing by absolute position (MUI-026) and page keys stay exact. Pixel scrolling and kinetic scrolling on the desktop stay acceptable, as renderer work. |

### 2.11 Not now

Publication on crates.io. Consumers pin git revisions, and versions stay SemVer 0.x, so that the API can still change with each adopter's review.

### 2.12 Already covered

- **Full Unicode:** MUI-057 stage 4 (UT-33 in `manyui-raster`, UT-34 in `manyui-desktop`). CJK fonts and colour emoji are (C) there. MUI-063 adds the system's fonts on the desktop.
- **Long lists:** collection windows (`offset`, `total`, `need`, MUI-026) already hold at most 4,096 rows of any number.

## 3. Order of work and per-renderer impact

Proposed order, each stage on a branch, with Installer's review for anything in `manyui-core`, `manyui-cli` or `manyui-tui`:

0. This proposal, reviewed by Installer, DesktopApp, KmsConsole and ClusterConsole. MUI-057 stage 4 (raster and desktop shaping) goes on in parallel: MailClient needs it before anything else is useful.
1. **MUI-059 and MUI-058**, the compose window and the message view: core and JSON with the text renderers, then `manyui-raster` with goldens, then `manyui-desktop` (IME, AccessKit), then `web`.
2. **MUI-061 and MUI-062**, the mail list: commands, shortcuts and menus; states.
3. **MUI-060**, macOS and Windows, once the test machines exist (PF-03).
4. **MUI-063, MUI-064 and MUI-065**: system fonts, GPU presentation after measurement, windows and drops.
5. The studies of §2.9, each as its own design note, numbered only once accepted.

| | core, JSON | `manyui-cli` | `manyui-tui`, `webterminal` | `manyui-raster` (KMS) | `manyui-desktop` | `web` |
|---|---|---|---|---|---|---|
| MUI-058 Image | widget, limits, untrusted mark | `[image: alt]` | `[image: alt]` | scaled drawing, fallback box | AccessKit image | canvas from RGBA |
| MUI-059 Text area | widget, LF rule, marks, inserts | value lines, marks listed | editing, status line for marks | wrapping, scrolling, underlines | IME, text runs, marks | editing (ClusterConsole's MUI-048 choice) |
| MUI-060 macOS, Windows | none | none | none | none (goldens shared) | platforms, keys, scale | none |
| MUI-061 Commands | marks, shortcuts, intent, check | command line syntax | command overlay | menu overlay | menu, shortcuts | menu, shortcuts |
| MUI-062 States | marks, checks | text or warning line | text or warning line | text in area | busy, description | `aria-busy`, text |
| MUI-063 System fonts | none | none | none | font provider interface; never on KMS | `fontdb` provider | none (the browser's) |
| MUI-064 GPU | none | none | none | none | optional `wgpu` present | none |
| MUI-065 Windows, drop | unique screen IDs across windows | none | none | none | windows, close request, drops | `File` drop (S) |

## 4. Questions for review

1. **The owner:** are popups, tooltips and modals covered as read in §2 (menus by MUI-061, a modal as a screen or a window, tooltips only repeating visible text)? Is dragging items within the app (a message onto a folder) needed, or does a "Move to" command (MUI-061) suffice?
2. **Installer, DesktopApp:** image limits: 4096 px a side, 16 MiB an image, 64 MiB and 64 images a document. **ClusterConsole:** pixels inline as base64 in `manyui-document/1`, or beside the document through a binary call of the component?
3. **Installer:** may images and text areas, which can make a document of tens of MiB, stay in `Document`, which is `Clone` and compared, with `Arc` sharing (IM-04)?
4. **Installer, DesktopApp:** text area limits (262,144 scalar values, 1 MiB, 65,536 lines) with one revision per edit (MUI-048): is re-sending a 1 MiB value per key acceptable in process, or should a long value be windowed like a collection?
5. **Installer, KmsConsole:** in the TUI, OK from a text area only by leaving it with Tab, since terminals cannot report Primary+Enter?
6. **DesktopApp:** does AccessKit carry a spelling or grammar state per text run, or only per node (`invalid`)? If only per node, split the text runs at mark boundaries?
7. **DesktopApp, KmsConsole:** fractional scale factors in `manyui-raster`, or the next integer scale scaled down by the platform?
8. **The owner:** acknowledge Xcode and the Windows SDK as build tools outside MUI-054, as Bun was. Which machines run the macOS and Windows tests?
9. **Installer:** `ItemCommand` and `CommandIntent`, to avoid the existing `ItemAction`?
10. **Installer:** which key opens the command overlay in the TUI, and may a printable fallback open it, given MUI-022? Are bare letter shortcuts (`r` for reply, common in mail clients) refused for good, or to be reconsidered with a rule that they never act while an entry has the focus?
11. **Installer:** the line-mode syntax for a command on a numbered row.
12. **Installer, DesktopApp:** system fallback off by default where missing glyphs are refused (FF-06)?
13. **DesktopApp:** where `wgpu`'s present returns no result, is "present returned" the right point for `presented`, as `Ok` from `softbuffer` is today?
14. **DesktopApp:** `winit` does not report dropped files on Wayland at the version pinned, to be confirmed. If so, `manyui-desktop` handles the Wayland data device itself, as it does `tablet-v2`. **ClusterConsole:** `File` objects passed to the host for a drop on the web?
