<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Row icons, thumbnails and grid views (MUI-071, draft)

Status: **Draft, awaiting owner go and reviews (Installer, FileManager).** Not approved, not implemented. Requirements GV-01 to GV-40. DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`) are asked for their remarks too.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager, a file manager relayed by Installer, uses `manyui-core` with `manyui-tui`, and `gui-desktop`. It lists files in a table or a tree, and asks for:
1. an icon on each row that says what the entry is (a folder, an image, an archive);
2. thumbnails of images;
3. a grid (icon) view of a folder;
4. perhaps cascading (Miller) columns;
5. columns centred, or aligned on their numbers.

## 2. Already covered

Much of this exists or is drafted. This draft adds only what is missing.

| Need | Already there | Where |
|---|---|---|
| A thumbnail in a row's cell or on a tile | A host-decoded thumbnail mark, at most 128 × 128 pixels, whose cell text is the alt | MUI-058 (IM-08, IM-09) |
| Lazy loading of thumbnails | The box laid out at its size before the pixels; `ImageNeed` when it nears the viewport | MUI-058 (IM-15 to IM-18) |
| No decoding in a renderer | The host decodes, and checks the declared size first | MUI-058 (IM-10, IM-11) |
| Untrusted images | The MUI-043 mark, an escaped alt, a border | MUI-058 (IM-30, IM-31) |
| Loading, empty and error lists | Widget states | MUI-062 |
| Open, rename, delete on an item | Item commands, menus, shortcuts | MUI-061 |
| Long folders | Collection windows | MUI-026 |
| A treemap of a folder | `Tiles`, laid out by the host, with an equivalent | MUI-028, MUI-029, MUI-037 |
| A table shown differently on a phone | Tables as cards in the compact class | MUI-044 |
| Kind by colour | Tones, never the only cue | MUI-030 |

`Tiles` is not a grid view. It is a treemap: the host computes each tile's geometry from sizes (MUI-037), tiles nest in frames, and the widget must name a tree or table as its equivalent. A host could lay out a uniform grid as tiles, but it would have to lay it out again on every resize, a round trip per frame of a window being dragged wider, and arrow keys move only between tiles that share an edge (MUI-029), so a grid with gaps would trap them. §5 proposes a grid presentation of a `Table` instead.

## 3. Row icons

```rust
#[non_exhaustive]
enum Icon {
    Folder, File, Text, Image, Audio, Video, Archive, Code, Executable,
    Link, Home, Drive, Network, Trash, Unknown,
}

