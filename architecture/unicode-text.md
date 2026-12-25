<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Unicode text in both directions (MUI-057)

Status: **draft** (the owner, 2026-12-25: "the core must support every kind of character, and right-to-left as well as left-to-right text"). Not approved, not implemented. It needs Installer's review, since it changes `manyui-core`, and the reviews of KmsConsole and DesktopApp (raster, desktop) and ClusterConsole (web).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

Today public text is limited in three ways:
- `manyui-core` accepts most characters, but `TextEntry` refuses right-to-left letters (`is_right_to_left`);
- `manyui-cli` and `manyui-tui` refuse a frame holding a control or a bidirectional formatting character, `web` refuses the document (`text.control`), and `manyui-raster` refuses right-to-left text and characters missing from its one font;
- nothing carries a text's direction or language.

So an Arabic or Hebrew vault, a mixed-direction file name, or a name in CJK or with an emoji cannot be shown everywhere. The refusals were a safe default (MUI-043). This requirement replaces them with correct drawing that is still safe.

## 2. Model (`manyui-core`, `manyui-json`)

- **UT-01 (M).** The core shall accept, in every public text field, every Unicode scalar value of every script: left-to-right and right-to-left letters, Arabic and European numbers, combining marks, wide and emoji characters, and the bidirectional formatting characters (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069).
- **UT-02 (M).** The core shall accept the C0 and C1 controls and U+2028 and U+2029 in public text. Every renderer shall draw them as the visible escape of `escape_untrusted` (such as `<U+0007>`), and shall never pass them on raw to a terminal, a DOM text node or a shaper.
- **UT-03 (M).** Where a document sets `dir` (`ltr` or `rtl`), the core shall carry it as the screen's base direction. When it is absent, it shall be `ltr`. A document without `dir` shall encode byte-identically.
- **UT-04 (S).** Where a document sets `lang` (a BCP 47 tag), the core shall carry it for shaping, hyphenation and speech. When it is absent, renderers shall use their own default.
- **UT-05 (M).** The direction of each text field shall be found by the first-strong rule of UAX #9 (P2, P3), within the field. When the field has no strong character, it shall take the screen's base direction.
- **UT-06 (M).** `TextEntry` shall accept right-to-left text, and `is_right_to_left` shall no longer refuse it. The caret stays a logical position on a grapheme-cluster boundary, counted in scalar values.

## 3. Isolation and safety

- **UT-10 (M).** Every renderer shall draw each text field as a bidirectional isolate: as if it were wrapped in FSI and PDI (UAX #9 X5c). No character of one field shall reorder another field, a label, a separator, a mark or the renderer's own text.
- **UT-11 (M).** When a field holds unbalanced embeddings, overrides or isolates, the renderer shall close them at the end of the field, as UAX #9 does at the end of an isolate.
- **UT-12 (M).** Untrusted text (MUI-043) shall keep its visible escape of every bidirectional formatting character and control, so that a reviewer sees them.
- **UT-13 (S).** Where a text names the object of a destructive or irreversible confirmation (MUI-007, MUI-031), the renderer shall show the bidirectional formatting characters it holds visibly as well, so that an override cannot disguise the object's name, such as a file named `txt.exe` shown as `exe.txt`.
- **UT-14 (M).** If a renderer cannot draw a character, then it shall draw a visible replacement (U+FFFD, or the console profile's transliteration, MUI-023). It shall never silently drop the character, and shall never refuse the whole frame for it.

## 4. Layout

- **UT-20 (S).** While the base direction is `rtl`, renderers shall mirror the layout: start and end swap (columns aligned `start` go right, tree indentation grows leftwards, a cut marker goes on the left), and so do the order of the footer's choices and the side of key hints.
- **UT-21 (M).** Renderers shall cut text only between grapheme clusters, measured in display columns or pixels, and the cut marker shall stand at the field's logical end.

## 5. Renderers

- **UT-30 `web` (M).** Each text element shall carry `dir="auto"`, or the field's direction, and be isolated (`<bdi>` or `unicode-bidi: isolate`). The root shall carry the document's `dir` and `lang`. The `text.control` refusal is replaced by UT-02 and UT-10.
- **UT-31 `manyui-tui`, `manyui-cli` (M).** They shall reorder each drawn line to visual order with UAX #9 (the `unicode-bidi` crate, MIT or Apache-2.0), because most terminals display in logical order. **(S)** A host option shall leave the ordering to a terminal that applies bidi itself.
- **UT-32 console profile (S).** On the Linux VT, where console fonts hold no Arabic or Hebrew glyphs, the profile shall show each run it cannot draw as one visible placeholder naming its script and length, such as `[Arabic, 12]`, and never as nothing.
- **UT-33 `manyui-raster` (M).** It shall shape text by script, with joining, ligatures, marks and right to left, using a permissive shaper (`rustybuzz` or `swash`). It shall fall back across embedded Noto fonts (Arabic, Hebrew; OFL-1.1, allowed by MUI-054). **(C)** CJK and colour emoji fonts, as an optional feature because of their size.
- **UT-34 `manyui-desktop` (M).** The accessibility tree shall carry each text's direction and language, and right-to-left text runs, through AccessKit.
- **UT-35 text entry (S).** Left and Right shall move the caret visually within a right-to-left run, as platform text fields do. Home and End shall go to the logical start and end.

## 6. Order and compatibility

1. **Core and JSON** (UT-01 to UT-06): `dir` and `lang` added, the right-to-left refusal of `TextEntry` removed, controls accepted. This is a minor version change while the crates are 0.x (SemVer).
2. **`web`** (UT-10 to UT-14, UT-30): the browser already applies UAX #9 and shaping, so this is the quickest renderer, and the one an adopter's notes panel needs.
3. **TUI and CLI** (UT-21, UT-31, UT-32), with golden tests in both directions at 80 × 24.
4. **Raster, KMS and desktop** (UT-33, UT-34): shaping and fallback fonts.
5. **Mirroring and visual caret movement** (UT-20, UT-35).

A document whose text is left to right and that holds no control encodes and draws as it does today, byte-identically in `manyui-cli` and `manyui-tui`.

## 7. Won't (this time)

- **W.** Vertical text.
- **W.** Per-character direction overrides set by the document: direction stays per field and per screen.
