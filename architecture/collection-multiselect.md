<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Multi-selection in collections (MUI-069, draft)

Status: **approved draft (the owner, 2026-12-26)**, reviewed by Installer and FileManager; the owner decided questions 2 and 3. Not implemented. Requirements MS-01 to MS-40, with MS-07a and MS-32a. Drafted at the owner's request (2026-12-26) for FileManager, relayed by Installer. It pairs with MUI-068 (modified keys and row context menus), drafted the same day on its own branch, and with MUI-061 (item commands, [desktop adopter §2.4](desktop-adopter.md)).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager, a file manager on `manyui-core`, `manyui-tui` and `manyui-desktop`, fakes multi-selection today with a "Marked" column: a table column whose cell the host fills with a mark, toggled by a command of its own. This costs it:

- meaning: assistive technology hears a cell's text, not a selected row, and the table is not multiselectable;
- keys: the host has to invent a key to toggle, and has none for a range or for all rows;
- scale: "select all" in a folder of 100,000 files has to be computed and drawn as text in every row;
- commands: nothing says that a command applies to the marked rows rather than to the focused one.

## 2. Terms: focus and selection

ManyUI's word "select" means focus today: `ItemAction::Select` is "focus reached an item", and the `selected` of `Tiles` is the focused tile. This draft keeps both as they are, and uses three words:

- **Focus**: one row, the cursor. The renderer moves it, and the host may set it (`focused`, MUI-024). Enter activates it. Commands act on it when nothing is selected.
- **Selection**: a set of rows, held by the host as document state, as it holds `focused` and expansion. Commands may act on it.
- **Anchor**: the row a range starts from. The host keeps it, never the document (MS-11).

Focus and selection are independent. Moving the focus never changes the selection, and changing the selection never moves the focus, except as MS-15 and MS-18 say. This is the recommended model of WAI-ARIA's multi-select listbox, and it needs no modifier key: it works on every terminal.

## 3. Scope

- **MS-01 (M).** A `Table` shall support multi-selection, opted into by the host (MS-04).
- **MS-02 (C).** A `Tree` could be multiselectable with the same model, in a later stage: FileManager does not need it in the first cut (2026-12-26). A collapsed row is selected alone: selecting a row never selects its descendants, and collapsing a row does not change the selection. The host decides what a command on a selected directory does, and its rows still held, hidden or not, stay counted.
- **MS-03 (W).** `Tiles`, this time. FileManager's grid view is a presentation of a `Table` (MUI-071), so it needs no multiselectable tiles. A treemap's `selected` stays its focus. A host that shows tiles beside a multiselectable table or tree draws the selection there (§10, question 5).

## 4. Model

```rust
// A document mark by widget ID, absent when the widget is not multiselectable.
Document::with_selection(widget, Selection)

struct Selection {
    selected: Vec<String>, // IDs of the held rows that are selected, in no order
    count: u64,            // how many rows are selected, held or not: the host's count
    generation: u64,       // the host's selection generation, incremented on every change (MS-07a)
}

struct SelectionIntent { screen_id, revision, widget, change: SelectionChange }

enum SelectionChange {               // #[non_exhaustive]; every change is absolute
    Set { row: String, selected: bool }, // Space, Ctrl+click, assistive technology's click:
                                         // the negation of the state drawn
    Only(String),                    // a plain click: this row alone; it becomes the anchor
    Range(String),                   // Shift with a move or a click: from the anchor to this row
    All,                             // Ctrl+A
    None,                            // the host's "Select none" (MS-28)
}
```

