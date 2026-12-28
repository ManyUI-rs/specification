<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Row icons, thumbnails and grid views (MUI-071, draft)

Status: **approved draft (the owner, 2026-12-26)**, reviewed by Installer and FileManager; Installer's review of step 2 (core and JSON, 2026-12-28) is folded in (§14). Not implemented. Requirements GV-01 to GV-40, with GV-11a. DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`) are asked for their remarks too.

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
    Folder, File, Text, Document, Image, Audio, Video, Archive, Code, Executable,
    Link, Home, Desktop, Downloads, Computer, Drive, Removable, Network, Trash, Unknown,
}

Document::with_icon(widget: &str, item: &str, Icon) // a held row of a tree or table, or a tile
```

**Model**
- **GV-01 (M).** A host shall be able to give an icon to a held row of a `Tree` or `Table`, or to a tile, as a document mark by widget and item, so that no row struct gains a field (MUI-046, CR-07). A mark naming an item not held or a widget of another kind shall be refused (`icon.item`). The icon belongs to the row and is drawn before the text of its first column.
- **GV-02 (M).** An icon shall be a name from the closed set above, twenty names (FileManager's list, 2026-12-26: `Document` for a PDF or office document, `Desktop`, `Downloads`, `Computer` for the root or the machine, and `Removable` for a removable drive were added; `Drive` is a hard disk, `Network` a share or a server), never a path, a URL, a code point, a font name or image bytes. `manyui-document/1` writes it in kebab case (`"folder"`, `"executable"`) in a top-level `icons` object by widget, then item, absent when empty. An unknown name shall be refused (`icon.name`), so that an older renderer never guesses.
- **GV-03 (M).** Each icon shall have a word in `Labels` (`Labels::icon(Icon)`, `"folder"` in `Labels::english()`), which is its text equivalent for assistive technology. Where the kind matters to a decision, the host shall also say it in text (a Kind column, a status), since an icon, like a tone, is never the only cue (MUI-030).
- **GV-04 (M).** The set shall hold no sign of trust or state: no padlock, shield, tick, warning or error icon. Those are said by widget states (MUI-062), `Status` (MUI-046) and `Warning`, so that a file's kind can never pass for a verdict or for the renderer's chrome. Emblems (a link or read-only mark over the icon) are (W), this time: FileManager's symlink badge is drawn as the `Link` icon of the row instead.
- **GV-05 (M).** A renderer shall never choose an icon itself, from a file name, an extension or contents. The host chooses, and is responsible for it. A file named `report.pdf.exe` gets the icon the host decides.

**Drawing and licences**
- **GV-06 (M).** `manyui-raster` and `web` shall draw icons from ManyUI-rs's own drawings: simple shapes in one colour, the row's text colour (inverted with focus and selection), at the row's height, never making a row taller (IM-09). A tone (MUI-030) may tint the icon, never replace its shape.
- **GV-07 (M).** The drawings shall be written for ManyUI-rs under MIT, kept as vector data in `manyui-raster`'s source with SPDX headers, so that the repository stays REUSE-compliant. One source shall generate both the raster's paths and the web component's inline SVG, as `tools/instruments/generate.py` does for instruments, so that the two cannot drift. `web` draws them as its own chrome, never from the document, and never through `<img>` or a URL (IM-12).
- **GV-08 (M).** No third-party icon theme shall be vendored. Copyleft sets (GPL, LGPL, CC-BY-SA, as many desktop themes are) are refused by MUI-054. A permissive set (MIT, Apache-2.0, CC0) only with the owner's written decision, as MUI-054 requires for any exception.
- **GV-09 (M).** Where a host wants the desktop's own icon theme or an application's icon, it shall pass it as a thumbnail (MUI-058, IM-08): it decodes the image and answers for its licence. No renderer reads an icon theme from the system.
- **GV-10 (M).** Where a cell has both an icon and a thumbnail, graphical renderers shall draw the thumbnail once its pixels are present and the icon until then, or where the cell is too narrow. Text renderers draw the icon's marker (GV-11). The icon is thus the thumbnail's fallback.

**Text renderers**
- **GV-11 (M).** `manyui-tui`, `webterminal` and `manyui-cli` shall draw an icon as a one-character ASCII marker and a space before the first cell, after Midnight Commander's conventions: `/` for `Folder`, `@` for `Link`, and a space for every other icon, `Executable` included. `*` is MUI-069's selection mark (its MS-32, FileManager's choice), so it marks no icon, and every other ASCII sign already means something in these renderers (`>` the focus, `[+]` and `[-]` a tree row, `~` a cut, `!` reads as a warning): an executable has no marker, and a host says it in text where it matters (GV-03), such as a Kind or permissions column. The marker is ASCII, within the Linux console font (MUI-023), so it never misses a glyph. It belongs to the first column: widths and cuts count it, and a cut never removes it (MUI-031). In a tree, where the lead of a row (its indentation, its `[+]` or `[-]` and its marker) does not fit a narrow frame, the indentation drawn shall shrink and the marker shall be kept, so that a deep row never makes the whole tree unreadable (Installer's review of step 2). Since a shrunk indentation can draw two levels alike, a row whose indentation is drawn shorter than its depth shall show its depth in text, as `(depth N) ` before its `[+]`, `[-]` or blanks: the text that `manyui-core`'s `collection_lines` (`layout.rs`), shared by the TUI and line mode, already writes for a row deeper than `TREE_INDENT_LEVELS` (16 levels). The indentation shrinks first, to none if need be, so that the depth text, the marker and, where possible, eight columns of the name fit (`NAME_COLUMNS`); else the shortest lead is used and the name is cut as any cell (MUI-031). The lead is chosen in this order, one form for the whole tree, never mixed: (1) `(depth N) ` with the most indentation levels that leave eight columns of the deepest row's name; (2) else the short form `(N) ` with the most levels that leave eight columns; (3) else the shorter lead of the two forms, and on a tie the most levels. Beyond 16 levels a row may also use `(N) ` when room is short. With no imposed width (line mode), or in a tree without icons, nothing changes. A line such as `7) (6) `, a row number beside a depth, is accepted, since the long form stays preferred wherever it leaves eight columns. Accepted limit: below about 20 useful columns, names may still disappear (Installer's approval and decision, option (a), 2026-12-28).
- **GV-11a (M).** Text renderers shall have a test that a selected executable row is unambiguous: goldens of a multiselectable table whose rows carry `Executable`, `Folder` and `Link` icons, each focused or not and selected or not, show distinct lines, and the selection mark column and the icon marker never share a character or a column (MUI-069 MS-32a). The selection mark comes before the row's number and the icon marker after it, `> * 4) / name`, line mode included (MUI-069 MS-32, MS-33, the owner's approval of Installer's order, 2026-12-28).
- **GV-12 (M).** A column whose rows carry no icon shall be drawn as today: a document without icons is byte-identical in every output (CR-01). GV-11's shrinking indentation applies only to a tree whose rows carry a marker to keep.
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
    Cascade,                        // a Group of Tables drawn as cascading columns (§6), later
}

Document::with_presentation(widget: &str, Presentation) // a document mark, absent when none
```

