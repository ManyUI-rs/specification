<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Multi-selection in collections (MUI-069, draft)

Status: **Draft, awaiting owner go and reviews (Installer, FileManager)**. Not approved, not implemented. Requirements MS-01 to MS-40. Drafted at the owner's request (2026-12-26) for FileManager, relayed by Installer. It pairs with MUI-068 (modified keys and row context menus), drafted the same day on its own branch, and with MUI-061 (item commands, [desktop adopter §2.4](desktop-adopter.md)).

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
- **MS-02 (S).** A `Tree` should be multiselectable with the same model. A collapsed row is selected alone: selecting a row never selects its descendants, and collapsing a row does not change the selection. The host decides what a command on a selected directory does, and its rows still held, hidden or not, stay counted.
- **MS-03 (W).** `Tiles`, this time. A treemap's `selected` stays its focus. A host that shows tiles beside a multiselectable table or tree draws the selection there (§10, question 5).

## 4. Model

```rust
// A document mark by widget ID, absent when the widget is not multiselectable.
Document::with_selection(widget, Selection)

struct Selection {
    selected: Vec<String>, // IDs of the held rows that are selected, in no order
    count: u64,            // how many rows are selected, held or not: the host's count
}

struct SelectionIntent { screen_id, revision, widget, change: SelectionChange }

enum SelectionChange {   // #[non_exhaustive]
    Toggle(String),      // Space, Ctrl+click, assistive technology's select
    Only(String),        // a plain click: this row alone; it becomes the anchor
    ExtendTo(String),    // Shift with a move or a click: from the anchor to this row
    All,                 // Ctrl+A
    Clear,               // the host's "Select none" (MS-28)
}
```

- **MS-04 (M).** A host shall make a `Table` (or `Tree`, MS-02) multiselectable with a document mark by widget ID, so that no existing struct gains a field, and a document without one keeps its construction, equality, `Debug`, screen ID, JSON, line and TUI output byte-identical (CR-01, CR-07).
- **MS-05 (M).** The core shall refuse a selection mark on a widget that is not a `Table` or, with MS-02, a `Tree` and one naming no widget of the body, both as `selection.widget`.
- **MS-06 (M).** The selection shall be host state. A renderer shall never change it itself: it draws what the document says and sends a `SelectionIntent`, and nothing changes until the host sends a revision.
- **MS-07 (M).** `selected` shall name only rows the widget holds, each once (`selection.unknown`, `selection.duplicate`), so that it holds at most 4,096 IDs whatever the table's size (MUI-026). `count` shall be at least `selected.len()` and at most the widget's `total` (`selection.count`). Rows selected outside the window are counted, not listed.
- **MS-08 (M).** A multiselectable widget shall have a selection mark even when nothing is selected (`selected` empty, `count` 0), so that multiselectable and empty are not confused.
- **MS-09 (M).** `Document::check_selection_intent` shall check the screen, that the widget is multiselectable (`NotMultiselectable`), and that a named row is held by the document drawn (`UnknownItem`). The host checks again and decides.
- **MS-10 (M).** Selection intents of one screen shall compose across revisions, as MUI-048's relative edits do: one made on an earlier revision of the same screen is accepted as long as the widget is still multiselectable and the host still has the row it names. The host applies them in order. A selection asks for nothing to be done, a command does (MS-25), and commands stay revision-bound. Without this rule, a live table (a scan, MUI-027) would refuse most Space presses.
- **MS-11 (M).** The anchor shall be the host's: `Only` and `Toggle` set it to their row, and `ExtendTo` replaces the range made by the previous `ExtendTo` from the same anchor, as file managers do. The host computes a range in its own order, so a range whose ends lie outside the window needs no list in any intent. An `ExtendTo` without an anchor acts as `Only`.
- **MS-12 (M).** No intent shall carry a list of selected rows. Selection intents name one row or none. Commands name the selection by reference and count (MS-25), so a selection of a million rows costs an intent no more than one of a single row.

**JSON.** A top-level `selections` object by widget ID, absent when empty: `"selections": {"files": {"selected": ["a1", "b7"], "count": 2}}`. `manyui-intent/1` gains the event `selection`, with `change` one of `{"toggle": "a1"}`, `{"only": "a1"}`, `{"extend_to": "b7"}`, `"all"` and `"clear"`. MUI-061's `item_commands` gains `"multiple": true`, written only when true. An older decoder refuses `selections` (`deny_unknown_fields`).

## 5. Interaction

**Keys** (in a multiselectable widget that has the focus)