Document::with_icon(widget: &str, item: &str, Icon) // a held row of a tree or table, or a tile
```

**Model**
- **GV-01 (M).** A host shall be able to give an icon to a held row of a `Tree` or `Table`, or to a tile, as a document mark by widget and item, so that no row struct gains a field (MUI-046, CR-07). A mark naming an item not held or a widget of another kind shall be refused (`icon.item`). The icon belongs to the row and is drawn before the text of its first column.
- **GV-02 (M).** An icon shall be a name from the closed set above, never a path, a URL, a code point, a font name or image bytes. `manyui-document/1` writes it in kebab case (`"folder"`, `"executable"`) in a top-level `icons` object by widget, then item, absent when empty. An unknown name shall be refused (`icon.name`), so that an older renderer never guesses.
- **GV-03 (M).** Each icon shall have a word in `Labels` (`Labels::icon(Icon)`, `"folder"` in `Labels::english()`), which is its text equivalent for assistive technology. Where the kind matters to a decision, the host shall also say it in text (a Kind column, a status), since an icon, like a tone, is never the only cue (MUI-030).
- **GV-04 (M).** The set shall hold no sign of trust or state: no padlock, shield, tick, warning or error icon. Those are said by widget states (MUI-062), `Status` (MUI-046) and `Warning`, so that a file's kind can never pass for a verdict or for the renderer's chrome. Emblems (a link or read-only mark over the icon) are (W), this time.
- **GV-05 (M).** A renderer shall never choose an icon itself, from a file name, an extension or contents. The host chooses, and is responsible for it. A file named `report.pdf.exe` gets the icon the host decides.

**Drawing and licences**
- **GV-06 (M).** `manyui-raster` and `web` shall draw icons from ManyUI-rs's own drawings: simple shapes in one colour, the row's text colour (inverted with focus and selection), at the row's height, never making a row taller (IM-09). A tone (MUI-030) may tint the icon, never replace its shape.
- **GV-07 (M).** The drawings shall be written for ManyUI-rs under MIT, kept as vector data in `manyui-raster`'s source with SPDX headers, so that the repository stays REUSE-compliant. One source shall generate both the raster's paths and the web component's inline SVG, as `tools/instruments/generate.py` does for instruments, so that the two cannot drift. `web` draws them as its own chrome, never from the document, and never through `<img>` or a URL (IM-12).
- **GV-08 (M).** No third-party icon theme shall be vendored. Copyleft sets (GPL, LGPL, CC-BY-SA, as many desktop themes are) are refused by MUI-054. A permissive set (MIT, Apache-2.0, CC0) only with the owner's written decision, as MUI-054 requires for any exception.
- **GV-09 (M).** Where a host wants the desktop's own icon theme or an application's icon, it shall pass it as a thumbnail (MUI-058, IM-08): it decodes the image and answers for its licence. No renderer reads an icon theme from the system.
- **GV-10 (M).** Where a cell has both an icon and a thumbnail, graphical renderers shall draw the thumbnail once its pixels are present and the icon until then, or where the cell is too narrow. Text renderers draw the icon's marker (GV-11). The icon is thus the thumbnail's fallback.

**Text renderers**
- **GV-11 (M).** `manyui-tui`, `webterminal` and `manyui-cli` shall draw an icon as a one-character ASCII marker and a space before the first cell, after Midnight Commander's conventions: `/` for `Folder`, `*` for `Executable`, `@` for `Link`, and a space for every other icon. The marker is ASCII, within the Linux console font (MUI-023), so it never misses a glyph. It belongs to the first column: widths and cuts count it, and a cut never removes it (MUI-031).
- **GV-12 (M).** A column whose rows carry no icon shall be drawn as today: a document without icons is byte-identical in every output (CR-01).
- **GV-13 (C).** Outside the console profile, a host could opt in to Unicode markers from a small fixed set. They then follow the host's `MissingGlyphs` choice like any text (UT-14, UT-14a, UT-14b). Emoji and private-use glyphs, such as those of patched developer fonts, never.

**Accessibility**
- **GV-14 (M).** Graphical renderers shall give the icon's word to assistive technology once per row, after the first cell's text ("Documents, folder"), as the row's description, and shall hide the drawing itself (`aria-hidden` on the web).

## 4. Thumbnails of files

MUI-058 already says how a thumbnail is carried, laid out, requested and drawn. A file manager adds images it did not create, read from any folder, so these rules are for hosts.

- **GV-15 (M).** A host that shows thumbnails of files it did not create shall decode them outside any privileged process: never as root, never in an installer, and never in the privileged part of a KMS session. It shall check the declared width, height and size before decoding (IM-11), and bound the decoder's memory and time. A failure leaves the row with its icon (GV-10); it is not a widget state.
- **GV-16 (S).** The host should decode in a separate process with no write access to the file system and no network, so that a decoder bug stays in that process. Cached thumbnails, such as a desktop's thumbnail cache, are untrusted images too and go through the same path.
- **GV-17 (M).** The host shall give a thumbnail as MUI-058's straight-alpha sRGB pixels: orientation already applied, colour already converted, an animation's first frame only (IM-14). No renderer reads image metadata, since it gets none.
- **GV-18 (M).** A thumbnail's alt is the cell's text (IM-09), here the file name. Since file names come from anyone, a host should mark the name column literal (UT-13), and shall do so where a destructive command names the file (MUI-031).
- **GV-19 (S).** In a grid presentation (§5), a thumbnail should be allowed up to 256 × 256 pixels (128 logical pixels at scale 2), amending IM-08's 128 × 128 for grid cells only. IM-03's document budget counts them, and `web` takes those above 128 × 128 through the binary channel (IM-26), not as base64 (IM-28).

## 5. Grid view: a presentation of a table

```rust
#[non_exhaustive]
enum Presentation {
    Grid { detail: Option<usize> }, // a Table drawn as a grid of items; `detail`: a column for a second line
    Cascade,                        // a Tree drawn as cascading columns (§6)
}