- **GV-20 (M).** A host shall be able to ask that a `Table` be presented as a grid. Its model does not change: the same rows, order, window and `need` (MUI-026), sort, `focused`, intents, item commands (MUI-061) and states (MUI-062). Only the drawing and the arrow keys change. A `Grid` on any other widget shall be refused, as shall a `detail` naming no column (`presentation.widget`, `presentation.column`).
- **GV-21 (M).** Graphical renderers shall flow the items in reading order, start to end then line by line, mirrored in a right-to-left screen (UT-20), in cells of one size the renderer chooses, so that the grid stays regular (desktop adopter §2.10). A cell shows the icon or thumbnail, the first column's text below it, and the `detail` column's text as a second line where given. The compact class keeps the grid with fewer cells per line, instead of MUI-044's cards.
- **GV-22 (M).** A label shall be cut at grapheme-cluster boundaries after two lines, with the cut marker (UT-21). The focused item's whole text shall be shown on the same screen, beside or below its cell, never over the footer and never on hover only, as MUI-029 and MUI-031 require for a cut row or tile.
- **GV-23 (M).** Left and Right shall move to the previous and next item in order; Up and Down by the number of items per line the frame drew; Home and End to the first and last item of `total`; Page Up and Down by the lines that fit. Down from a line with nothing below shall go to the last item. The controller takes the items per line from the renderer's layout, as `manyui-raster`'s controller takes the rows of a page through `set_page_rows`, since it cannot know the width, and stays toolkit-independent (MUI-022; confirmed by Installer, 2026-12-26). Beyond the rows held, it sends `need` and leaves the focus where it is (MUI-026). Focus reaching an item emits select (MUI-029).
- **GV-24 (M).** A pointer shall select the item under it in the frame drawn, a double click or Enter activates it, and a secondary click opens its commands (IA-20), all on the presented frame (MUI-029). A click between cells selects nothing. Selecting several items is the parallel multi-selection draft's.
- **GV-25 (M).** Graphical renderers shall expose a grid as a list box with options (AccessKit `ListBox` and `ListBoxOption`, ARIA `listbox` and `option`), each with its position from the absolute position and its set size from `total` (MUI-026). The two-dimensional layout is presentation only: "item 12 of 340" stays true at any width, where a row and column would change. The position is AccessKit's 0-based `position_in_set` (the AT-SPI bridge adds one for `posinset`), and the set size is `size_of_set`. The option's name shall carry what tells items apart (the name column, and the columns the host marks as identifying), and the other columns are given as the option's description, with their headers ("Size: 4 KB"), since Orca may be set not to speak descriptions. A grid shall not also be exposed as a `Grid` or `Table`, so that table navigation does not apply. (DesktopApp, from `accesskit_atspi_common` 0.21.2's source, 2026-12-26: `ListBoxOption` maps to AT-SPI `ListItem` with `posinset` and `setsize`, and `description` reaches AT-SPI unchanged.)
- **GV-26 (M).** Text renderers (`manyui-tui`, `webterminal`, `manyui-cli`) shall draw a grid-presented table as its table, with its icon markers, so that every output keeps every column.
- **GV-27 (C).** The TUI could draw a grid as a list in several columns, in reading order, where the host asks for it.
- **GV-28 (M).** `manyui-document/1` shall gain a top-level `presentations` object by widget ID, absent when empty, so that a document without it encodes byte-identically. A grid without a detail column is written `"grid"`, and one with it `{"grid": {"detail": 1}}`. `{"grid": {}}` shall be refused (`json.shape`), so that each value has one encoding. `"cascade"` is reserved for GV-29 and shall be refused (`presentation.name`) until GV-29 is implemented, as shall any unknown name. The error codes of icons and presentations are: `icon.item` (a widget of another kind, or an item not held, GV-01), `icon.name` (an unknown name, GV-02), `icon.repeated` (a widget or an item given twice), `icon.invalid` (any other fault of an icon mark); `presentation.widget` and `presentation.column` (GV-20), `presentation.repeated` (a widget given twice), `presentation.name` (an unknown or reserved name) and `presentation.invalid` (any other fault of a presentation mark) (Installer's review of step 2, 2026-12-28).

## 6. Cascading (Miller) columns

- **GV-29 (C).** Later, not in the first cut (FileManager's answer, 2026-12-26): a host could ask that a `Group` of `Table`s in `Main` (MUI-070) be presented as cascading columns, one windowed table per depth (MUI-026), laid side by side from the start side and scrolled to keep the focused one in view. Each table is a folder: its rows, window, `need`, `focused`, commands and selection are its own. Left and Right move the focus to the previous or next table; Right on a folder row first activates it, and the host sends the next table. Text renderers draw the tables in order, and line mode numbers the one holding the focus only, as MUI-070's LR-37 does for regions (MUI-031). `presentation.cascade` refuses any group that is not made of tables only.
- **GV-30 (W).** A cascade as a presentation of one `Tree`, as the first draft had it, this time: one window over a tree's preorder cannot window each column (MUI-026), so it would hold at most 4,096 rows in all. GV-29's windowed tables replace it.

## 7. Column alignment

```rust
#[non_exhaustive]
enum Align { Start, End, Center, Number, Decimal(char) }
```

- **GV-31 (S).** `Center` shall centre a column's cells. Text renderers pad both sides, the odd cell going to the end side. Where the frame is too narrow, the column cut first (MUI-031) is the first `Start` column, and the first `Center` column only where the table has no `Start` column (Installer's review of step 2).
- **GV-32 (S).** `Number` shall align a column's cells at the end, mirrored as `End` (UT-20), with tabular figures where the font has them (`tnum` through `harfrust` in `manyui-raster`, `font-variant-numeric: tabular-nums` in `web`). Text renderers draw it as `End`, and keep it whole as an end-aligned column (MUI-031).
- **GV-33 (S).** `Decimal(mark)` shall align a column's cells on an alignment point: the first occurrence of `mark` that touches a digit (just before or just after it), else the end of the cell's last run of decimal digits, else the cell's end. A mark that touches no digit, such as the full stop of an abbreviated unit, is not an alignment point. The mark is one character from a closed list: ASCII punctuation, U+00B7 MIDDLE DOT, U+2019 RIGHT SINGLE QUOTATION MARK and U+066B ARABIC DECIMAL SEPARATOR; any other is refused (`column.align`). The column is kept whole as an end-aligned one. Line mode aligns by character count (MUI-031), the TUI by display columns. In a right-to-left column, cells whose unit is written in a non-Latin script, such as "٤٫٢ ك.ب", do not line up: this is a limit of the alignment, not of the content. A host should put the unit in the column's header ("Size (KB)") rather than in each cell (Installer's review of step 2).
- **GV-34 (M).** Cells stay text the host has formatted. No renderer shall parse, round or reformat a number, since the locale is the product's (IC-15).
- **GV-35 (M).** `manyui-document/1` shall write `"align": "center"`, `"align": "number"`, and `"align": "decimal"` with `"decimal_mark": ","`, the mark present only for `decimal`. Start and end columns encode byte-identically. Adding variants to `Align` breaks exhaustive matches; that is acceptable before the first release (the owner, and Installer's review, 2026-12-26), and the changelog says so. `Align` shall become `#[non_exhaustive]` in the same change, so that a later alignment breaks no one again.

## 8. Templates

- **GV-36 (M).** In a MUI-066 template, alignments shall be written as in JSON (`{ header = "Size", align = "decimal", decimal_mark = "," }`). Icons are data that follow the rows, so the top-level `icons` key may be a parameter, `icons = { param = "icons" }`: unlike `literal` and `untrusted`, it is not a trust mark (TP-10).
- **GV-37 (M).** A presentation shall be written on its widget, `presentation = "grid"` or `presentation = { grid = { detail = 1 } }`, and may be a parameter, since switching between a list and a grid is the host's state.

## 9. Security

- **GV-38 (M).** An icon, a presentation and an alignment shall never make anything activatable, never carry private or on-screen content, and never appear in a `PrivateView` (CR-04). An icon on a row of an untrusted column stays the host's mark; the cell's text keeps its escape (MUI-043).
- **GV-39 (M).** The limits shall be counted by `Document::new` (CR-05): at most one icon per held row or tile, and the icon marks bounded by the rows held (MUI-026) and the tiles (MUI-028).
- **GV-40 (M).** A renderer that does not draw icons or a presentation yet shall draw the table or tree as today, without markers, and shall not refuse the document: neither changes what the items are or what they do. Only the decoder refuses an unknown icon name (GV-02). Text renderers draw no marker on tiles yet: a tile's icon is drawn by graphical renderers only, and the tree or table named as the tiles' equivalent (MUI-028) carries the rows' markers (Installer's review of step 2).

## 10. Alternatives considered

- **Icons as thumbnails only.** No built-in set: every host would ship and license its own icons, and the TUI would get nothing but the cell's text. Kept for the desktop's theme (GV-09), not as the default.
- **Icons as font glyphs** (emoji, patched developer fonts). They miss on the Linux VT, mix licences, and would go through `MissingGlyphs` on every row. Refused as the default; ASCII markers instead (GV-11).
- **An icon given by path or URL.** Never: no renderer fetches or reads anything (IM-31).
- **A grid as host-laid-out `Tiles`.** A round trip per resize, arrows that stop at gaps, and treemap rules (frames, an equivalent) that a grid does not need. Rejected (§2).
- **A new `Widget::Grid`.** It would repeat `Table`'s model, intents, windows, commands and states, and every renderer would refuse it until it draws it (CR-02). A presentation mark keeps one model and falls back to a table.
- **Miller columns as one presentation of a tree.** The first draft's choice. A tree's single window cannot window each column (GV-30), so a large folder would not fit. Set aside for one table per column (GV-29), preferred by FileManager: each column is windowed, at the cost of a line-mode rule for several tables, the one holding the focus being numbered as in MUI-070's LR-37.
- **Decimal alignment by padding** with figure spaces in the host. Fragile in proportional fonts and wrong in the TUI's cuts. Rejected for `Decimal`.

## 11. Order

1. This draft, reviewed by Installer (core, JSON, TUI, line mode) and FileManager, then by DesktopApp, KmsConsole and ClusterConsole, and the owner's go.
2. `manyui-core` and `manyui-json` (Installer's review): the icon marks and their words in `Labels`, the new `Align` variants and `#[non_exhaustive]`, the presentation marks and their checks. Text renderers: markers (GV-11) and the unambiguity test (GV-11a), alignments, a grid drawn as a table (GV-26). Goldens show that documents without them are unchanged.
3. `manyui-raster`: the icon drawings and their generator, the grid presentation and its keys, the alignments, goldens in both schemes. `manyui-desktop`: the list box for grids, descriptions, and the Orca run.
4. `web`: inline SVG icons from the same source, the grid, the alignments.
5. Thumbnails in rows and grid cells, once MUI-058 is implemented: GV-15 to GV-19 in FileManager's host, with its decoder process.
6. `manyui-template`: the keys of §8, and a file-browser example in the playground's gallery (MUI-067).
7. Cascading columns as windowed tables (GV-29), later: FileManager wants them eventually, after the grid.
8. Later, not in this step: MUI-031 could reserve the ` +N` count of hidden columns only when the header needs it, rather than charging it to the rows' width. It would change tables and trees without icons, so not now; and with a right-aligned last column the header already fills the width, so the count would overflow it (Installer, 2026-12-28).

## 12. Open questions

**The owner**
1. Is a built-in icon set of twenty names (§3, fifteen in the first draft, five added from FileManager's list) acceptable as ManyUI-rs's own MIT drawings, with no third-party theme (GV-07, GV-08)?
2. A presentation (grid, cascade) is a hint like MUI-044's cards. Does it stay within "no layout in documents" (desktop adopter §2.10)?

**Installer (core, JSON, TUI, line mode)**
3. ~~Markers in the TUI and line mode (`/`, `*`, `@`, else a space) before the first cell: acceptable, given that they change no existing output (GV-11, GV-12)?~~ Answered by Installer (2026-12-26): acceptable, but `*` clashes with MUI-069's selection mark. Installer proposed that MUI-069 move to `[x]` and `[ ]`; FileManager then chose to keep `* ` for the selection (MUI-069, question 6), so `Executable` lost its marker instead (GV-11), and the unambiguity test is GV-11a.
4. ~~The controller taking the items per line from the renderer for Up and Down in a grid (GV-23).~~ Answered by Installer (2026-12-26): yes, from the renderer's layout, as `set_page_rows` does for pages (GV-23).
5. ~~`Align` gaining `Center`, `Number` and `Decimal(char)`, a breaking change before the first release (GV-35).~~ Answered by Installer (2026-12-26): fine before the first release, with `Align` made `#[non_exhaustive]` now (GV-35).

**FileManager**
6. ~~Is the icon set enough for your places and files (§3), or do you need others (a removable drive, a mounted network share, a desktop)?~~ Answered by FileManager (2026-12-26) with its list. The fifteen names missed a PDF or office document, desktop, downloads, computer or root, and removable drive, now added (`Document`, `Desktop`, `Downloads`, `Computer`, `Removable`); its symlink badge is an emblem, still (W) (GV-04), so a link row takes `Link`. Its hard disk is `Drive`, and its network share or server is `Network`.
7. ~~Do you need cascading columns, given that they cannot be windowed this time (GV-30)?~~ Answered by FileManager (2026-12-26): eventually, not in the first cut, as several windowed tables side by side in `Main` rather than one unwindowed widget (GV-29, GV-30).
8. ~~Are 256 × 256 thumbnails enough for your largest grid size (GV-19)?~~ Answered by FileManager (2026-12-26): yes.
9. ~~Can your host decode thumbnails in a separate process (GV-16)?~~ Answered by FileManager (2026-12-26): yes; it has its own thumbnail crate, can decode in a helper process, and hands over RGBA buffers of at most 256 × 256 (GV-16, GV-17, GV-19).

**DesktopApp**
10. ~~A list box for a grid (GV-25): does Orca read the position and size, and the other columns from the description?~~ Answered by DesktopApp (2026-12-26) from the bridge's source: yes for position and size; the description reaches AT-SPI, but its speaking depends on Orca's verbosity, so GV-25 now puts what identifies an item in the name. An Orca run in the VM is still to confirm it.

**ClusterConsole (`web`)**
11. Inline SVG generated from the raster's source for icons (GV-07), and the binary channel for grid thumbnails above 128 × 128 (GV-19).

**Installer, review of step 2 (core and JSON)**
12. ~~How is a grid without a detail column written, and is `"cascade"` accepted before GV-29?~~ Answered by Installer (2026-12-28): `"grid"`, with `{"grid": {}}` refused (`json.shape`, one encoding per value); `"cascade"` reserved and refused (`presentation.name`) until GV-29; the error codes listed in GV-28.
13. ~~Which column is cut first when a table with `Center` columns does not fit?~~ Answered by Installer (2026-12-28): the first `Start` column, and the first `Center` column only where there is no `Start` column (GV-31).
14. ~~Which decimal marks, and what of right-to-left cells with a unit?~~ Answered by Installer (2026-12-28): a closed list (ASCII punctuation, U+00B7, U+2019, U+066B), a mark counting only where it touches a digit; cells with a non-Latin unit do not line up, an alignment limit, and the unit belongs in the header (GV-33).
15. ~~What happens to a deep tree row whose lead does not fit a narrow frame?~~ Answered by Installer (2026-12-28): the indentation drawn shrinks and the marker is kept (GV-11, GV-12).
16. ~~Do tiles get a marker in text renderers?~~ Answered by Installer (2026-12-28): not yet (GV-40).
17. ~~In a very narrow tree, which lead: `(depth N) `, a short `(N) `, or the shortest whatever its form?~~ Answered by Installer (2026-12-28), option (a): `(depth N) ` with the most levels that leave eight columns of the deepest name, else `(N) ` likewise, else the shorter lead and on a tie the most levels, one form for the whole tree; `7) (6) ` accepted; below about 20 useful columns names may still disappear (GV-11).

## 13. References

- [Desktop adopter](desktop-adopter.md): MUI-058 (IM-01 to IM-32), MUI-061, MUI-062, §2.10, CR-01 to CR-07.
- [Unicode text](unicode-text.md) (MUI-057): UT-13, UT-14 to UT-14b, UT-20, UT-21, UT-33.
- [Document templates](document-templates.md) (MUI-066): TP-04, TP-10.
- Layout regions (MUI-070, draft on branch `layout-regions`).
- [Specification](../specification.md): MUI-022, MUI-023, MUI-024 to MUI-031, MUI-037, MUI-043, MUI-044, MUI-046, MUI-054.
- The parallel drafts on modified keys and context menus, and on multi-selection (MUI-068 and MUI-069).

## 14. Review history

1. **Draft** (2026-12-26): GV-01 to GV-40, for FileManager's request relayed by Installer, at the owner's request.
2. **DesktopApp's accessibility answers** (2026-12-26): GV-25.
3. **Installer's review and FileManager's answers** (2026-12-26). Installer: markers accepted (GV-11); the controller takes the items per line from the renderer (GV-23); `Align` breaks before the first release and becomes `#[non_exhaustive]` (GV-35). FileManager: `* ` stays MUI-069's selection mark, so `Executable` has no marker (GV-11), with the unambiguity test (GV-11a); five icons added, twenty in all (§3, GV-02, GV-04); cascading columns later, as windowed tables (GV-29, GV-30 now (W)); 256 × 256 thumbnails and a decoding helper process confirmed. Installer uses none of `Table`, `Align` or `Shortcut` in its projection, so nothing here breaks it.
4. **Installer's review of step 2** (core and JSON, 2026-12-28), questions 12 to 16: GV-28 records the JSON forms (`"grid"`, `{"grid": {}}` refused, `"cascade"` reserved) and the error codes; GV-31 says which column is cut first; GV-33 closes the list of decimal marks, counts a mark only where it touches a digit, and states the right-to-left limit of units in cells; GV-11 and GV-12 keep a tree row's marker in a narrow frame by shrinking its indentation; GV-40 says that tiles have no marker in text renderers yet. Installer's proposal to draw `> * 4) / name` everywhere, line mode included, would amend MUI-069's MS-33, an approved draft, and waits for the owner; this draft does not change it. The owner approved it on 2026-12-28; MS-32, MS-33 and GV-11a now give that order.
5. **Installer approved the text (2026-12-28)**: GV-12, GV-28, GV-31, GV-33 and GV-40 agreed. Non-blocking precision: GV-11, since a shrunk indentation can draw two levels alike, such a row shows `(depth N)`, as `collection_lines` already does beyond `TREE_INDENT_LEVELS`.
6. **Installer's decision on very narrow trees** (2026-12-28), question 17, option (a): GV-11's lead is `(depth N) `, else `(N) `, else the shorter, one form per tree, keeping eight columns of the deepest name where possible. A future item, not in this step: MUI-031's ` +N` reserved only when the header needs it (§11, item 8).