- **MS-13 (M).** Space shall toggle the focused row (`Toggle`). In this zone, Space is no longer the printable fallback for Page Down (MUI-022). Page Down, and `b` for Page Up, keep paging (§10, question 2).
- **MS-14 (M).** Up, Down, Page Up, Page Down, Home and End shall move the focus only, as today.
- **MS-15 (S).** Shift with those keys should move the focus and then send `ExtendTo` for the row reached, once the controller holds it: past the window, it asks for the rows (`need`, MUI-026) and extends only when they arrive. A Linux virtual console may not report Shift with the arrows (MUI-068 MK-13). Space and the arrows alone must then be enough to select any set of rows (MS-13, MS-14).
- **MS-16 (M).** Ctrl+A shall send `All` when the widget has the focus, and stay the text entry's when an entry has it (IA-11).
- **MS-17 (M).** Escape shall keep its meaning (Cancel or Back, MUI-022, MUI-052) and never clear the selection. A host that offers "Select none" declares it as a command or an action (MS-28).

**Pointer and touch**

- **MS-18 (M).** A plain click on a row shall focus it and send `Only` for it. Ctrl+click (Cmd+click on macOS) shall focus it and send `Toggle`. Shift+click shall focus it and send `ExtendTo`. Each names the row under the pointer in the frame drawn (MUI-029).
- **MS-19 (M).** A double click, or Enter, shall activate the focused row only (MS-23). The first click of the double click is a plain click (MS-18).
- **MS-20 (M).** On touch, each row of a multiselectable widget shall show a mark area at its start that toggles the row on a tap. A tap elsewhere focuses the row as today (MUI-034). A long press opens the menu (MUI-061 IA-20); it does not start a selection mode.
- **MS-21 (S).** A drag across rows should extend the selection as Shift+click would, only from a pressed row and not on touch, where a drag scrolls.

**Assistive technology**

- **MS-22 (M).** In a multiselectable widget, AccessKit's `Click` on a row shall give `Toggle` for that row and focus it. `accesskit_atspi_common` 0.21.2 turns AT-SPI's select and deselect of a child into that `Click`, and supports neither select all nor clear, so these are reached through Ctrl+A and the host's commands.

## 6. Focus, Enter and commands

- **MS-23 (M).** Enter shall activate the focused row and never the selection. An activation does not change the selection. "Open the selected rows" is a command.
- **MS-24 (M).** A host-set `focused` (MUI-024, MUI-027) shall move the focus and leave the selection as it is.
- **MS-25 (M).** A command shall target the selection or one row (MUI-068 CM-04): `CommandTarget::Selection { count }` or `CommandTarget::Item(id)`. `check_command_intent` shall refuse a selection target whose `count` is not the document's (`StaleSelection`), and the intent is revision-bound (MUI-027), so that a command acts on the selection the person saw.
- **MS-26 (M).** The target shall be chosen by the renderer, and named in the menu's title (MUI-068 CM-04):
  - by the menu key or a shortcut: the selection if `count` > 0, otherwise the focused row;
  - by a secondary click on a selected row: the selection;
  - by a secondary click on a row that is not selected: that row alone, focused, the selection unchanged (§10, question 3).
- **MS-27 (M).** An item command shall apply to a selection only if the host says so: `ItemCommand` gains `multiple: bool`, false by default so that MUI-061's documents do not change. A command that does not apply is shown disabled in a menu on the selection (MUI-068 CM-07), and its shortcut does nothing there.
- **MS-28 (S).** A host should offer "Select all" and "Select none" as commands or actions, so that every renderer, line mode included, and every reader can reach them without Ctrl+A.
- **MS-29 (M).** A destructive command on a selection shall be confirmed by the host on a screen that gives the count and every target's whole identity, paged rather than cut (MUI-007, MUI-009, MUI-031). "And 1,234 more" is not a confirmation.

## 7. Drawing

- **MS-30 (M).** Every renderer shall draw the selection by more than colour (MUI-023, MUI-030), and the focus and the selection distinctly: a row may be focused, selected, both or neither, and each of the four looks different.
- **MS-31 (M).** Every renderer shall show the count from `Labels` ("3 selected") in the widget's header or status line whenever `count` > 0, so that rows selected outside the view are never hidden (MUI-009).
- **MS-32 (M).** `manyui-tui` and `webterminal` shall draw, in a multiselectable widget only, a two-cell mark column after the focus marker: `* ` for a selected row, two spaces otherwise. So `> * report.pdf` is focused and selected, `  * notes.txt` selected, and `>   todo.md` focused. The `*` is ASCII, within the console font. The mark is the cue, with no colour or bold, since bold marks warnings (MUI-023); reverse video stays the focus's. Column fitting (MUI-031) counts the two cells.
- **MS-33 (M).** Line mode shall print `*` after a selected row's number, and the count in the header. Changing the selection in line mode is **W** this time: a host uses its own arguments, or MS-28's commands, and line mode's two steps act on one row (IA-22).
- **MS-34 (M).** `manyui-raster` shall draw a selected row with the scheme's selection background and a check mark in a leading cell, and the focus with its outline, so that both read without colour. New goldens show the four states in each scheme.
- **MS-35 (M).** `manyui-desktop` shall set `multiselectable` on the widget's AccessKit node and `selected`, true or false, on each held row, and keep keyboard focus apart from them. The count is in the widget's description. `web` shall use `aria-multiselectable="true"` on its grid or treegrid and `aria-selected` on each row.