- **MS-04 (M).** A host shall make a `Table` (or `Tree`, MS-02) multiselectable with a document mark by widget ID, so that no existing struct gains a field, and a document without one keeps its construction, equality, `Debug`, screen ID, JSON, line and TUI output byte-identical (CR-01, CR-07).
- **MS-05 (M).** The core shall refuse a selection mark on a widget that is not a `Table` or, with MS-02, a `Tree` and one naming no widget of the body, both as `selection.widget`.
- **MS-06 (M).** The selection shall be host state. A renderer shall never change it itself: it draws what the document says and sends a `SelectionIntent`, and nothing changes until the host sends a revision.
- **MS-07 (M).** `selected` shall name only rows the widget holds, each once (`selection.unknown`, `selection.duplicate`), so that it holds at most 4,096 IDs whatever the table's size (MUI-026). `count` shall be at least `selected.len()` and at most the widget's `total` (`selection.count`). Rows selected outside the window are counted, not listed.
- **MS-07a (M).** The selection mark shall carry the host's selection generation, a `u64` that the host increments on every change to the selection, whatever its cause (an intent, a rename, a rescan, a row removed), and never decreases within a screen instance. A count alone misses a same-size change, such as a selected file replaced by another with the same count; the generation is exact and cheaper than a digest (Installer's review, 2026-12-26). The core cannot tell that the host incremented it; a host test does.
- **MS-08 (M).** A multiselectable widget shall have a selection mark even when nothing is selected (`selected` empty, `count` 0), so that multiselectable and empty are not confused.
- **MS-09 (M).** `Document::check_selection_intent` shall check the screen, that the widget is multiselectable (`NotMultiselectable`), and that a named row is held by the document drawn (`UnknownItem`). The host checks again and decides.
- **MS-10 (M).** Selection intents of one screen shall compose across revisions, as MUI-048's relative edits do: one made on an earlier revision of the same screen is accepted as long as the widget is still multiselectable and the host still has the row it names. The host applies them in order. This is safe because every selection change is absolute (`Set`, `Only`, `Range`, `All`, `None`): applied to a revision the person has not seen, it still says what they wanted, and applied twice it changes nothing more. A toggle would invert the intent: the person saw X unselected, the host's next revision has X selected, and a toggle would deselect it (Installer's review, 2026-12-26; the reasoning of IC-14 in the control instruments draft). No selection intent toggles. A selection asks for nothing to be done, a command does (MS-25), and commands stay revision-bound. Without this rule, a live table (a scan, MUI-027) would refuse most Space presses.
- **MS-11 (M).** The anchor shall be the host's: `Only` and `Set` set it to their row, and `Range` replaces the range made by the previous `Range` from the same anchor, as file managers do, so a repeated `Range` is idempotent. The host computes a range in its own order, so a range whose ends lie outside the window needs no list in any intent. A `Range` without an anchor acts as `Only`.
- **MS-12 (M).** No intent shall carry a list of selected rows. Selection intents name one row or none. Commands name the selection by reference and count (MS-25), so a selection of a million rows costs an intent no more than one of a single row.

**JSON.** A top-level `selections` object by widget ID, absent when empty: `"selections": {"files": {"selected": ["a1", "b7"], "count": 2, "generation": 17}}`. `manyui-intent/1` gains the event `selection`, with `change` one of `{"set": {"row": "a1", "selected": true}}`, `{"only": "a1"}`, `{"range": "b7"}`, `"all"` and `"none"`. The mark writes the generation: `{"selected": ["a1", "b7"], "count": 2, "generation": 17}`. MUI-061's `item_commands` gains `"multiple": true`, written only when true. An older decoder refuses `selections` (`deny_unknown_fields`).

## 5. Interaction

**Keys** (in a multiselectable widget that has the focus)

- **MS-13 (M).** Space shall toggle the focused row as the person sees it: the renderer sends `Set` for that row with the negation of the state it drew. In this zone, Space is no longer the printable fallback for Page Down (MUI-022): `f` takes its place there, as in `less`, beside `b` for Page Up, and Page Down keeps paging (the owner's decision, 2026-12-26, §10, question 2). `f` collides with nothing: the TUI's printable keys are Space, `b`, `j`, `k`, `g`, `G`, `s` and `S`; plain letters are received on every terminal (MUI-068 MK-13); and, as a printable fallback, IA-11 reserves it on a screen holding a multiselectable widget, where no bare-letter shortcut may take it (IA-13). Space is never a preview key there or elsewhere (MUI-068 SC-14).
- **MS-14 (M).** Up, Down, Page Up, Page Down, Home and End shall move the focus only, as today, and so shall they with Ctrl where a renderer receives it (FileManager's convention, 2026-12-26).
- **MS-15 (S).** Shift with those keys should move the focus and then send `Range` for the row reached, once the controller holds it: past the window, it asks for the rows (`need`, MUI-026) and extends only when they arrive. A Linux virtual console may not report Shift with the arrows (MUI-068 MK-13). Space and the arrows alone must then be enough to select any set of rows (MS-13, MS-14).
- **MS-16 (M).** Ctrl+A shall send `All` when the widget has the focus, and stay the text entry's when an entry has it (IA-11). Where MUI-068's standard commands exist, this is its `SelectAll` (SC-03), with the same intent.
- **MS-17 (M).** Escape shall keep its meaning (Cancel or Back, MUI-022, MUI-052) and never clear the selection. A host that offers "Select none" declares it as a command or an action (MS-28).

**Pointer and touch**

- **MS-18 (M).** A plain click on a row shall focus it and send `Only` for it (FileManager's answer, 2026-12-26). Ctrl+click (Cmd+click on macOS) shall focus it and send `Set` with the negation of the state drawn, as Dolphin, Finder and Explorer do (the owner's decision, 2026-12-26, §10, question 3). Shift+click shall focus it and send `Range`. Each names the row under the pointer in the frame drawn (MUI-029).
- **MS-19 (M).** A double click, or Enter, shall activate the focused row only (MS-23). The first click of the double click is a plain click (MS-18).
- **MS-20 (M).** On touch, each row of a multiselectable widget shall show a mark area at its start; a tap there sends `Set` with the negation of the state drawn. A tap elsewhere focuses the row as today (MUI-034). A long press opens the menu (MUI-061 IA-20); it does not start a selection mode.
- **MS-21 (S).** A drag across rows should extend the selection as Shift+click would, only from a pressed row and not on touch, where a drag scrolls.

**Assistive technology**

- **MS-22 (M).** In a multiselectable widget, AccessKit's `Click` on a row shall focus it and give `Set` for that row with the negation of the state drawn. `accesskit_atspi_common` 0.21.2 turns AT-SPI's select and deselect of a child into that `Click`, and supports neither select all nor clear, so these are reached through Ctrl+A and the host's commands.

## 6. Focus, Enter and commands

- **MS-23 (M).** Enter shall activate the focused row and never the selection. An activation does not change the selection. "Open the selected rows" is a command.
- **MS-24 (M).** A host-set `focused` (MUI-024, MUI-027) shall move the focus and leave the selection as it is.
- **MS-25 (M).** A command shall target the selection or one row (MUI-068 CM-04): `CommandTarget::Selection { count, generation }` or `CommandTarget::Item(id)`. The renderer echoes the `count` and `generation` of the selection it drew. `check_command_intent` shall refuse a selection target whose `count` or `generation` is not the document's (`StaleSelection`), and the intent is revision-bound (MUI-027), so that a command acts on the selection the person saw. A destructive command is still confirmed by the host on its own screen listing the targets (IA-04, MS-29), which remains the real safeguard.
- **MS-26 (M).** The target shall be chosen by the renderer, and named in the menu's title (MUI-068 CM-04):
  - by the menu key or a shortcut: the selection if `count` > 0, otherwise the focused row;
  - by a secondary click on a selected row: the selection;
  - by a secondary click on a row that is not selected: the renderer focuses the row and sends `Only` for it, so that the selection is replaced by that row, as Dolphin, Finder and Explorer do (FileManager's answer, 2026-12-26), and the menu targets that row (`Item`), so that no command waits for the host's revision.
- **MS-27 (M).** An item command shall apply to a selection only if the host says so: `ItemCommand` gains `multiple: bool`, false by default so that MUI-061's documents do not change. A command that does not apply is shown disabled in a menu on the selection (MUI-068 CM-07), and its shortcut does nothing there.
- **MS-28 (S).** A host should offer "Select all" and "Select none" as commands or actions, so that every renderer, line mode included, and every reader can reach them without Ctrl+A.
- **MS-29 (M).** A destructive command on a selection shall be confirmed by the host on a screen that gives the count and every target's whole identity, paged rather than cut (MUI-007, MUI-009, MUI-031). "And 1,234 more" is not a confirmation.

## 7. Drawing

- **MS-30 (M).** Every renderer shall draw the selection by more than colour (MUI-023, MUI-030), and the focus and the selection distinctly: a row may be focused, selected, both or neither, and each of the four looks different.
- **MS-31 (M).** Every renderer shall show the count from `Labels` ("3 selected") in the widget's header or status line whenever `count` > 0, so that rows selected outside the view are never hidden (MUI-009).
- **MS-32 (M).** `manyui-tui` and `webterminal` shall draw, in a multiselectable widget only, a two-cell mark column after the focus marker and before the row's number: `* ` for a selected row, two spaces otherwise. A row reads, in order: focus mark, selection mark, number, MUI-071's icon marker, name. So `> * 4) report.pdf` is focused and selected, `  * 5) notes.txt` selected, and `>   6) todo.md` focused; with icons, `> * 4) / Documents` (the owner's approval of Installer's order, 2026-12-28). The `*` is ASCII, within the console font. The mark is the cue, with no colour or bold, since bold marks warnings (MUI-023); reverse video stays the focus's. Column fitting (MUI-031) counts the two cells. The mark column is the renderer's own and never part of the name cell, which may be untrusted (MUI-043). FileManager chose `* `, Midnight Commander's mark, over `[x]` and `[ ]` (2026-12-26); MUI-071's `*` for an executable, which would have clashed, gives way instead.
- **MS-32a (M).** `manyui-tui`, `webterminal` and line mode shall have a test that a selected executable row is unambiguous: goldens of a row carrying MUI-071's `Executable` icon, focused or not and selected or not, show four distinct lines in the order of MS-32 and MS-33 (`> * 4) name`), and no icon marker is `*` or shares the mark column (MUI-071 GV-11a).
- **MS-33 (M).** Line mode shall print the selection mark where the TUI does (MS-32), before the row's number: `* ` for a selected row and two spaces for an unselected one in a multiselectable widget, after the focus mark, so that a row reads `> * 4) / name` (focus mark, selection mark, number, icon marker, name) in every text renderer, line mode included; and the count in the header. After the number, `4) * / name` would put two one-character marks side by side, and the layout is shared by the TUI and line mode (`manyui-core`'s `collection_lines`) (Installer's proposal, approved by the owner, 2026-12-28). Changing the selection in line mode is **W** this time: a host uses its own arguments, or MS-28's commands, and line mode's two steps act on one row (IA-22).
- **MS-34 (M).** `manyui-raster` shall draw a selected row with the scheme's selection background and a check mark in a leading cell, and the focus with its outline, so that both read without colour. New goldens show the four states in each scheme.
- **MS-35 (M).** `manyui-desktop` shall set `multiselectable` on the widget's AccessKit node and `selected`, true or false, on each held row, and keep keyboard focus apart from them. The count is in the widget's description. `web` shall use `aria-multiselectable="true"` on its grid or treegrid and `aria-selected` on each row.

## 8. Limits and the reveal rule

- **MS-36 (M).** No renderer shall walk more than the rows it holds to draw or change a selection. `All` on a table of any size is one intent, and the host answers with the held rows' IDs and the total `count` (MS-07).
- **MS-37 (S).** A host should be able to refuse a selection it cannot carry out (a limit of its backend), by answering with the selection unchanged and a widget state with words (MUI-062).
- **MS-38 (M).** A key shall change the selection only for a focused row drawn whole in view: Space on a focused row not drawn whole first scrolls it into view and changes nothing, and the next press sends `Set` from the row as then drawn (MUI-029, KG-08a). A pointer acts on the row under it in the frame drawn.
- **MS-39 (M).** A command on a selection shall act only once the frame showing the selection's count has been presented (MUI-029, MUI-068 CM-10). A selection changed by a revision alone changes nothing else and activates nothing.
- **MS-40 (M).** Selection shall never be in a private view (MUI-018), and its IDs are item IDs, public like the rows (MUI-033).

## 9. Order

Each step on its own branch, with Installer's review for `manyui-core`, `manyui-json` and `manyui-tui`, and FileManager's check on its screens. It comes after MUI-068's core step, since commands on a selection use its `CommandTarget`.

1. **Specification**: this draft, the owner's go, Installer's and FileManager's reviews.
2. **Core and JSON**: `Selection` with its generation, `SelectionIntent` with absolute changes, the checks and their composition across revisions (MS-04 to MS-12), `multiple` and `CommandTarget::Selection` (MS-25, MS-27). Byte-identical documents without selections.
3. **TUI**: Space, Shift moves, Ctrl+A (MS-13 to MS-17), the mark column and the count (MS-30 to MS-32), the unambiguity test with MUI-071's icons (MS-32a), line mode (MS-33). `webterminal` follows.
4. **Raster**: the four states and their goldens (MS-34).
5. **Desktop**: clicks with modifiers (MS-18, MS-19), AccessKit (MS-22, MS-35), with an atspi-probe and Orca check of `selected` and `multiselectable`.
6. **Web**: clicks, the touch mark area (MS-20), ARIA.
7. **FileManager** drops its "Marked" column.

## 10. Questions

**For the owner**

1. Should `ItemAction::Select` be renamed `Focus` before the first release, since this draft gives "selection" its usual meaning?
2. ~~In a multiselectable zone, Space toggles and is no longer the TUI's printable fallback for Page Down (MS-13). Should another printable key take that place there, for serial consoles without Page Down?~~ Decided by the owner (2026-12-26): Space selects or deselects there, and another printable key replaces it as the Page Down fallback: `f`, which collides with no other key (MS-13). No Space for a preview (MUI-068 SC-14).
3. ~~Ctrl+click (Cmd+click): this draft has it focus the row and select or deselect it (`Set`, MS-18), the common convention of Dolphin, Finder, Explorer and GTK. FileManager asked that Ctrl+arrows and Ctrl+click move the focus without selecting. Ctrl+arrows do (MS-14), since the arrows already move the focus only; but a Ctrl+click that only focuses would leave the pointer no way to add a row to the selection, as a plain click replaces it (`Only`). Is that rule right?~~ Decided by the owner (2026-12-26): yes. Ctrl+click (Cmd+click) selects or deselects the row, `Set` with the negation of what was drawn, and Ctrl+arrows only move the focus (MS-14, MS-18).

**For FileManager**

3. ~~A secondary click on a row that is not selected targets that row alone and keeps the selection (MS-26). Most desktop file managers replace the selection with that row instead. Which do your users expect?~~ Answered by FileManager (2026-12-26): it replaces the selection with that row, as Dolphin, Finder and Explorer do. MS-26 changed.
4. ~~Does a plain click replacing the selection (`Only`, MS-18) suit you, or should a plain click only focus, as the keyboard does?~~ Answered by FileManager (2026-12-26): a plain click replaces the selection (`Only` kept); Ctrl+arrows and Ctrl+click move the focus without selecting. Ctrl+arrows do (MS-14); Ctrl+click keeps the common convention of selecting, as the owner decided (question 3 for the owner).
5. ~~Do you need trees (MS-02) in the first cut, and multi-selection in tiles (MS-03) at all?~~ Answered by FileManager (2026-12-26): no trees in the first cut (MS-02 is now (C), a later stage), and no tiles, since its grid view is a presentation of a table (MUI-071).
6. ~~Is `* ` in a mark column (MS-32) readable enough in your TUI, or do you prefer `[x]` and `[ ]`, at the cost of two more columns?~~ Answered by FileManager (2026-12-26): `* `, Midnight Commander's mark, kept out of the untrusted name cell. Installer had suggested `[x]` and `[ ]`, two more columns, because MUI-071's `*` marks an executable; FileManager's choice stands, and MUI-071 changes the executable's marker instead. The test that a selected executable row is unambiguous stays (MS-32a). Later, the owner approved Installer's order (2026-12-28): the mark goes before the row's number, line mode included (MS-32, MS-33).

**For Installer**

7. ~~Is it acceptable that selection intents compose across revisions (MS-10), given that commands stay revision-bound and a selection command checks the count (MS-25)?~~ Answered by Installer (2026-12-26): yes, if selection intents are absolute, not toggles. `Toggle` became `Set { row, selected }`, taken from what was drawn, `ExtendTo` became `Range` and `Clear` became `None` (§4, MS-10, MS-11, MS-13, MS-18, MS-20, MS-22, MS-38).
8. ~~Is a selection command's `count` a sufficient check of what the person saw, or should the intent also carry a digest of the selection that the host computes and the document carries?~~ Answered by Installer (2026-12-26): neither; a host selection generation in the mark, echoed by `CommandTarget::Selection { count, generation }` and refused if stale (MS-07a, MS-25). The host's confirmation listing the targets stays the real safeguard (IA-04).

## 11. References

- [Modified keys and row context menus](modified-keys-menu.md) (MUI-068, on its own branch): `CommandTarget`, the menu's title, the reveal rule for menu keys, the TUI's receivable keys.
- [Desktop adopter](desktop-adopter.md), §2.4 (MUI-061, IA-01 to IA-29) and §2.5 (MUI-062).
- Row icons, thumbnails and grid views (MUI-071, draft on branch `icons-grid-views`): the text renderers' icon markers (GV-11, GV-11a). Control instruments (MUI-056 stage 2, draft on branch `instruments-controls`): IC-14, absolute intents.
- [Text entry](text-entry.md) (MUI-048, composition of relative edits), [KMS graphical renderer](kms-graphical-renderer.md) (KG-08a).
- [Specification](../specification.md): MUI-007, MUI-009, MUI-018, MUI-022, MUI-023, MUI-024 to MUI-031, MUI-033, MUI-034.
- WAI-ARIA Authoring Practices, listbox and grid patterns (multi-select keyboard model); AccessKit 0.25.2, `multiselectable` and `selected`.

## 12. Review history

1. **Draft** (2026-12-26): MS-01 to MS-40, for the owner's go and the reviews of Installer and FileManager.
2. **Installer's review and FileManager's answers** (2026-12-26). Installer: selection intents are absolute (`Set`, `Only`, `Range`, `All`, `None`), so composing them across revisions is safe (MS-10, MS-11, MS-13, MS-15, MS-18, MS-20, MS-22, MS-38); a selection generation replaces a digest (MS-07a, MS-25). FileManager: a secondary click on an unselected row replaces the selection (MS-26); a plain click replaces it, and Ctrl with a move only moves the focus (MS-14, MS-18), with Ctrl+click left to the owner (question 3); trees later (MS-02 now (C)), no tiles (MS-03); `* ` kept as the mark (MS-32), with the unambiguity test (MS-32a) and MUI-071's executable marker changed. Installer uses none of `Table`, `Align` or `Shortcut` in its projection, so nothing here breaks it.
3. **The owner's decisions** (2026-12-26): `f` replaces Space as the TUI's printable Page Down in a multiselectable widget (MS-13, question 2); Ctrl+click selects or deselects, Ctrl+arrows only move the focus (MS-14, MS-18, question 3).
4. **The owner approved Installer's order (2026-12-28)**: the selection mark `* ` goes before the row's number in every text renderer, line mode included, so that a row reads `> * 4) / name` (focus mark, selection mark, number, icon marker, name). MS-33 changes (line mode printed `*` after the number), MS-32 gives the order with numbered examples, and MS-32a's goldens follow it. Installer's reason: after the number, two one-character marks would stand side by side, and the TUI and line mode share one layout.
