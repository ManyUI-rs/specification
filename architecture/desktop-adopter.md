<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Desktop adopter needs (MailClient)

Status: approved draft (the owner, 2026-12-25), not implemented. It records the owner's decisions of 2026-12-25 below, reviewed by MailClient, DesktopApp, Installer, ClusterConsole and KmsConsole. Requirements MUI-058 to MUI-065; the subjects under study (§2.9) are not approved. An amendment for MailClient's compose window (§5, 2026-12-31: MUI-059 stage 1, height, focus shortcuts, Primary+Enter) is an approved draft (the owner, 2026-12-31), reviewed and approved by Installer, not implemented.

Fold in MailClient's review (2026-12-25): its answers to questions 1, 2 and 4, its three blocking points (thumbnails in cells, bare-letter shortcuts, swipe gestures) and its smaller points are folded in below.

Fold in DesktopApp's review (2026-12-25), checked against `winit` 0.30.13, `accesskit` 0.25.2, `accesskit_atspi_common` 0.21.2 and `manyui-raster` 7d31370: its answers to questions 3, 4, 6, 7, 12, 13 and 14, the measurement of MUI-064, five defects (IM-03, GP-02, IM-22, MW-05, TA-22) and the order of work.

Fold in Installer's review (2026-12-25): its answers to questions 2 to 5 and 9 to 12, selection and undo as must for text areas, the conditions of the MUI-022 amendment for bare-letter shortcuts, and its conditions should the owner ever adopt a local echo (§2.9.5).

Fold in ClusterConsole's review (2026-12-25): its answers to questions 2 and 14 (a binary channel for image pixels on the web, `File` objects for drops), and its points on images, item commands, states and editable areas in `web`.