## 8. Limits and the reveal rule

- **MS-36 (M).** No renderer shall walk more than the rows it holds to draw or change a selection. `All` on a table of any size is one intent, and the host answers with the held rows' IDs and the total `count` (MS-07).
- **MS-37 (S).** A host should be able to refuse a selection it cannot carry out (a limit of its backend), by answering with the selection unchanged and a widget state with words (MUI-062).
- **MS-38 (M).** A key shall change the selection only for a focused row drawn whole in view: Space on a focused row not drawn whole first scrolls it into view and changes nothing, and the next press toggles (MUI-029, KG-08a). A pointer acts on the row under it in the frame drawn.
- **MS-39 (M).** A command on a selection shall act only once the frame showing the selection's count has been presented (MUI-029, MUI-068 CM-10). A selection changed by a revision alone changes nothing else and activates nothing.
- **MS-40 (M).** Selection shall never be in a private view (MUI-018), and its IDs are item IDs, public like the rows (MUI-033).

## 9. Order

Each step on its own branch, with Installer's review for `manyui-core`, `manyui-json` and `manyui-tui`, and FileManager's check on its screens. It comes after MUI-068's core step, since commands on a selection use its `CommandTarget`.

1. **Specification**: this draft, the owner's go, Installer's and FileManager's reviews.
2. **Core and JSON**: `Selection`, `SelectionIntent`, the checks and their composition across revisions (MS-04 to MS-12), `multiple` and `CommandTarget::Selection` (MS-25, MS-27). Byte-identical documents without selections.
3. **TUI**: Space, Shift moves, Ctrl+A (MS-13 to MS-17), the mark column and the count (MS-30 to MS-32), line mode (MS-33). `webterminal` follows.
4. **Raster**: the four states and their goldens (MS-34).
5. **Desktop**: clicks with modifiers (MS-18, MS-19), AccessKit (MS-22, MS-35), with an atspi-probe and Orca check of `selected` and `multiselectable`.
6. **Web**: clicks, the touch mark area (MS-20), ARIA.
7. **FileManager** drops its "Marked" column.

## 10. Questions

**For the owner**

1. Should `ItemAction::Select` be renamed `Focus` before the first release, since this draft gives "selection" its usual meaning?
2. In a multiselectable zone, Space toggles and is no longer the TUI's printable fallback for Page Down (MS-13). Should another printable key take that place there, for serial consoles without Page Down?

**For FileManager**

3. A secondary click on a row that is not selected targets that row alone and keeps the selection (MS-26). Most desktop file managers replace the selection with that row instead. Which do your users expect?
4. Does a plain click replacing the selection (`Only`, MS-18) suit you, or should a plain click only focus, as the keyboard does?
5. Do you need trees (MS-02) in the first cut, and multi-selection in tiles (MS-03) at all?
6. Is `* ` in a mark column (MS-32) readable enough in your TUI, or do you prefer `[x]` and `[ ]`, at the cost of two more columns?

**For Installer**

7. Is it acceptable that selection intents compose across revisions (MS-10), given that commands stay revision-bound and a selection command checks the count (MS-25)?
8. Is a selection command's `count` a sufficient check of what the person saw, or should the intent also carry a digest of the selection that the host computes and the document carries?

## 11. References

- [Modified keys and row context menus](modified-keys-menu.md) (MUI-068, on its own branch): `CommandTarget`, the menu's title, the reveal rule for menu keys, the TUI's receivable keys.
- [Desktop adopter](desktop-adopter.md), §2.4 (MUI-061, IA-01 to IA-29) and §2.5 (MUI-062).
- [Text entry](text-entry.md) (MUI-048, composition of relative edits), [KMS graphical renderer](kms-graphical-renderer.md) (KG-08a).
- [Specification](../specification.md): MUI-007, MUI-009, MUI-018, MUI-022, MUI-023, MUI-024 to MUI-031, MUI-033, MUI-034.
- WAI-ARIA Authoring Practices, listbox and grid patterns (multi-select keyboard model); AccessKit 0.25.2, `multiselectable` and `selected`.

## 12. Review history

1. **Draft** (2026-12-26): MS-01 to MS-40, for the owner's go and the reviews of Installer and FileManager.