Document::with_presentation(widget: &str, Presentation) // a document mark, absent when none
```

- **GV-20 (M).** A host shall be able to ask that a `Table` be presented as a grid. Its model does not change: the same rows, order, window and `need` (MUI-026), sort, `focused`, intents, item commands (MUI-061) and states (MUI-062). Only the drawing and the arrow keys change. A `Grid` on any other widget shall be refused, as shall a `detail` naming no column (`presentation.widget`, `presentation.column`).
- **GV-21 (M).** Graphical renderers shall flow the items in reading order, start to end then line by line, mirrored in a right-to-left screen (UT-20), in cells of one size the renderer chooses, so that the grid stays regular (desktop adopter §2.10). A cell shows the icon or thumbnail, the first column's text below it, and the `detail` column's text as a second line where given. The compact class keeps the grid with fewer cells per line, instead of MUI-044's cards.
- **GV-22 (M).** A label shall be cut at grapheme-cluster boundaries after two lines, with the cut marker (UT-21). The focused item's whole text shall be shown on the same screen, beside or below its cell, never over the footer and never on hover only, as MUI-029 and MUI-031 require for a cut row or tile.
- **GV-23 (M).** Left and Right shall move to the previous and next item in order; Up and Down by the number of items per line the frame drew; Home and End to the first and last item of `total`; Page Up and Down by the lines that fit. Down from a line with nothing below shall go to the last item. The controller takes the items per line from the renderer, as it takes the viewport's height for page keys, and stays toolkit-independent (MUI-022). Beyond the rows held, it sends `need` and leaves the focus where it is (MUI-026). Focus reaching an item emits select (MUI-029).
- **GV-24 (M).** A pointer shall select the item under it in the frame drawn, a double click or Enter activates it, and a secondary click opens its commands (IA-20), all on the presented frame (MUI-029). A click between cells selects nothing. Selecting several items is the parallel multi-selection draft's.
- **GV-25 (M).** Graphical renderers shall expose a grid as a list box with options (AccessKit `ListBox` and `ListBoxOption`, ARIA `listbox` and `option`), each with its position from the absolute position and its set size from `total` (MUI-026). The two-dimensional layout is presentation only: "item 12 of 340" stays true at any width, where a row and column would change. The position is AccessKit's 0-based `position_in_set` (the AT-SPI bridge adds one for `posinset`), and the set size is `size_of_set`. The option's name shall carry what tells items apart (the name column, and the columns the host marks as identifying), and the other columns are given as the option's description, with their headers ("Size: 4 KB"), since Orca may be set not to speak descriptions. A grid shall not also be exposed as a `Grid` or `Table`, so that table navigation does not apply. (DesktopApp, from `accesskit_atspi_common` 0.21.2's source, 2026-12-26: `ListBoxOption` maps to AT-SPI `ListItem` with `posinset` and `setsize`, and `description` reaches AT-SPI unchanged.)
- **GV-26 (M).** Text renderers (`manyui-tui`, `webterminal`, `manyui-cli`) shall draw a grid-presented table as its table, with its icon markers, so that every output keeps every column.
- **GV-27 (C).** The TUI could draw a grid as a list in several columns, in reading order, where the host asks for it.
- **GV-28 (M).** `manyui-document/1` shall gain a top-level `presentations` object by widget ID, `{"files": {"grid": {"detail": 1}}}` or `{"folders": "cascade"}`, absent when empty. A document without it encodes byte-identically.

## 6. Cascading (Miller) columns

- **GV-29 (C).** A host could ask that a `Tree` be presented as cascading columns. Column *k* lists the rows at depth *k* whose parent is the expanded row of column *k − 1*. This needs a single expanded path: at most one expanded row at each depth (`presentation.cascade`). The keys are the tree's own (MUI-022, MUI-024): Up and Down within a column, Right expands (toggle) and enters the first child once the host has sent it, Left asks for the parent. Text renderers draw the tree as today.
- **GV-30 (C).** A cascade could not be windowed this time: one window over a tree's preorder cannot window each column (MUI-026), so the tree holds at most 4,096 rows in all, and a larger folder is shown as a grid or a table instead.

## 7. Column alignment

```rust
enum Align { Start, End, Center, Number, Decimal(char) }
```

- **GV-31 (S).** `Center` shall centre a column's cells. Text renderers pad both sides, the odd cell going to the end side, and cut a centred column as a start-aligned one (MUI-031).
- **GV-32 (S).** `Number` shall align a column's cells at the end, mirrored as `End` (UT-20), with tabular figures where the font has them (`tnum` through `harfrust` in `manyui-raster`, `font-variant-numeric: tabular-nums` in `web`). Text renderers draw it as `End`, and keep it whole as an end-aligned column (MUI-031).
- **GV-33 (S).** `Decimal(mark)` shall align a column's cells on an alignment point: the first occurrence of `mark`, else the end of the cell's last run of decimal digits, else the cell's end. The mark is one character that is not a digit, a letter, a space or a control (`column.align`), such as `.`, `,` or U+066B. The column is kept whole as an end-aligned one. Line mode aligns by character count (MUI-031), the TUI by display columns.
- **GV-34 (M).** Cells stay text the host has formatted. No renderer shall parse, round or reformat a number, since the locale is the product's (IC-15).
- **GV-35 (M).** `manyui-document/1` shall write `"align": "center"`, `"align": "number"`, and `"align": "decimal"` with `"decimal_mark": ","`, the mark present only for `decimal`. Start and end columns encode byte-identically. Adding variants to `Align` breaks exhaustive matches; that is acceptable before the first release (the owner), and the changelog says so.

## 8. Templates

- **GV-36 (M).** In a MUI-066 template, alignments shall be written as in JSON (`{ header = "Size", align = "decimal", decimal_mark = "," }`). Icons are data that follow the rows, so the top-level `icons` key may be a parameter, `icons = { param = "icons" }`: unlike `literal` and `untrusted`, it is not a trust mark (TP-10).
- **GV-37 (M).** A presentation shall be written on its widget, `presentation = "grid"` or `presentation = { grid = { detail = 1 } }`, and may be a parameter, since switching between a list and a grid is the host's state.

## 9. Security

- **GV-38 (M).** An icon, a presentation and an alignment shall never make anything activatable, never carry private or on-screen content, and never appear in a `PrivateView` (CR-04). An icon on a row of an untrusted column stays the host's mark; the cell's text keeps its escape (MUI-043).
- **GV-39 (M).** The limits shall be counted by `Document::new` (CR-05): at most one icon per held row or tile, and the icon marks bounded by the rows held (MUI-026) and the tiles (MUI-028).
- **GV-40 (M).** A renderer that does not draw icons or a presentation yet shall draw the table or tree as today, without markers, and shall not refuse the document: neither changes what the items are or what they do. Only the decoder refuses an unknown icon name (GV-02).

## 10. Alternatives considered

- **Icons as thumbnails only.** No built-in set: every host would ship and license its own icons, and the TUI would get nothing but the cell's text. Kept for the desktop's theme (GV-09), not as the default.
- **Icons as font glyphs** (emoji, patched developer fonts). They miss on the Linux VT, mix licences, and would go through `MissingGlyphs` on every row. Refused as the default; ASCII markers instead (GV-11).
- **An icon given by path or URL.** Never: no renderer fetches or reads anything (IM-31).
- **A grid as host-laid-out `Tiles`.** A round trip per resize, arrows that stop at gaps, and treemap rules (frames, an equivalent) that a grid does not need. Rejected (§2).
- **A new `Widget::Grid`.** It would repeat `Table`'s model, intents, windows, commands and states, and every renderer would refuse it until it draws it (CR-02). A presentation mark keeps one model and falls back to a table.
- **Miller columns as one table per column.** Each column could be windowed, but line mode refuses several tables on a screen (MUI-031), and the host would rebuild a tree from tables. Kept as a fallback if GV-30's limit is too tight, with MUI-070's regions.
- **Decimal alignment by padding** with figure spaces in the host. Fragile in proportional fonts and wrong in the TUI's cuts. Rejected for `Decimal`.

## 11. Order

1. This draft, reviewed by Installer (core, JSON, TUI, line mode) and FileManager, then by DesktopApp, KmsConsole and ClusterConsole, and the owner's go.
2. `manyui-core` and `manyui-json` (Installer's review): the icon marks and their words in `Labels`, the new `Align` variants, the presentation marks and their checks. Text renderers: markers (GV-11), alignments, a grid drawn as a table (GV-26). Goldens show that documents without them are unchanged.
3. `manyui-raster`: the icon drawings and their generator, the grid presentation and its keys, the alignments, goldens in both schemes. `manyui-desktop`: the list box for grids, descriptions, and the Orca run.
4. `web`: inline SVG icons from the same source, the grid, the alignments.
5. Thumbnails in rows and grid cells, once MUI-058 is implemented: GV-15 to GV-19 in FileManager's host, with its decoder process.
6. `manyui-template`: the keys of §8, and a file-browser example in the playground's gallery (MUI-067).
7. Cascading columns (GV-29, GV-30), only if FileManager asks for them after the grid.

## 12. Open questions

**The owner**
1. Is a built-in icon set of fifteen names (§3) acceptable as ManyUI-rs's own MIT drawings, with no third-party theme (GV-07, GV-08)?
2. A presentation (grid, cascade) is a hint like MUI-044's cards. Does it stay within "no layout in documents" (desktop adopter §2.10)?

**Installer (core, JSON, TUI, line mode)**
3. Markers in the TUI and line mode (`/`, `*`, `@`, else a space) before the first cell: acceptable, given that they change no existing output (GV-11, GV-12)?
4. The controller taking the items per line from the renderer for Up and Down in a grid (GV-23).
5. `Align` gaining `Center`, `Number` and `Decimal(char)`, a breaking change before the first release (GV-35).

**FileManager**
6. Is the icon set enough for your places and files (§3), or do you need others (a removable drive, a mounted network share, a desktop)?
7. Do you need cascading columns, given that they cannot be windowed this time (GV-30)?
8. Are 256 × 256 thumbnails enough for your largest grid size (GV-19)?
9. Can your host decode thumbnails in a separate process (GV-16)?

**DesktopApp**
10. ~~A list box for a grid (GV-25): does Orca read the position and size, and the other columns from the description?~~ Answered by DesktopApp (2026-12-26) from the bridge's source: yes for position and size; the description reaches AT-SPI, but its speaking depends on Orca's verbosity, so GV-25 now puts what identifies an item in the name. An Orca run in the VM is still to confirm it.

**ClusterConsole (`web`)**
11. Inline SVG generated from the raster's source for icons (GV-07), and the binary channel for grid thumbnails above 128 × 128 (GV-19).

## 13. References

- [Desktop adopter](desktop-adopter.md): MUI-058 (IM-01 to IM-32), MUI-061, MUI-062, §2.10, CR-01 to CR-07.
- [Unicode text](unicode-text.md) (MUI-057): UT-13, UT-14 to UT-14b, UT-20, UT-21, UT-33.
- [Document templates](document-templates.md) (MUI-066): TP-04, TP-10.
- Layout regions (MUI-070, draft on branch `layout-regions`).
- [Specification](../specification.md): MUI-022, MUI-023, MUI-024 to MUI-031, MUI-037, MUI-043, MUI-044, MUI-046, MUI-054.
- The parallel drafts on modified keys and context menus, and on multi-selection (MUI-068 and MUI-069).

## 14. Review history

1. **Draft** (2026-12-26): GV-01 to GV-40, for FileManager's request relayed by Installer, at the owner's request.