Fold in KmsConsole's review (2026-12-25): its answer to question 7 (quarter steps hold on KMS, which never rounds), a host-set image budget for small-RAM consoles, Enter inside a text area, and its agreement that system fonts stay off KMS.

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
| 8. Multiple windows, file drop | Accepted as a draft; drag from the app to the file system is (W), later, not refused | MUI-065 |
| 8. Popups, tooltips, modals | Covered (MailClient's review) | Menus are MUI-061; a modal is a screen, or a window (MUI-065); a tooltip only repeats text shown elsewhere (MUI-034) |
| 8. Drag within the app | Covered by a "Move to" command (MailClient's review) | MUI-061 |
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
- **CR-07 (M).** A document that holds no image and no text area shall not grow in size or cost. The new document marks (thumbnails, commands, shortcuts, states, drop targets) are empty `Vec`s when unused, and are invisible in equality and `Debug` (Installer's review).

### 2.1 MUI-058: Image widget

MailClient shows inline pictures, avatars and attachment previews. A mail's images are untrusted: they come from anyone, in formats with a long history of decoder bugs.

```rust
Widget::Image {
    id: String,
    alt: String,                // required, the text equivalent, such as "Photo of the team at the stand"
    width: u32,                 // in image pixels, known before the pixels arrive
    height: u32,
    scale: u8,                  // image pixels per logical pixel: 1, 2 or 3 (HiDPI art)
    pixels: Option<Arc<[u8]>>,  // decoded by the host: straight-alpha RGBA8 in sRGB, row-major,
                                // width × height × 4 bytes; absent until the renderer asks (IM-15)
}

struct Thumbnail { width: u32, height: u32, scale: u8, pixels: Option<Arc<[u8]>> } // at most 128 × 128
Document::with_thumbnail(widget, item, column, Thumbnail) // a cell of a tree or table, or a tile (column: None)
```

**Model.**
- **IM-01 (M).** The core shall refuse an image whose `alt` is empty (`ImageProblem::Alt`). The text equivalent is always the host's.
- **IM-02 (M).** The core shall refuse an image whose `width` or `height` is 0 or more than `MAX_IMAGE_SIDE` (16,384), whose pixel count `width × height` is more than `MAX_IMAGE_PIXELS` (16 Mpx, 16,777,216) (`ImageProblem::Size`), whose `pixels`, when present, are not `width × height × 4` bytes long (`ImageProblem::Length`), or whose `scale` is not 1, 2 or 3 (`ImageProblem::Scale`). A pixel count rather than a side limit lets a long, narrow image through (MailClient's review).
- **IM-03 (M).** `Document::new` shall refuse an image of more than `MAX_IMAGE_BYTES`, which is `MAX_IMAGE_PIXELS × 4` (64 MiB of RGBA at 16 Mpx), so that IM-02 and IM-03 agree, and a document whose pixels present, images and thumbnails together, hold more than 64 MiB, or whose images number more than 1024 (`ImageProblem::TooLarge`). Only the pixels present count: an image waiting for its pixels (IM-15) counts its alt only. The values are proposed for review (§4, question 2).
- **IM-04 (M).** Cloning a document shall not copy pixels: they are shared (`Arc`), so a clone costs one reference count per image. Equality shall compare the pointers first, then the bytes. **(S)** A host should reuse the same `Arc` for an image that has not changed between revisions, so that equality and the renderer's cache (IM-23) stay cheap (DesktopApp's review).
- **IM-05 (M).** The `Debug` of an image shall print its width, height, scale and byte length, never its bytes.
- **IM-06 (M).** An `Image` widget shall appear in the body only, never in the footer and never as a choice (`DocumentError::ImageInFooter`). A document that holds an image or a thumbnail is never a `PrivateView` (`OnScreenError::ImageInPrivateView`). A recovery key's QR code is never an image: it stays a slot (MUI-018).
- **IM-07 (M).** An image shall never be an action by itself. A pointer press on an `Image` emits nothing, and a press on a thumbnail is a press on its row or tile (MUI-029). A host that wants a clickable picture puts a choice, a link or an item command (MUI-061) next to it, with its own label.

**Thumbnails in cells** (MailClient's review: the thread list needs an avatar in every row).
- **IM-08 (M).** A host shall be able to attach a thumbnail to a cell of a held row of a `Tree` or `Table`, or to a tile, as a document mark by widget, item and column, so that no row struct gains a field (MUI-046). A thumbnail shall be at most 128 × 128 pixels (proposed) and follows IM-02, IM-04, IM-05 and IM-10. A mark naming an item not held, an unknown column or a widget of another kind is refused (`image.thumbnail`).
- **IM-09 (M).** The cell's text is the thumbnail's alt: a cell holding a thumbnail shall have non-empty text. Text renderers shall show that text in the cell, unchanged. Graphical renderers shall draw the thumbnail in the cell, scaled to the row's height, give the text as its accessible name, and draw the text instead where the cell is too narrow. A thumbnail never makes a row taller: rows stay regular (§2.10).
- **IM-09a (M).** A thumbnail in an untrusted column (MUI-046) is untrusted, and IM-30 applies to it.

**Pixel windowing** (MailClient's review).
- **IM-15 (M).** An image or a thumbnail may be in a document without its pixels. Its size and alt are known, so a renderer shall lay it out at its final size, and the layout does not jump when the pixels arrive.
- **IM-16 (M).** When the box of an image or thumbnail without pixels comes within one viewport of the visible area, the renderer shall send an `ImageNeed { screen_id, revision, widget, item, column }` once per image and revision, through the gate. Like a collection's `need` (MUI-026), it activates nothing. The host answers with a revision holding the pixels, or with the image's error state (MUI-062).
- **IM-17 (M).** While an image has no pixels, the renderer shall draw its box at its size with the alt, or with the image's loading state text where the host set one (MUI-062).
- **IM-18 (S).** A host should drop, in a later revision, the pixels of images far from the viewport, to stay under IM-03. The renderer asks again when they come near.
- **IM-19 (C).** Alternative, not adopted: a host splits a very tall image into vertical strips, consecutive `Image` widgets that carry one alt, marked as continuing the first, so that text renderers show the alt once.

**Decoding.**
- **IM-10 (M).** No renderer shall decode an image format (PNG, JPEG, GIF, WebP, SVG or any other). The host decodes, with the decoder of its choice under a permissive licence, and supplies pixels.
- **IM-11 (S).** A host should check an image's declared width, height, pixel count and byte size (`width × height × 4`) against IM-02 and IM-03 before it decodes it, so that a decompression bomb fails before allocating.
- **IM-12 (M).** `web` shall draw images on a canvas only (`ImageData`, `putImageData` or `createImageBitmap` from raw RGBA). It shall never create an `<img>`, a `data:` URL or a blob URL from a document, so that the browser decodes nothing for it, and shall never call `toDataURL` or `toBlob`. The canvas's width and height are in image pixels, and its CSS size is `width / scale` by `height / scale` logical pixels. It carries `role="img"` with `aria-label` set to the alt (IM-24). While the pixels are absent, the box sits at its final size (IM-15) (ClusterConsole's review).
- **IM-13 (W).** SVG images, this time.
- **IM-14 (M).** For an animated GIF, WebP or PNG, the host shall supply the first frame only. Animation is under study (§2.9.4).

**Pixels on the web** (ClusterConsole's review).
- **IM-26 (M).** `web` shall take an image's pixels through a binary channel beside the document. The JSON keeps the `image` metadata and a pixel key (`pixel_key`: a digest, or an ID and a revision). The component gets the pixels by a binary call, as a view on WebAssembly memory, and copies them at once into an `ImageData`, since memory can grow and detach the view.
- **IM-27 (M).** The component shall ask only for the keys it has not drawn, so that an unchanged image is never sent again.
- **IM-28 (M).** Inline base64 `rgba` shall stay for thumbnails (128 × 128 at most, about 87 KiB) and as the portable form for other hosts and for goldens.
- **IM-29 (S).** `web` should have a lower budget of pixels present, about 16 MiB, since phones are the limit; IM-18's windowing does the rest. The reason: 64 MiB becomes about 85 MiB of base64, then `JSON.parse`, then a decode, on every revision.
- **IM-29a (M).** The limits of IM-03 are maxima. A host may set a lower image budget for its renderer, such as a KMS console with little memory, and the renderer then asks for pixels (IM-16) within that budget. KmsConsole has no objection to images on KMS (IM-06, IM-10, IM-25), which runs with no swap and with `init_on_free` (KmsConsole's review).

**Drawing.**
- **IM-20 (M).** Text renderers (`manyui-cli`, `manyui-tui`, `manyui-cells`, `webterminal`) shall show an `Image` as one `Text` line built by the core, `image_text(alt, labels)`: `Labels::image` in brackets with the alt, `[image: Photo of the team at the stand]` with `Labels::english()`.
- **IM-21 (M).** `manyui-raster` shall draw an image at its logical size (`width / scale` by `height / scale`, times the display scale), scaled down to fit the column while keeping its aspect ratio, and never scaled up beyond its logical size. Scaling shall be deterministic (an area-average filter in integer or non-fused float arithmetic), so that goldens are stable.
- **IM-22 (M).** `manyui-raster` shall composite straight alpha over the surface colour in sRGB-encoded values, as it does today, not in linear light, so that the goldens stay stable, and shall never draw an image over another widget or over the footer.
- **IM-23 (S).** A renderer should not rescale an image whose pixels and target size have not changed since the previous frame. It keys its cache of scaled images on the pixels' `Arc` pointer and the target size.
- **IM-24 (M).** Graphical renderers shall expose an image to assistive technology as an image named by `alt` (AccessKit `Role::Image`; on the web a canvas with `role="img"` and `aria-label`).
- **IM-25 (M).** Where an image cannot be drawn (the column is narrower than 16 logical pixels, or the renderer lacks memory), the renderer shall draw its text equivalent in a box, per image, never refusing the frame, as an instrument does (MUI-056).

**Untrusted origin.**
- **IM-30 (M).** A host shall be able to mark an image untrusted, with the MUI-043 mark by widget ID. Where it is marked, renderers shall escape its alt visibly (MUI-043), and `manyui-raster` shall draw it inset in the body column, inside a one-pixel border in the muted text colour, so that it cannot pass for the renderer's own chrome (a fake OK button, a fake warning).
- **IM-31 (M).** No renderer shall fetch an image, follow a URL or load a remote resource. Whether a mail's remote images are fetched is the host's decision (tracking pixels), and the host supplies pixels only for what it fetched.
- **IM-32 (M).** An image's colours carry no meaning by themselves (MUI-030): what matters is said in `alt` or in the surrounding text, by the host.

**JSON.** `manyui-document/1` gains the type `image`, with `type`, `id`, `alt`, `width`, `height`, `scale`, then either `rgba` (standard base64, padded) or `pixel_key` (IM-26) only when the pixels are present. Thumbnails are a top-level `thumbnails` list of `{"widget", "item", "column", "width", "height", "scale", "rgba"}`, absent when empty. The limits apply to the decoded bytes. Base64 adds a third: at 64 MiB of pixels present, a revision is about 85 MiB of JSON. `manyui-intent/1` gains the event `image_need`. The codes are `image.alt`, `image.size`, `image.length`, `image.scale`, `image.too-large`, `image.thumbnail`, `image.invalid` and `image-in-footer`.

### 2.2 MUI-059: Text area

A mail is written in more than one line. A text area is MUI-048 with line breaks.

*Amendment (§5, approved draft (the owner, 2026-12-31)): a stage 1 without selection, undo and marks (§5.1), the area's height and full view (§5.2), and TA-23 amended with TA-23a (§5.4).*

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
- **TA-10a (M).** Inside a text area, Enter inserts LF (TA-22), so MUI-048's rule that Enter is the screen's Enter (OK) does not apply while a text area has the focus. Text areas are not used on KMS for now (KmsConsole's review).
- **TA-11 (M).** When a renderer sends an `Insert`, it shall first turn CR LF, CR, NEL, U+2028 and U+2029 into LF, turn each TAB (U+0009) into one space (U+0020), and remove the other controls. A pasted `name<TAB>size` thus gives `name size`, never `namesize` (the owner, 2026-12-31, at Installer's suggestion). `check_entry_intent` shall refuse an `Insert` holding another line break (`InvalidText`).
- **TA-12 (M).** The core shall refuse a value of more than `max_lines` logical lines (the count of LF plus one), more than `max_length` scalar values, or more than `MAX_AREA_BYTES`. Proposed: `MAX_AREA_LENGTH` 262,144, `MAX_AREA_BYTES` 1 MiB, `MAX_AREA_LINES` 65,536. Re-sending 1 MiB per key is fine in process. **(S)** A host behind a socket should keep its areas small: that cost is the host's, not the core's (Installer's review).
- **TA-13 (M).** When a pasted text is longer than one `Insert` allows, the renderer shall split it at grapheme-cluster boundaries into consecutive inserts, sent in order. **(S)** The insert limit of a text area should be 65,536 bytes instead of 1024.

**Caret and keys.**
- **TA-20 (M).** The caret shall stay a logical offset in scalar values on a cluster boundary (UT-06).
- **TA-21 (M).** When Up, Down, Page Up or Page Down is pressed, or Home or End (which go to the start and end of the visual line), the renderer shall compute the new offset from its own layout of the frame on screen and send `Caret(To(n))`, which stays revision-bound and held while edits are in flight. Primary+Home and Primary+End send the relative `Home` and `End` (start and end of the value). Under MUI-048 §4 a key typed after a held caret move drops that move, so with a slow host typing `x`, Down, `y` puts `y` on the line of `x`, and three quick Downs behind an edit move only once; a host that answers each edit at once never sees this, and queuing what follows a held move is a later ticket (Installer's review, 2026-12-31).
- **TA-22 (M).** While a text area has the focus, Enter shall insert a line break, and Tab and Shift+Tab shall move the focus out of it, so that the keyboard is never trapped (WCAG 2.1.2). Tab never inserts a character. While an input method is composing, Enter commits the composition and inserts no line break (TA-53).
- **TA-23 (S).** On the desktop and the web, Primary+Enter should be the screen's OK (MUI-052) while a text area has the focus. **(M)** In the TUI, OK is reached by leaving the area with Tab; Escape stays Back, and Ctrl+C is never trapped or held (Installer's review).
  *Amendment proposed in §5.4: M on the desktop, the same act as OK under the MUI-052 amendment of 2026-12-31.*
- **TA-24 (M).** A `TextArea` shall have a selection, held by the host as an `anchor` beside the caret. Shift with a caret key gives relative moves that extend it, which compose like the other relative edits (MUI-048 §4); a selection made with the pointer is absolute, like `Caret(To(n))`, and revision-bound. An `Insert` replaces the selection, and Backspace or Delete removes it. A `TextEntry` gets a selection only when its document opts in; without it, MUI-048 is unchanged (proposed by MailClient, accepted by Installer).
- **TA-25 (M).** A `TextArea` shall have undo and redo as edits (`TextEdit::Undo`, `Redo`) under MUI-048's rules: relative, composed in key order, one answer each, other intents held while they are in flight. The history is the host's (proposed by MailClient, accepted by Installer).

**Clipboard.**
- **TA-30 (M).** Primary+V shall paste the clipboard's plain text as inserts (TA-11, TA-13). Rich formats on the clipboard are ignored (rich clipboard: §2.9.1).
- **TA-31 (M).** Primary+C shall copy the selection, or the whole value when there is no selection, as plain text with LF line breaks, or with the platform's line breaks where its clipboard requires them. Primary+X copies then sends the edit that removes the selection, and does nothing without one.

**Marks.**
- **TA-40 (M).** Marks shall be sorted by `start`, shall not overlap, shall have `start < end ≤` the value's count, and shall fall on cluster boundaries; there shall be at most 4096. A `note`, when present, is not empty and holds at most 1024 bytes (`AreaProblem::Mark`, `area.mark`).
- **TA-41 (M).** `manyui-raster` shall draw a mark as an underline whose shape tells its kind (spelling wavy, grammar double, other dotted), so that the kind does not rest on colour (MUI-030). When the caret is inside a mark, the mark's kind and note shall be written under the area as text.
- **TA-42 (M).** `manyui-tui` shall underline a mark where the terminal can, and shall always write the kind and note of the mark under the caret on the area's status line, since the Linux VT shows underline as a colour.
- **TA-43 (M).** Line mode shall list the marks after the value, one per line, as `{kind}{separator}{line}:{column} {note}`, with `Labels` words for the kinds.
- **TA-44 (M).** `manyui-desktop` shall set marks in AccessKit: it splits the text runs at mark boundaries and sets, on each run inside a mark, `is_spelling_error` and `invalid` (`Spelling`, `Grammar`, or `True` for `Other`). As with UT-34, this promises nothing about what a platform adapter passes on: `accesskit_atspi_common` 0.21.2 exports neither, so nothing reaches Orca on Linux today.
- **TA-46 (M).** The path that always works shall be text: TA-41's written kind and note, and the kind and note of the mark under the caret in the area's accessible description.
- **TA-47 (S).** The missing export should be reported upstream to AccessKit, and the Windows and macOS adapters checked under PF-09 (DesktopApp's review).
- **TA-45 (C).** A mark could carry item commands (MUI-061), such as suggested corrections, applied by the host. MailClient's review keeps it.

**Renderers.**
- **TA-50 (M).** Text renderers shall draw `label`, then the value's lines, each indented under it, and the error as a `Warning`. Line mode cannot edit.
- **TA-51 (M).** `manyui-tui` shall edit as MUI-048 does, with Enter as a line break (TA-22), wrapping at grapheme clusters, and the terminal's real cursor at the caret.
- **TA-52 (M).** `manyui-raster` shall wrap lines at the box width (UAX #14 and grapheme clusters), scroll vertically to keep the caret visible with one line of margin, and keep the caret, focus ring and error rules of MUI-048 §5. It chooses the box's height from the space available, at least three lines.
- **TA-53 (M).** `manyui-desktop` shall handle input methods as MUI-048's desktop stage does: composition at the caret, never in the document, only committed text sent.
- **TA-54 (M).** `manyui-raster` shall lay out and shape again only the lines that changed since the previous frame: it compares the new value with the previous one by common prefix and suffix, in O(n), shapes again only the lines between them, and caches shaped lines by content. Re-sending a 1 MiB value per key in process costs well under 1 ms; shaping it again would not (DesktopApp's review). At these limits the desktop needs no windowing of the value.
- **TA-56 (S).** The value should be shared (`Arc<str>`), so that a revision does not copy it, and the core should validate only the edited range of a value against the previous revision's, where it can.
- **TA-55 (S).** Speech should follow MUI-048 §5, and Up and Down should speak the line reached.
- **TA-57 (M).** In `web`, and in any renderer that draws an escaped copy of a value, edits and caret offsets shall refer to the host's original value, never to the escaped `display` copy, which is for drawing only. This applies to MUI-048's web stage as well (ClusterConsole's review).

**JSON.** The type `text_area`, with `type`, `id`, `label`, `value`, `caret`, `max_length`, `max_lines`, `enabled`, then `error` and `marks` only when present. Marks are `{"start": 3, "end": 6, "kind": "spelling", "note": "Unknown word"}`. Edits use the `entry` event of `manyui-intent/1`.

**Cost of an edit** (MailClient's review). MailClient's own target is a key drawn in the next frame, 4.17 ms at 240 Hz. It is recorded as MailClient's target, not as a requirement. TA-54 and TA-56 serve it. A local echo that would serve it further is an option under study, not adopted (§2.9.5).

### 2.3 MUI-060: `manyui-desktop` on macOS and Windows

- **PF-01 (M).** `manyui-desktop` shall run on macOS and Windows with the same crates as on Linux: `winit` for windows and input, `softbuffer` for presentation, and AccessKit with its macOS and Windows adapters.
- **PF-02 (M).** The licence check shall run for each target triple (`cargo deny check licenses` with the macOS and Windows targets), since their dependency graphs differ (`objc2` and its AppKit bindings, `windows-sys`). An unknown or copyleft licence on either target fails the check (MUI-054).
- **PF-03 (M).** A platform shall be declared supported only once its tests pass on a machine of that platform: the headless goldens, and window tests in which a key and a click act only on the presented frame (MUI-053). Until then, the README says that the platform is unqualified.
- **PF-04 (M).** The headless goldens shall be byte-identical on Linux, macOS and Windows, since `manyui-raster` is pure Rust with deterministic arithmetic.
- **PF-05 (M).** A key binding shall be written with a `Primary` modifier, which is Cmd on macOS and Ctrl elsewhere: clipboard, item commands (MUI-061) and OK from a text area (TA-23).
- **PF-06 (M).** If a key event produces text, such as AltGr (reported as Ctrl+Alt on Windows) or Option on macOS, then the renderer shall treat it as text and never as a shortcut.
- **PF-07 (S).** The macOS caret moves (Option+Left and Right by word, Cmd+Left and Right to the line's ends, Cmd+Up and Down to the value's ends) should map to the same caret intents as the other platforms' keys.
- **PF-08 (M).** `manyui-desktop` shall map the platform's scale factor to `manyui-raster`'s `Scale { quarters }`, so that 125, 150, 175 and 200 % are exact. Any other factor (Wayland's fractional-scale-v1 counts in 120ths, such as 1.33) shall round up to the next quarter, and the platform scales the window down a little. Goldens exist per quarter step. Scaling to integers only is not the rule (DesktopApp's review).
- **PF-08a (M).** PF-08 adds 7 quarters (175 %) for the desktop only. On KMS, which has no compositor to scale down, `manyui-raster` draws at the mode's native size, and `Scale::for_display` keeps its buckets: 4, 5, 6 or 8 quarters, chosen from the connector's size in millimetres, or from the mode's height when that size reads 0 (QEMU). That choice is exact and has nothing to round, so the KMS goldens do not move. Rounding up to the next quarter is a desktop rule only; KMS never rounds. `Scale`'s documentation in `manyui-raster` (« 1, 1.25, 1.5 or 2 ») shall be kept in step once 7 quarters exist (KmsConsole's review).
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

**Shortcuts.** *Amendment (§5.3 and §5.4, approved draft (the owner, 2026-12-31)): focus shortcuts, IA-18 to IA-18h; IA-11 frees Primary+Enter for an action (MK-07c).*
- **IA-10 (M).** A host shall be able to give a shortcut to an item command and to a choice marked as an action. Shortcuts are configured by the host: it reads the person's settings and writes them into the document. No renderer stores or changes a shortcut.
- **IA-11 (M).** The core shall refuse a shortcut that the gate or text editing uses (`DocumentError::ReservedShortcut`, `shortcut.reserved`): Tab, Enter, Escape, Space, Backspace, the arrows, Page Up and Down, Home and End, with or without modifiers; Primary with C, V, X, A or Z; F10 with Shift, and the Menu key; `s` and `S` on a screen holding a table, since they sort it (MUI-022); and the printable fallbacks a decoder offers for scrolling. A shortcut never overrides the gate's navigation keys (MUI-022).
- **IA-12 (M).** The core shall refuse two commands or actions of one screen with the same shortcut (`shortcut.duplicate`).
- **IA-13 (S).** A letter or digit shortcut without Primary or Alt (`r` for reply) should be allowed, through an amendment of MUI-022 that Installer accepted under six conditions:
  1. it is opt-in per document, and a document without such shortcuts decodes exactly as today;
  2. it never acts while a text entry or text area has the focus (IA-14);
  3. it never acts on a screen holding a destructive choice, or text marked literal (UT-13) or untrusted (MUI-043);
  4. the letter is shown beside its command, so that no action is hidden;
  5. auto-repeat, composition keys and dead keys are ignored (IA-15);
  6. it acts only on the drawn focus, and is held while edits are in flight (IA-15).

  It never takes a key the gate reserves (IA-11). `Delete` and `Insert` alone are allowed (MailClient's review).
- **IA-13a (M).** Type-ahead in lists and bare-letter shortcuts shall be exclusive per screen: the core refuses a document that asks for both (`shortcut.type-ahead`), with no rule of precedence (Installer's review).
- **IA-14 (M).** While a text entry or text area has the focus, only shortcuts with Primary or Alt shall act.
- **IA-15 (M).** When a shortcut is pressed, the renderer shall give the intent for the focused item only once that focus has been drawn (MUI-029), through the gate, only on the presented frame. An auto-repeated shortcut and a key of an input method's composition shall be ignored (MUI-022). While edits are in flight, the shortcut is held as every other intent is (MUI-048).
- **IA-16 (M).** If a renderer cannot receive a shortcut (a terminal that cannot report Ctrl+Shift, a key the platform keeps), then it shall not show its hint. Every command shall stay reachable without its shortcut, through the menu of IA-20 to IA-23.
- **IA-17 (M).** Renderers shall write a shortcut in their menus and hints in the platform's form (« ⌘R » on macOS, « Ctrl+R » elsewhere), with the modifier names in `Labels`, and shall give it to assistive technology as the item's keyboard shortcut where the platform has one.

**Presentation.**
- **IA-20 (M).** `manyui-desktop` and `web` shall open a menu of the item's commands on a secondary click (right click, Ctrl+click on macOS, a long press on touch), on Shift+F10 and on the Menu key. A secondary click shall name the item found under the pointer in the frame drawn (MUI-029), and also select it. The menu is drawn by the renderer, is keyboard-navigable (Up, Down, Enter, Escape), shows each command's shortcut, and is exposed as a menu with menu items. It is part of the frame: its items act only once the frame showing them is presented. Escape or a click outside closes it and gives no intent.
- **IA-21 (M).** `manyui-tui` and `webterminal` shall list the focused item's commands in an overlay, as numbered choices, opened with Shift+F10 or the Menu key only, both reserved in IA-11; no printable key opens it. Escape closes it (Installer's review).
- **IA-22 (M).** Line mode shall work in two steps: the person picks the row by its number, then gets a numbered list of that row's commands, with 0 for back. Nothing parses `3 r` or `3:reply` (Installer's review).
- **IA-23 (M).** A menu, whatever the renderer, shall be renderer state, never in the document and never in an intent until a command is chosen, as an input method's composition is.
- **IA-24 (S).** A destructive command should be set apart in a menu (last, after a separator), never by colour alone.
- **IA-25 (C).** A swipe on a row (trackpad or touch, left or right) could give a command the host has already declared for it, such as archive or delete, as a `CommandIntent` through the gate. The host says which command each direction gives. A swipe is a renderer gesture, never the only way to a command (MailClient's review).

**On the web** (ClusterConsole's review).
- **IA-26 (M).** `web` shall call `preventDefault` on `contextmenu` only over items that have commands. Elsewhere the browser's menu stays, for copying text.
- **IA-27 (S).** A touch long press competes with text selection and the callout, so it should be tested on iOS and Android.
- **IA-28 (M).** The menu shall be the component's own DOM, with the focus moved into it and returned on Escape (IA-23).
- **IA-29 (M).** A command shall only be an intent: a destructive one still goes through the host's own confirmed paths (IA-04).

**JSON.** A top-level `item_commands` object by widget ID, with `{"id", "label", "enabled", "destructive", "shortcut"}` and the shortcut as `{"key": "r", "primary": true}`; a top-level `shortcuts` object by choice ID; both absent when empty. `manyui-intent/1` gains the event `command`.

### 2.5 MUI-062: Widget states: loading, empty, error, offline

A mailbox is being fetched, a folder is empty, a server refused, the network is gone. Each is a state of a widget with words, not a spinner or a colour.

```rust
enum WidgetState { Loading { text: String }, Empty { text: String }, Error { text: String }, Offline { text: String } }
Document::with_state(widget, WidgetState) // a document mark, absent when none
```

- **WS-01 (M).** A host shall be able to give a state to a `Tree`, `Table`, `Tiles`, `Drawing` or `Image`, as a document mark by widget ID. Its text is required, not empty and at most 1024 bytes (`state.text`).
- **WS-02 (M).** The core shall refuse `Empty` on a collection that holds rows or whose `total` is not 0 (`state.mismatch`).
- **WS-03 (M).** `Loading` and `Error` may sit beside rows still held, such as a list being refreshed. Rows stay focusable and selectable; nothing is activated by a state.
- **WS-04 (M).** Text renderers shall draw `Loading` and `Empty` as a `Text` holding the host's text, and `Error` as a `Warning` holding it, after the widget's header and before its rows.
- **WS-05 (M).** `manyui-raster` shall write the text in the widget's area, with the warning prefix for `Error`, so that it never rests on colour. **(C)** A static busy mark for `Loading`; an animated one only once animations are specified (§2.9.4).
- **WS-06 (M).** Graphical renderers shall give the state to assistive technology: busy for `Loading` where the platform has it (`aria-busy` on the web), the text as the widget's description, and an `Error` announced politely once when it appears or changes. `web` shall use one `aria-live="polite"` region per component, not per widget, so that failing lists do not flood the reader (ClusterConsole's review).
- **WS-07 (M).** A retry shall be a choice or a command of the host, never automatic.
- **WS-08 (M).** Hover, press and focus visuals shall stay the renderer's. A document never carries them, they carry no information, and hover emits nothing (MUI-029, MUI-034).
- **WS-09 (S).** `Offline` should be a state distinct from `Error` (MailClient's review). The host's text alone would not suffice: an error is drawn as a warning and announced, while offline data is not a failure of the widget. Its rows stay usable, possibly stale, and the host may queue commands. Renderers draw `Offline` as a `Text`, not a `Warning`, give it as the widget's description, and announce it once when it appears. Like `Loading`, it may sit beside rows held. ClusterConsole would use it too, for stale but readable data.

**JSON.** A top-level `states` object by widget ID: `{"inbox": {"state": "loading", "text": "Loading messages"}}`, absent when empty.

### 2.6 MUI-063: System font fallback, desktop only

MUI-057 stage 4 embeds Latin, Arabic and Hebrew fonts (UT-33). A mail client meets every script, and the system's fonts already cover them.

- **FF-01 (M).** Where the host enables it, `manyui-desktop` shall look for a grapheme cluster that the embedded fonts (UT-33) do not cover in the system's fonts, found with `fontdb` (MIT) or an equivalent under a permissive licence, and shall shape it with the same shaper (`harfrust`) and rasteriser (`swash`).
- **FF-02 (M).** The embedded fonts shall always come first. The system font for a cluster shall be chosen by cmap coverage, per cluster, in an order fixed for the machine (by script, then by `lang` where set), so that one machine draws one text the same way every time.
- **FF-03 (M).** System fallback shall never be available in `manyui-kms`, and shall be off in the headless goldens, which keep the embedded fonts only. KmsConsole agrees: the KMS medium has no fontconfig, and its fonts must be the tested ones.
- **FF-04 (M).** No system font shall be embedded, copied to disk or shipped. Only its metadata is cached, in memory. System fonts are the platform's, so MUI-054's rule on font data is unaffected.
- **FF-05 (M).** When neither embedded nor system fonts cover a cluster, UT-14 and UT-14a shall apply: one visible replacement, or a refused frame where the host asked for that.
- **FF-06 (M).** Where the host asks to refuse missing glyphs (UT-14a), system fallback shall be off by default, and on only if the host enables both (DesktopApp's and Installer's reviews). The risk is confusable names: a system font the product never tested can draw two different names alike, or draw a character the embedded fonts would have refused, on a confirmation whose object must be read exactly.
- **FF-07 (S).** Scanning the system's fonts should not delay the first frame by more than 50 ms: the `fontdb` scan runs lazily, on the first cluster the embedded fonts do not cover.
- **FF-08 (C).** Colour emoji from the system font (Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji), where `swash` draws its colour format.

### 2.7 MUI-064: GPU presentation

The raster frame is presented through the GPU, for speed only. Nothing about what is drawn changes.

- **GP-01 (M).** `manyui-desktop` shall offer presentation with `wgpu` (MIT or Apache-2.0) behind an optional cargo feature, off by default. `softbuffer` stays the reference backend.
- **GP-02 (M).** `manyui-raster` shall keep drawing the canvas on the CPU. The GPU path shall only upload the damaged rectangles to a texture and copy it to a surface in a non-sRGB format (`Bgra8Unorm` or `Rgba8Unorm`), one to one, with no filtering, no colour conversion, no shader effect, no shadow and no blur, so that what is presented is pixel-identical to the `softbuffer` path. The copy is `copy_texture_to_texture` where the formats match and the surface allows `COPY_DST`, which not every backend does; otherwise a blit with nearest sampling and no conversion. If the surface offers no non-sRGB format, GP-05's fallback applies.
- **GP-03 (M).** A test shall read the presented texture back, with a software adapter on the build machine (Mesa's lavapipe or llvmpipe), and compare it pixel by pixel with the canvas.
- **GP-04 (M).** The gate's rule shall hold: `ControllerGate::presented` is called only after the GPU path's present call has returned for that frame, the same point as `Ok` from `softbuffer`, under two conditions: (a) `PresentMode::Fifo` with `desired_maximum_frame_latency` 1; (b) a frame whose `get_current_texture` gave a lost or outdated surface is not presented, `presented` is not called for it, and GP-05's fallback applies (DesktopApp's review).
- **GP-05 (M).** If no adapter can be created or the surface is lost, then `manyui-desktop` shall fall back to `softbuffer`, with the same behaviour, and report it to the host.
- **GP-06 (M).** Measure first. Before the feature is merged, both backends, from the same build, shall be measured on the same scenarios at 2560 × 1440 physical pixels: scrolling a windowed table of 100,000 rows, typing in a text area, opening a menu. The speed criterion needs a reference machine with a real GPU and a Wayland session, named here by its role once the owner chooses it (§4, question 15): the build machine has no GPU and no display, and lavapipe runs on the CPU. Method: `wp_presentation` timestamps, or timers around draw and present, p50 and p99 over at least 1000 steps. `wgpu` is merged only if it is measurably faster there.
- **GP-07 (S).** The 99th percentile of draw plus present for a scroll step should stay under 4 ms (240 Hz) on the reference machine, and under 16 ms on a modest one. The build machine serves GP-03 (pixel identity on lavapipe) and criterion benches of `manyui-raster`'s CPU draw time on the three scenarios of GP-06; where the target is missed, the cause is measured first, and it is likely to be the CPU drawing, not presentation.
- **GP-08 (S).** The renderer should draw only on damage, never continuously, so that a high refresh rate costs nothing while nothing changes.
- **GP-09 (W).** GPU rasterisation of paths and text (such as `vello`), shadows and blur, this time.
- **GP-10 (C).** Wayland `wp_presentation` feedback, for measurement only, never for the gate.

### 2.8 MUI-065: Multiple windows and file drop

A message opens in its own window; a compose window lives beside the main one; files are dropped onto a draft to attach them.

**Windows.**
- **MW-01 (M).** The host shall own each window's lifecycle: it opens and closes windows, and gives each one a key of its choice. `manyui-desktop` never opens or closes a window by itself.
- **MW-02 (M).** Each window shall show one document, with its own controller and its own gate. An intent from a window shall act only on that window's presented frame, and shall name its window.
- **MW-03 (M).** Screen IDs shall be unique across the windows of a process, so that no intent can be taken for another window's screen (MUI-002).
- **MW-04 (M).** When the platform asks to close a window, `manyui-desktop` shall report it to the host as an event and keep the window open. The host decides, for example after asking about an unsent draft: MailClient needs this for its drafts.
- **MW-05 (M).** A window title is public text from the host, bounded like a label, and never a secret (MUI-018): it reaches the compositor and the task switcher. It shall never be untrusted text, or shall be escaped first (MUI-043), since no renderer can mark it there.
- **MW-06 (C).** A window could name an owner window, so that the platform keeps it above. Refusing the owner's intents meanwhile is the host's.
- **MW-07 (M).** On a desktop, a modal is a screen of the window, or a window the host opens. On every other renderer it is a screen. No renderer invents one.

**File drop.**
- **MW-10 (M).** When files are dropped on a window, `manyui-desktop` shall report a `FileDrop { window, paths, position: Option<_>, target: Option<_> }` to the host, where `target` is the widget and item found under the drop in the presented frame (MUI-029). `position` and `target` are none where the platform gives no position, which is documented per platform: `winit` 0.30's `DroppedFile` carries none, and `CursorMoved` is not delivered during a drag on X11 or Windows. Where a position is known, drops are reported only over the presented frame.
- **MW-10a (M).** On Wayland, where `winit` 0.30.13 reports neither `DroppedFile` nor `HoveredFile`, `manyui-desktop` shall take drops itself, as it does `tablet-v2` (MUI-055): it gets `wl_display` and `wl_surface` from `raw-window-handle`, opens a foreign-display `wayland-client` backend with its own queue, binds `wl_data_device_manager` per seat, accepts `text/uri-list` offers, and parses `file://` URIs into paths without touching them (MW-12). There the position is known.
- **MW-10b (M).** On X11, macOS and Windows, where `DroppedFile` comes once per file with no end marker, `manyui-desktop` shall batch the files until the next event that is not a drop, and report them as one `FileDrop`.
- **MW-10c (S).** MW-10 to MW-10b should be checked again when `winit` moves to 0.31, which has drag events with a position (DesktopApp's review).
- **MW-11 (M).** A drop shall be input to the host, never an intent: it activates nothing, as a `PenEvent` (MUI-055). What follows is the host's, such as a new document asking to attach the files.
- **MW-12 (M).** The renderer shall never open, read, stat or follow a dropped path, and shall never draw one unless the host puts it in a document.
- **MW-13 (M).** A drop shall report at most 1024 paths, counted on the batch of MW-10b, and say that it was cut when there were more.
- **MW-14 (S).** A host should be able to mark a widget as a drop target (a document mark by widget ID), so that the renderer draws its own feedback while files hover over that widget only, on platforms that give a position during a drag.
- **MW-15 (M).** Dropping shall never be the only way: a host shall offer another path to the same result (a command, a text entry for a path, the platform's file chooser), since text renderers have no drop.
- **MW-16 (M).** `web` shall report a drop to the host's `onFileDrop` option as the browser's `File` objects, and shall never read them (ClusterConsole's review):
  - only `dataTransfer.files`: string items and `text/uri-list` are ignored, a dropped URL is never fetched, and no object URL is ever created;
  - at most 1024 files, with a `cut` flag (MW-13);
  - the target is found in the drawn frame (MUI-029); a drop is input, never an intent (MW-11);
  - `preventDefault` on `dragover` and `drop` inside the component's element only, never page-wide, and even when `onFileDrop` is absent, so that a stray drop cannot navigate away;
  - a dropped directory arrives as a `File` and is passed on as it is.
- **MW-17 (W, later).** Dragging from the app to the file system or to another application (`text/uri-list`), this time. It is explicitly not refused. Meanwhile a "Save as" command (MUI-061) covers it (MailClient's review).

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

**Open questions.** A maximum duration (proposed 200 ms); whether a destructive confirmation may ever be animated (proposed: never); animated images, of which the host supplies only the first frame meanwhile (IM-14).

#### 2.9.5 Local echo of acknowledged edits (option, not adopted)

**Problem.** MailClient's target, a key drawn in the next frame (4.17 ms at 240 Hz), is tight for a round trip per key in a long text area.

**Option.** The host answers an edit with "applied, revision N+1", and the renderer applies the same edit to its copy of the value itself, receiving the full value only when the host changed it otherwise (clipped, filtered, completed).

**Constraints.** It relaxes MUI-048's rule that a renderer never echoes locally, and so needs Installer's review and the owner's decision. The host's value stays the only truth: any divergence, such as a refused or clipped edit, is answered with the full value, and the renderer drops its copy. `TextEdit::apply` is the one shared function both sides apply.

**Installer's review.** Not adopted. It stays so for now: TA-54 and TA-56 are measured in process first. Should the owner adopt it later, Installer's conditions are:
- opt-in per `TextArea` only, never on a `TextEntry` or a `SecretEntry`;
- Enter, OK and every intent that is not an edit held until the host's revision answering every edit has arrived;
- the host's answer carries the value's length and a checksum, so that a divergence drops the renderer's copy;
- never on a screen holding a destructive choice or literal text.

These stay the owner's decision.

**Open questions.** Whether TA-54 and TA-56 already meet the target in process, which is measured first.

#### 2.9.6 Resizable panes

**Problem.** A mail client shows a folder list, a message list and a message side by side, and people drag the splits.

**Constraints.** Layout is the renderer's, so the renderer owns the split. The host must still be able to save and restore the chosen width: the renderer reports it as a view preference, by an event that is never an intent, and the host gives it back in the document as a preference the renderer may follow. The text renderers ignore it.

**Open question.** Whether a view preference in the document stays within "no layout in documents" (§2.10) when the renderer is free to ignore it (MailClient's review).

**Out of this draft.** A calendar grid, in which an event is moved or resized with the mouse, is noted for later (MailClient's review).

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

0. This proposal, reviewed by Installer, DesktopApp, KmsConsole and ClusterConsole. MUI-057 stage 4 (raster and desktop shaping) goes on in parallel: MailClient needs it before anything else is useful, and text areas need its shaping first (DesktopApp's review).
1. **MUI-059, then MUI-058** (DesktopApp's review), the compose window and the message view: core and JSON with the text renderers, then `manyui-raster` with goldens, then `manyui-desktop` (IME, AccessKit), then `web`.
2. **MUI-061 and MUI-062**, the mail list: commands, shortcuts and menus; states.
3. **MUI-060**, macOS and Windows, tested on hosted CI runners (PF-03, question 8).
4. **MUI-063, MUI-064 and MUI-065**: system fonts with a lazy `fontdb` scan (FF-07), GPU presentation after measurement on the reference machine (GP-06), windows and drops (with the Wayland data device, MW-10a).
5. The studies of §2.9, each as its own design note, numbered only once accepted.

| | core, JSON | `manyui-cli` | `manyui-tui`, `webterminal` | `manyui-raster` (KMS) | `manyui-desktop` | `web` |
|---|---|---|---|---|---|---|
| MUI-058 Image | widget, thumbnails, limits, pixel windowing, untrusted mark | `[image: alt]`; a thumbnail's cell text | `[image: alt]`; a thumbnail's cell text | scaled drawing, thumbnails, fallback box, `ImageNeed` | AccessKit image | canvas from RGBA, binary pixel channel |
| MUI-059 Text area | widget, LF rule, marks, inserts | value lines, marks listed | editing, status line for marks | wrapping, scrolling, underlines | IME, text runs, marks | editing (ClusterConsole's MUI-048 choice) |
| MUI-060 macOS, Windows | none | none | none | none (goldens shared) | platforms, keys, quarter scales | none |
| MUI-061 Commands | marks, shortcuts, intent, check | command line syntax | command overlay | menu overlay | menu, shortcuts | menu, shortcuts |
| MUI-062 States | marks, checks, offline | text or warning line | text or warning line | text in area | busy, description | `aria-busy`, text |
| MUI-063 System fonts | none | none | none | font provider interface; never on KMS | `fontdb` provider | none (the browser's) |
| MUI-064 GPU | none | none | none | none | optional `wgpu` present | none |
| MUI-065 Windows, drop | unique screen IDs across windows | none | none | none | windows, close request, drops (Wayland data device) | `File` drop to `onFileDrop` |

## 4. Questions for review

1. **The owner:** are popups, tooltips and modals covered as read in §2 (menus by MUI-061, a modal as a screen or a window, tooltips only repeating visible text)? Is dragging items within the app (a message onto a folder) needed, or does a "Move to" command (MUI-061) suffice? *Answered by MailClient's review: covered; "Move to" replaces dragging within the app; drag out stays (W) later (MW-17); resizable panes and a calendar grid are noted in §2.9.6.* *The owner agrees (2026-12-25).*
2. **Installer, DesktopApp:** image limits: 16 Mpx an image with each side at most 16,384 (MailClient's review, replacing 4096 px a side), 64 MiB an image (DesktopApp's review, so that IM-02 and IM-03 agree), 64 MiB of pixels present and 1024 images a document, with pixel windowing (IM-15 to IM-18). **ClusterConsole:** pixels inline as base64 in `manyui-document/1`, or beside the document through a binary call of the component? *Installer's answer: no objection; it uses neither images nor text areas.* *ClusterConsole's answer: a binary channel beside the document on the web, base64 kept for thumbnails and as the portable form, and a web budget of about 16 MiB (IM-26 to IM-29).*
3. **Installer:** may images and text areas, which can make a document of tens of MiB, stay in `Document`, which is `Clone` and compared, with `Arc` sharing (IM-04)? Partly answered by pixel windowing: only the pixels present count (IM-03). *DesktopApp's review: a clone is one reference count per image; hosts reuse the `Arc` of unchanged images; the cache is keyed on the pointer and the target size (IM-04, IM-23); base64 adds a third.* *Installer's answer: accepted, with `Arc` sharing, equality by pointer first, `Debug` without bytes and CR-01, on the condition of CR-07.*
4. **Installer, DesktopApp:** text area limits (262,144 scalar values, 1 MiB, 65,536 lines) with one revision per edit (MUI-048): is re-sending a 1 MiB value per key acceptable in process, or should a long value be windowed like a collection? *MailClient's review: TA-54 becomes (M), TA-56 (S) is added, and a local echo is an option under study (§2.9.5).* *DesktopApp's review: re-sending is fine in process, reshaping is not; TA-54 names the method; no windowing on the desktop at these limits.* *Installer's answer: no objection; re-sending is fine in process, and a host behind a socket keeps its areas small (TA-12).*
5. **Installer, KmsConsole:** in the TUI, OK from a text area only by leaving it with Tab, since terminals cannot report Primary+Enter? *Answered by Installer: yes; Escape stays Back and Ctrl+C is never trapped or held (TA-23).*
6. **DesktopApp:** does AccessKit carry a spelling or grammar state per text run, or only per node (`invalid`)? If only per node, split the text runs at mark boundaries? *Answered: per run, by splitting the runs (TA-44); not exported to AT-SPI by `accesskit_atspi_common` 0.21.2, so text is the guaranteed path (TA-46).*
7. **DesktopApp, KmsConsole:** fractional scale factors in `manyui-raster`, or the next integer scale scaled down by the platform? *DesktopApp's answer: quarter steps, which `manyui-raster` already has (PF-08).* *Answered by KmsConsole: quarter steps hold on KMS, at the mode's native size; `for_display` keeps its buckets and never rounds; 7 quarters are for the desktop only (PF-08a).*
8. **The owner:** acknowledge Xcode and the Windows SDK as build tools outside MUI-054, as Bun was. Which machines run the macOS and Windows tests? *The owner's answer (2026-12-25): accepted as build tools, never shipped; the tests run on hosted macOS and Windows CI runners of the code forge, which are the machines PF-03 names.*
9. **Installer:** `ItemCommand` and `CommandIntent`, to avoid the existing `ItemAction`? *Answered: yes.*
10. **Installer:** which key opens the command overlay in the TUI, and may a printable fallback open it, given MUI-022? Bare-letter shortcuts are now (S) under IA-14 (MailClient's review): do you accept the MUI-022 amendment they need, with `s` and `S` reserved on table screens and the printable scroll fallbacks reserved? Should type-ahead in lists, if it ever comes, take precedence over them? *Answered: Shift+F10 and the Menu key only (IA-21); the amendment is accepted under six conditions (IA-13); type-ahead and bare letters are exclusive per screen (IA-13a).*
11. **Installer:** the line-mode syntax for a command on a numbered row. *Answered: two steps, the row then a numbered list of its commands with 0 for back (IA-22).*
12. **Installer, DesktopApp:** system fallback off by default where missing glyphs are refused (FF-06)? *Answered by DesktopApp and Installer: yes (FF-06, now M).*
13. **DesktopApp:** where `wgpu`'s present returns no result, is "present returned" the right point for `presented`, as `Ok` from `softbuffer` is today? *Answered: yes, with Fifo, a frame latency of 1, and no present of a lost or outdated surface (GP-04).*
14. **DesktopApp:** `winit` does not report dropped files on Wayland at the version pinned, to be confirmed. If so, `manyui-desktop` handles the Wayland data device itself, as it does `tablet-v2`. **ClusterConsole:** `File` objects passed to the host for a drop on the web? *DesktopApp's answer: confirmed for 0.30.13; plan in MW-10a, batching in MW-10b, position optional.* *ClusterConsole's answer: yes, `File` objects to `onFileDrop`, never read (MW-16).*
15. **The owner:** which machine, with a real GPU and a Wayland session, is the reference for MUI-064's measurement (GP-06)? It is named here by its role. *The owner's answer (2026-12-25): the development machine.*

## 5. Draft amendment: MailClient's compose window (2026-12-31)

Status: **approved draft (the owner, 2026-12-31)**, reviewed and approved by Installer, not implemented. The owner answered yes to every question of §5.5, as recommended. Installer's reviews (2026-12-31) are folded in: Installer agrees with the design (two stages, the height as a renderer rule, `with_focus_shortcut`) and, asked again, with `ShortcutKey::Enter` (MK-07c); its corrections are marked "Installer's review, 2026-12-31". Requirements TA-23a, TA-58 to TA-64, IA-18 to IA-18h and MK-07c; TA-23 and IA-11 amended (§5.4); an exception to LR-20 ([layout regions](layout-regions.md)). The requirements above in §2 stand as amended by this section.

MailClient, adopting ManyUI-rs, asked (2026-12-31) for three things, which the owner wants met in ManyUI-rs rather than worked around in the application: a multiline field to write a reply, a key that focuses a field (Primary+F to the search entry), and Primary+Enter to send. Each is partly covered by an approved draft: MUI-059 (§2.2), MUI-061 (§2.4) and MUI-068 ([modified keys](modified-keys-menu.md)). This section scopes a first stage of MUI-059, makes its height precise, adds focus shortcuts to MUI-061 and settles Primary+Enter.

### 5.1 MUI-059 in two stages

MailClient's first step needs neither a selection nor spelling marks. They are the larger part of MUI-059's work in every renderer: a pointer drag and Shift moves composing with relative edits (TA-24), the history's edits (TA-25), and marks drawn in three forms with text runs split for AccessKit (TA-41 to TA-47). A text area without them lets MailClient drop its workaround now.

- **TA-58 (M).** MUI-059 shall be delivered in two stages. Stage 1 shall implement the requirements marked stage 1 below in core and JSON, `manyui-cli`, `manyui-tui` (and `webterminal` through it), `manyui-raster` and `manyui-desktop`; `web` comes later, with TA-57. The requirements deferred to stage 2 shall stay **M** for MUI-059 as a whole: MUI-059 is implemented only once stage 2 is, and its line in the specification says "stage 1" until then. **Decision for the owner** (§5.5, question 1).

| | Stage 1 | Stage 2 |
|---|---|---|
| Model | TA-01 to TA-04 | |
| Line breaks and limits | TA-10, TA-10a, TA-11, TA-12, TA-13 | |
| Caret and keys | TA-20, TA-21, TA-22, TA-23 as amended and TA-23a (§5.4), TA-60 | TA-24 selection, with a text entry's opt-in selection; TA-25 undo and redo |
| Clipboard | TA-30; TA-31's copy of the whole value | TA-31's copy of a selection, and Primary+X |
| Marks | the `marks` field, checked by the core (TA-40), refused by renderers (TA-59) | TA-41 to TA-47 |
| Renderers | TA-50 to TA-56, without what draws marks or a selection; TA-61 to TA-64 | TA-43's list of marks; TA-57 with `web` |

- **TA-59 (M).** Stage 1 shall fix the type and JSON of MUI-059, so that stage 2 breaks no host's struct literal and no document. `Widget::TextArea` shall keep `marks`, and `manyui-core` shall check them as TA-40 says; until stage 2, a renderer shall refuse a text area whose `marks` is not empty with CR-02's explicit error, never drawing it without its marks. The selection's anchor (TA-24) shall be in the type from stage 1, `anchor: u32`, equal to `caret` when nothing is selected: until stage 2, `manyui-core` shall refuse an `anchor` other than `caret` (`AreaProblem::Selection`, `area.selection`), and JSON shall write `anchor` only when it differs from `caret`. `value` shall take the type TA-56 chooses (`Arc<str>`) from stage 1 too; `Arc` is available on `riscv32imafc` (`target_has_atomic = "ptr"`), so the no-std target keeps the same type. Freezing `anchor` and `Arc<str>` from stage 1: yes to both (Installer's review, 2026-12-31, §5.5, question 5).
  - **The edits too** (Installer's review, 2026-12-31). `TextEdit` and `CaretMove` are exhaustive on purpose, so that a host's `match` sees every edit; stage 2's variants added then would break every host's `match`. Stage 1 shall therefore add them now: `TextEdit::Undo` and `TextEdit::Redo` (TA-25), and the extending moves of TA-24 in `CaretMove` (the relative ones of Shift with a caret key, an absolute one for a pointer drag and for Shift with Up, Down and the visual line ends, revision-bound like `To(n)`, and select all; the names are the implementation's), with their names in the `entry` event of `manyui-intent/1`. Until stage 2, `check_entry_intent` shall refuse them, in a text area as in a text entry, with an explicit error, and no stage 1 renderer sends them (TA-60), so that no host acts on one before stage 2. This is chosen over adding them in stage 2: breaking changes are accepted before the first release, and this avoids a second break.
  - **The function hosts call** (Installer's review, 2026-12-31). `TextEdit::apply(value, caret, max_length)` has no anchor and cuts at `MAX_ENTRY_BYTES` (4096), so it cannot serve a text area. Stage 1 shall give text areas their own function, which takes and returns the anchor from the start (for example `TextEdit::apply_area(value, caret, anchor, max_length, max_lines)`, the name being the implementation's), so that stage 2 does not break that call. On `Undo`, `Redo` and the extending moves, both functions shall do nothing and return the value, caret and anchor unchanged, since the history and the selection are the host's.
  - **A text entry's selection** (Installer's review, 2026-12-31). The opt-in selection of a `TextEntry` (TA-24) shall be a document mark by widget ID, carrying the entry's anchor (for example `Document::with_entry_selection(widget, anchor)`, a top-level JSON object absent when empty, CR-07), never a new field of `TextEntry`, so that stage 2 breaks no `TextEntry` literal.
  - **A selection not drawn** (Installer's review, 2026-12-31). Once the stage 2 core accepts `anchor != caret`, a renderer that cannot yet draw a selection shall refuse the frame with CR-02's explicit error, as for `marks`, never drawing the area without its selection.
- **TA-60 (M).** In stage 1, the keys of the deferred features shall give nothing and stay reserved (IA-11, MK-10, MK-18), so that stage 2 moves no key: Shift with a caret key, Primary+A, Primary+Z, Primary+Y, Primary+Shift+Z, and Primary+X (TA-31 already makes it do nothing without a selection). A pointer press shall set the caret only (`Caret(To(n))`, revision-bound), and a drag does no more than its press.

**Per renderer, stage 1.**
- **Core and JSON:** the widget, the LF rule and the insert checks (TA-10 to TA-13), the limits and their codes (CR-05), the mark and anchor checks (TA-40, TA-59), `check_entry_intent` naming a text area and refusing stage 2's edits (TA-59), the `text_area` type with `anchor` when it differs from `caret`. A document without a text area keeps every byte (CR-01, CR-07).
- **`manyui-cli`:** TA-50: the label, the value's lines indented under it, the error as a `Warning`. Line mode cannot edit. With no marks in stage 1, TA-43 lists nothing.
- **`manyui-tui`:** TA-51's editing, wrapping and real cursor; TA-21 from its own wrapping; Enter a line break, Tab leaving the area (TA-22); OK by Tab, as TA-23 says for the TUI (§5.4); the height and scrolling of TA-61 and TA-62. Ctrl+C stays Interrupt (SC-07), so TA-31's copy is not on Ctrl+C there; a paste arrives as the terminal's bracketed paste, normalised and split as TA-11 and TA-13 say.
- **`manyui-raster`:** TA-52's wrapping, scrolling, caret and focus ring, TA-54's reshaping of changed lines only, TA-61's height, TA-64's full view, and goldens. KMS draws no text area for now (TA-10a), so stage 1 is for the desktop platform, with goldens shared.
- **`manyui-desktop`:** input methods (TA-53); an AccessKit `MultilineTextInput` with its value and caret; TA-30 and TA-31 on Primary+V and Primary+C through the platform's clipboard; Primary+Enter as OK (TA-23, **M**, §5.4). TA-44's text runs split at marks wait for stage 2.
- **`manyui-kms`:** no text area (TA-10a), but Primary+Enter in a text entry (TA-23a, **S**, §5.4), as a new `Key` distinct from `Key::Enter` (Installer's review, 2026-12-31).
- **`web`:** later, stage 1's requirements with TA-57, on ClusterConsole's MUI-048 web stage.

### 5.2 Height

TA-52 says that `manyui-raster` chooses the box's height from the space available, at least three lines, and scrolls to keep the caret visible with one line of margin. Neither MUI-059 nor MUI-070 (layout regions) says which space that is, and nothing says it for `manyui-tui`. MailClient's reply body should take the rest of its region, as a mail client's compose window does.

- **TA-61 (M).** When a renderer lays out the region (MUI-070) that holds a text area, or the body of a document without regions, it shall give the text area the height left once every other widget of that region or body has its own height: at least three lines, or `max_lines` lines when that is under three, and never more than `max_lines` lines. Two or more text areas in one region or body share the height left equally. When the region or body cannot hold its other widgets and three lines of the area, the area keeps three lines and the region or body scrolls, or pages in `manyui-tui` (MUI-021), as today. The footer holds no text area (TA-04) and is not counted. Line mode has no height: it prints every line of the value (TA-50).
  - **Precisely** (Installer's review, 2026-12-31; the goldens need one rule):
    - A line of this requirement is a visual row: a row of the area's wrapped text at its width, in the renderer's line height (a cell row in `manyui-tui`). `max_lines` bounds the value's logical lines (TA-12) and, here, the area's height in rows; a value with more wrapped rows than its height scrolls (TA-62).
    - The label and the error are outside the area's rows: they count among the heights of the region's other widgets, never in the three rows of the minimum or the `max_lines` rows of the maximum.
    - An area's height is a whole number of rows. Areas that share the height left first get an equal share in whole rows; an area capped by `max_lines` keeps its cap, and the rows it leaves are shared the same way among the others. When the rows do not divide equally, the odd rows go one each to the areas in document order, the first first. What is left under one row stays empty below the last widget of the region or body.
- **TA-62 (M).** Every renderer that edits a text area shall scroll it vertically to keep the caret's line in view, with one line of margin where the area is more than three lines high: TA-52's rule, made a rule of `manyui-tui` too. The scroll position shall be renderer state, like a split's position (LR-26): nothing reaches the host, and a new revision keeps the position unless the caret would leave the view.
- **TA-63 (M).** The height shall stay a renderer rule. A document shall carry no height, no count of lines to show and no weight for a text area. This does not conflict with "no layout in documents": the document says nothing new, and each renderer decides from its own room, as it arranges regions (LR-01). The one bound a document gives is `max_lines`, a limit of content that already exists (TA-12). Should a host need a short area in a large form, the smallest acceptable addition would be a semantic size, such as short or fill, which text renderers ignore; it is not proposed here (§5.5, question 2).
- **TA-64 (M).** When a document is marked full-view (MUI-072, [full view](full-view.md)), every renderer shall draw each text area with its whole value, every wrapped row of it, or refuse the frame: FV-06 forbids scrolling a marked document, and TA-61 and TA-62 would otherwise scroll the area inside itself, hiding lines while the page does not scroll. There, each area's minimum is the rows of its whole value, and only the rows left after those minimums are shared as TA-61 says, so that a frame that fits is never refused by an equal share (for example, 20 rows left, areas of 15 and 3 rows: both fit); `max_lines` no longer caps the height, and TA-62 does not scroll (Installer's review, 2026-12-31). The refusal is the renderer's existing too-small error, which names no content (MUI-010, FV-06): `RenderError::ContentDoesNotFit` in `manyui-tui` (FV-07), `DrawError::TooSmall` in `manyui-raster` before any pixel changes (FV-09), checked again on every resize or change of scale; while it is refused, only Cancel is forwarded. Line mode already prints the whole value (TA-50, FV-08). Installer relies on this mark for its erase confirmation (Installer's review, 2026-12-31).

### 5.3 MUI-061: focus shortcuts

Today `with_shortcut` binds a key only to a choice marked as an action (IA-10, MK-02), and `Surface::show_focused` focuses only a choice. MailClient reaches Primary+F with an extra button and `Surface::access_action("widget:search", AccessAction::Focus)`: an action the screen does not need, a round trip through the host, and a call that exists on the desktop only. MUI-068 lists Primary+F as search among FileManager's shortcuts (§7a) with no way to bind it to a field.

```rust
// A document mark by widget ID, absent when empty (CR-07):
Document::with_focus_shortcut(widget: &str, shortcut: Shortcut) -> Result<Self, DocumentError>
Document::focus_shortcut(widget: &str) -> Option<Shortcut>
Document::focus_shortcuts() -> &[(String, Shortcut)]
```

- **IA-18 (M).** A host shall be able to give a shortcut to a `TextEntry`, `TextArea`, `Tree`, `Table` or `Tiles` of the body, as a document mark by widget ID, so that pressing it moves the focus to that widget. A widget has at most one focus shortcut. The method, `Document::with_focus_shortcut(widget, Shortcut)`, has the shape of `with_shortcut`, which is unchanged with its JSON `shortcuts` by choice ID, so that a widget ID is never read as a choice ID and CR-01 holds.
- **IA-18a (M).** `manyui-core` shall refuse (`DocumentError::InvalidShortcut`, `ShortcutProblem::Target`, `shortcut.target`): an ID that names no widget of the document; a widget of another kind (text, image, separator, drawing, instrument, secret entry, the choices); a widget of the footer; and a widget that already has a focus shortcut. Every check of a shortcut shall apply as for actions: IA-11 and MK-10 (`shortcut.reserved`), MK-07 and MK-08 (`shortcut.key`, `shortcut.case`), IA-12 across the screen's actions, item commands, standard commands and focus shortcuts (`shortcut.duplicate`), MK-04 in a private view and MK-05 with a `SecretEntry` (`shortcut.secret-entry`).
- **IA-18b (M).** A focus shortcut shall be a key that acts while a text entry or text area has the focus, as the core's `acts_in_entry` decides it (IA-14, MK-17), so that it acts from the field it leaves and needs no bare-letter rule (IA-13). The core shall refuse another key (`ShortcutProblem::FocusKey`, `shortcut.focus-key`) by calling `acts_in_entry` itself, so that the two rules cannot drift: today a key with Primary or Alt, or a function key alone; Shift+F5, which `acts_in_entry` gives to the entry, is refused (Installer's review, 2026-12-31).
- **IA-18c (M).** When a focus shortcut is pressed, the renderer shall move its focus to the widget as Tab reaching it does, and shall give no intent of its own: it does not answer the screen, activates nothing, and gives only the select that the focus reaching a row already gives (MUI-029, LR-22). The move is renderer-local and revision-bound like a pointer's focus: computed against the document of the presented frame (MUI-029), never a newer one. When that frame does not show the widget whole (scrolled away, or in a collapsed region), the renderer shall reveal it (LR-20); so it shall when the widget already has the focus but is scrolled out of view, rather than doing nothing (Installer's review, 2026-12-31). A key that would act on the widget acts on nothing until a frame has shown it whole, with one exception (Installer's review, 2026-12-31): when the widget is a text entry or text area that the person's own move reached (a focus shortcut, Tab, Shift+Tab or F6), a relative edit to it (`Insert`, `Backspace`, `Delete`, and MUI-048's relative caret moves) is always sent, in key order, since it is relative and commits nothing, and the reveal follows. A caret move the renderer computes from its own layout (TA-21: Up, Down and a text area's visual line ends, sent as `Caret(To(n))`) still waits for a frame that shows the area. LR-20 gains the matching exception. On a disabled widget the key does nothing, and so it does on the widget that already has the focus and is shown. While a row menu is open, the menu takes every key (CM-09, CM-17), so a focus shortcut does nothing (Installer's review, 2026-12-31).
  - **A defect today** (Installer's review, 2026-12-31). On `manyui-raster`, a move to an entry followed by `y` with no frame in between sends `Insert("y")` on a screen without regions, but loses `y` silently on a screen with regions, although the entry was already on screen (at 1280 × 800 and 800 × 600). That loss is a defect for the implementation to fix under this rule, with a test on each.
- **IA-18d (M).** MK-03 shall apply: only on the presented frame, never on auto-repeat or a key of an input method's composition, Interrupt never held. While edits are in flight, the move itself is not held, as Tab's is not (MUI-048 §4 holds a focus move only when it is an intent), so that the characters typed after it go to the widget it reached, in key order (IA-18c); the select it may give is an intent and is held. This is MK-03's reading Installer wants (Installer's review, 2026-12-31, §5.5, question 5), with these precisions:
  - The held select is not a stored key. MUI-048 §4 has one held slot, and a stored select would compete with a held Enter. When the hold ends, the renderer gives the select of the row focused then, once that row has been drawn, once only, and not when the host's `focused` already names it, as the core's `reached` does for a row a `Need` reached (MUI-026, MUI-027).
  - A focus shortcut is a focus move by the person, and so it drops a held key (MUI-048 §4): a held Enter would otherwise follow the focus and come out as `Activate`, or as the `Select` of a choice such as an erase. That every focus move by the person drops a held key is a fix Installer asked for, being written in the `enter-needs-ok` work.
  - MK-12a: without a keyboard protocol, `manyui-tui` gives at most one shortcut outcome per revision. A focus move is idempotent, so it neither uses up that guard nor is blocked by it (Installer's review, 2026-12-31).
- **IA-18e (M).** Focus shortcuts shall be part of the core's one binding rule (MK-16a): `ShortcutBindings` gains them, for the whole screen, and they act in a text entry or text area like an action's key that acts there (MK-16, MK-17), so that `manyui-tui`, `manyui-raster` and `manyui-desktop` cannot disagree. Where no command acts (MK-06, as the core's `commands_act` decides it, so that the two cannot drift), a focus shortcut is not bound either, and its hint is hidden (IA-18f) (Installer's review, 2026-12-31).
- **IA-18f (M).** MK-12 shall apply: a renderer that cannot receive the key, or does not bind it (IA-18e, MK-06), shows no hint (IA-16) and never decodes it from an ambiguous input. The widget stays reachable without it, by Tab, and by F6 across regions (LR-18). Primary+F is received by `manyui-tui` without a keyboard protocol (MK-13).
- **IA-18g (M).** Renderers shall show a receivable focus shortcut beside the widget's label, in the platform's form with modifier names from `Labels` (IA-17, MK-19): « Search (Ctrl+F) », « Search (⌘F) ». Line mode, which has no focus, does not show it.
- **IA-18h (M).** `manyui-desktop` shall set AccessKit's `keyboard_shortcut` on the target widget's node, in the platform's form (MK-21), and `web` shall set `aria-keyshortcuts` on its element. Until the atspi-probe shows that the shortcut reaches Orca, MK-22's description applies to the widget ("Search, Ctrl+F").

**JSON.** A top-level `focus_shortcuts` object by widget ID, `{"search": {"key": "f", "primary": true}}`, absent when empty. An older decoder refuses a document that has it (`deny_unknown_fields`).

**Alternatives.** Widening `with_shortcut` to widgets would put choice IDs and widget IDs in one map; `Surface::access_action` stays desktop-only and goes through the host; a host-side focus intent would cost a revision per key. None is proposed.

### 5.4 Primary+Enter

TA-23 (S) already says that Primary+Enter is the screen's OK (MUI-052) while a text area has the focus, on the desktop and the web. With `with_ok()`, that covers "send" without a new key: Send is whatever OK answers with. What OK answers with is the rule of the MUI-052 amendment of 2026-12-31 (`enter-needs-ok`, [text entry](text-entry.md) §5, **Enter in a field**), confirmed by the owner on 2026-12-31 and merged. This draft refers to that rule and does not restate it, so that the two cannot drift (Installer's review, 2026-12-31). The owner amended that rule on 2027-01-01 (KG-08e): a cursor nobody chose is not a KG-08d move when nothing answered before the revision, so Primary+Enter takes the first choice a revision enabled at once, as OK and Enter in a field do, and shows a new first choice first when another choice answered before; TA-23 and TA-23a follow it unchanged.

- **TA-23 (amended).** While a text area has the focus, Primary+Enter shall be the same act as OK (MUI-052), as the MUI-052 amendment of 2026-12-31 (`enter-needs-ok`) defines OK and Enter in a field, with every guard that amendment gives them, and follows that rule, as the owner settled it (2026-12-31); it never inserts a line break, and never acts while an input method composes (TA-53) (Installer's review, 2026-12-31). It shall be **M** in `manyui-raster` and `manyui-desktop`, and in `web` once it draws text areas. In `manyui-tui` it is not received without a keyboard protocol (MK-12): a terminal sends Ctrl+Enter as Enter or as a line feed, which the area takes as a line break, never as OK, so OK is reached by leaving the area with Tab (**M**, as before); with the kitty protocol (MK-15), `manyui-tui` could (**C**) receive it as OK. Escape stays Back, and Ctrl+C is never trapped or held.
- **TA-23a (M).** While a text entry has the focus on a screen marked OK, Primary+Enter shall do what Enter does there, so that one key sends from the subject field as from the message body. Elsewhere it does nothing. The guards of TA-23 apply; in `manyui-tui`, where it arrives as Enter, it is Enter. In a document that also holds a `SecretEntry`, MK-06 lets no modified key but Interrupt be decoded, so Primary+Enter does nothing there (Installer's review, 2026-12-31). **(S)** `manyui-kms`, which draws ordinary text entries, should decode Primary+Enter (Ctrl+Enter) from xkb's modifiers, so that TA-23a holds on KMS as on the desktop. It is S, not M: Enter already answers in an entry there, KMS draws no text area, and no KMS product needs it today. Today `manyui-kms` gives nothing for Ctrl+Enter (`press` takes Ctrl first and keeps letters only), so it needs a new `Key`, distinct from `Key::Enter`, so that a host that does not know it drops it, and Ctrl+Enter keeps doing nothing on secret and confirmation screens (Installer's review, 2026-12-31).

**MailClient's case (2026-12-31): a new message.** A compose screen with entries To, Cc and Subject and one text area. If it is marked OK so that Primary+Enter sends (TA-23), Enter alone in Subject is the same act as OK (MUI-052 amendment, `text-entry.md` §5) and sends the mail by mistake. TA-23 and TA-23a therefore serve a screen whose only field is a text area (a short reply), not a compose screen with entries. No rule of this draft prevents that send, so a compose screen shall not be marked OK.

**`ShortcutKey::Enter`, MK-07c (M for the desktop; decided by the owner, 2026-12-31; Installer agrees, 2026-12-31).** `Enter` accepted by the core only with `primary` and no other modifier, and only on an action (IA-10), so that Send is an action drawn as a button, with no `with_ok()`. Then:
- **MK-07c-1 (M).** Primary+Enter shall act from anywhere on the screen, a text entry and a text area included (MK-17: it has Primary), and Enter alone shall keep its own meaning there: a line break in a text area (TA-22), nothing in a text entry on a screen not marked OK.
- **MK-07c-2 (M).** The core shall refuse Primary+Enter as a shortcut on a screen marked OK (`shortcut.reserved`), so that one key never has two meanings; IA-11 is amended to free Primary+Enter for this. The refusal shall not depend on the order of the builders: `with_shortcut` returns a `Result` but `with_ok()` returns `Self` and cannot refuse, so `with_ok().with_shortcut(..)` would be refused while `with_shortcut(..).with_ok()` would build a screen where one key has two meanings. `with_ok()` stays infallible. Instead `with_shortcut` refuses Primary+Enter on a screen already marked OK; the core's single binding rule (`ShortcutBindings`, `route_shortcut`) never binds Primary+Enter on a screen marked OK, so that OK wins whatever the order; and the JSON decoder refuses the pair whatever the order of its keys. One test for each order (Installer's review, 2026-12-31).
- **MK-07c-3 (M).** MK-03 and MK-05 shall apply unchanged: on the presented frame only, never on auto-repeat or composition, held while edits are in flight, and no shortcut at all with a `SecretEntry`.
- **MK-07c-4 (M).** `manyui-tui` receives it only with the kitty protocol and hides its hint otherwise (MK-12, MK-15); the person reaches Send by Tab, as for any action. `manyui-desktop` decodes it (Cmd+Enter on macOS, PF-05); `manyui-kms` should (S), as a new `Key` distinct from `Key::Enter`; `web` and `webterminal` call `preventDefault` only where it is bound. Since Enter has special treatment in the kitty protocol, it shall be tested on real terminals that Ctrl+Enter arrives as its own key in the mode MK-15 pushes; where it does not, MK-12's hidden hint already covers it (Installer's review, 2026-12-31).
- **MK-07c-5 (M).** "Only on an action" shall cover every other kind of shortcut: the core shall refuse Primary+Enter as a focus shortcut (IA-18b accepts whatever `acts_in_entry` accepts, and Primary+Enter has Primary), on an item command and as a standard command (`shortcut.key`) (Installer's review, 2026-12-31).
- **MK-07c-6 (M).** A bound Primary+Enter that gives nothing, because its action is disabled (Send disabled), shall stay consumed: it never becomes a line break in a text area, nor Enter in a text entry (Installer's review, 2026-12-31).
- **MK-07c-7 (M).** `Labels` shall gain a name for the key, "Enter", used in its hint and shown as ⌘↩ or similar on macOS (Installer's review, 2026-12-31).
- **Hosts.** A host shall never put Primary+Enter on a delete, power or drain action, the same rule as for `with_ok()`: the key acts from every field, and people press it by habit (Installer's review, 2026-12-31).
- Cost: a new key in every decoder and IA-11's change. `ShortcutKey` is `#[non_exhaustive]`, so the new variant breaks no host's `match` (Installer's review, 2026-12-31). TA-23 and TA-23a are kept for screens marked OK. Before MailClient's case, this was "not proposed" (Installer agreed); asked again, Installer agrees with MK-07c and with its refusal on a screen marked OK (2026-12-31).

### 5.5 Questions

**For the owner**

1. ~~**Stage 1 deferral.** May MUI-059 ship stage 1 without selection (TA-24), undo and redo (TA-25) and marks (TA-41 to TA-47), these staying **M** for MUI-059, which is not implemented until stage 2 (TA-58)?~~ Answered by the owner (2026-12-31): yes, as recommended, with the type, the edits and JSON fixed in stage 1 (TA-59) and the deferred keys giving nothing (TA-60). Installer agrees (2026-12-31).
2. ~~**Height.** Is a renderer rule, with no document field, right: the area takes the height left in its region or the body, at least three lines, at most `max_lines`, scrolled to keep the caret in view, the whole value on a full-view screen (TA-61 to TA-64)?~~ Answered by the owner (2026-12-31): yes, as recommended; a semantic size (short or fill) only if a host asks for a short area later. Installer agrees (2026-12-31).
3. ~~**Focus shortcut API.** `Document::with_focus_shortcut(widget, Shortcut)` beside `with_shortcut`, JSON `focus_shortcuts`, on a text entry, text area, tree, table or tiles of the body, with a key that acts in an entry only (`acts_in_entry`, IA-18 to IA-18h)?~~ Answered by the owner (2026-12-31): yes, as recommended. Installer agrees (2026-12-31).
4. ~~**Primary+Enter.** TA-23 promoted to **M** on the desktop and TA-23a for screens marked OK, **and** MK-07c, `ShortcutKey::Enter` with Primary only, on an action? MailClient's case (§5.4): on a compose screen with To, Cc and Subject, marking OK would make Enter in Subject send the mail, so Send must be an action with its own Primary+Enter.~~ Answered by the owner (2026-12-31): yes to both, as recommended: TA-23 and TA-23a for screens marked OK, and MK-07c, refused by the core on a screen marked OK. Installer agrees (2026-12-31): to TA-23 and TA-23a, and, asked again, to MK-07c and its refusal on a screen marked OK.

**For Installer**

5. ~~TA-59: `anchor` and the shared value fixed in the type from stage 1; IA-18d: a focus shortcut's move not held while edits are in flight, its select held. Is that MK-03's reading you want?~~ Answered by Installer (2026-12-31): yes to `anchor` and `Arc<str>` from stage 1 (`Arc` is available on `riscv32imafc`); stage 2's edits added now and refused until then, and a text entry's selection as a document mark (TA-59); yes to MK-03's reading, the held select given at release and not stored, and a typed edit sent to the entry reached (IA-18c, IA-18d).

**History**

1. **Draft** (2026-12-31): TA-58 to TA-63, TA-23 amended with TA-23a, IA-18 to IA-18h, at MailClient's request.
2. **Installer's review** (2026-12-31): agrees with the design. Question 5 answered. TA-59: stage 2's edits added now and refused until then, a text entry's selection as a document mark, a selection not drawn refused. TA-23 and §5.4 refer to the MUI-052 amendment of 2026-12-31 instead of restating it; TA-23a does nothing with a `SecretEntry`, and `manyui-kms` should decode it (S). TA-61 made precise; TA-64 for full-view documents. IA-18b defined by `acts_in_entry`; IA-18c sends an edit to an entry or area the person's move reached, with the matching exception to LR-20, reveals a focused widget scrolled away, and does nothing under a row menu; IA-18d's held select given at release, the held key dropped, MK-12a; IA-18e and IA-18f with MK-06.
3. **Installer's last check** (2026-12-31): approved, for the owner. TA-58's stage table names TA-64; TA-64 shares only the rows left after each area's whole value; Primary+Enter on KMS is S, as a new `Key`; IA-18e refers to `commands_act`; TA-59 adds the text area's own apply function, with the anchor, and says that `Undo`, `Redo` and the extending moves change nothing there.
4. **Installer's review of MK-07c** (2026-12-31): agrees with MK-07c and with its refusal on a screen marked OK. MK-07c-2 refuses the pair whatever the order of the builders and of the JSON keys, `with_ok()` staying infallible; MK-07c-4 asks for a test on real terminals under the kitty protocol; MK-07c-5 refuses Primary+Enter as a focus shortcut, an item command and a standard command; MK-07c-6 keeps a bound key consumed when it gives nothing; MK-07c-7 names the key in `Labels`; hosts never put it on a delete, power or drain action.
5. **Approved draft** (the owner, 2026-12-31): the owner answered yes to questions 1 to 4, as recommended, MK-07c included. Not implemented.
