<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Group presentations: rows and panels (MUI-077, draft)

Status: **draft**, asked by the owner (2026-12-28) for the playground, instrument panels on a 7" screen and FileManager; reviewed by FileManager and Installer (2026-12-28), whose corrections are folded in. The owner decided questions 1 to 3 (2026-12-31). Not approved, not implemented. Requirements RP-01 to RP-40, with RP-07a, RP-10a, RP-11a, RP-18a, RP-23a and RP-23b. DesktopApp, KmsConsole and ClusterConsole are still to review (Installer did not review the raster sizes and tiles, the CSS, or AccessKit and Orca).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

Every renderer draws a group as one column: its label as a heading, then each child under the previous one (`manyui-raster` `Builder::widget_ops`, `manyui-tui`, `web`'s `<section class="manyui-group">`). Nothing in a document can say that a few short things belong on one line. Three users, raised on 2026-12-28:

1. **The playground and templates** (MUI-066, MUI-067). The owner asked how to put widgets side by side. The gallery's "Instruments" example (`manyui-template` fixture `gallery/instruments.toml`: a tank, an outlet pressure gauge and a pump LED, all in the root group) is drawn as one column at 720 and 1024 pixels wide too, most of the width empty.
2. **Instrument panels on a 7" 1024 × 600 screen** (MUI-056, and the microcontroller target drafted as MUI-076). An industrial operator panel shows several instruments per line; a column of three gauges does not fit 600 pixels of height.
3. **FileManager** (its ADR 0009, amended 2026-12-28, and its UX reference M9, after MUI-070 step 4):
   - (a) In a screen with regions, `manyui-raster` draws MUI-051 actions as full-width rows of their region (`buttons()` returns none when a document has regions, LR-10a). The path bar's "Search…" and "Go To…" are most of its 213 pixels, so the `Toolbar` region still goes into the region bar under about 640 pixels of height. It wants a line of compact buttons in its `Toolbar`.
   - (b) Its "Show" (kind) and "View" filters are `Filter` widgets, each on its own line: ManyUI has no row of widgets and no segmented choice.
   - (c) Minor: in a narrow pane, `manyui-tui` wraps the "Show" filter's line inside a `[ ]` box (`paging.rs` `wrap()` breaks at any space, and `filter_text` writes `[ ] All  [x] Images`).

What already exists, and is reused:

| Need | Already there | Where |
|---|---|---|
| A hint on a widget that changes no meaning, ignored by text renderers | `Presentation`, `Document::with_presentation`, the `presentations` object | MUI-071 §5 (GV-20, GV-26, GV-28, GV-40) |
| A layout hint the renderer clamps | The split hint | MUI-070 (LR-07, LR-28; the owner's answer of 2026-12-27) |
| Fitting one document to a phone or a computer | Width classes: compact below 600, medium to 959, expanded from 960 | MUI-044 |
| Which choices may be buttons | Actions, marked by the product, never guessed | MUI-051 |
| One choice among options narrowing a list | `Filter`, drawn as `[ ] All  [x] Drain` | MUI-046 (console widgets) |
| An instrument's smallest drawing, and its fallback | Minimum box per kind, text box below it | MUI-056 §5 (`layout/instruments.rs` `minimum_width`) |
| Regions as roles, never positions | `Toolbar`, `Navigation`, `Main`, `Aside` | MUI-070 (LR-01) |
| Shortcut hints on choices | The hint shown beside a choice's label | MUI-051, MUI-061, MUI-068 |

This draft does not reopen §2.10 of the [desktop adopter](desktop-adopter.md) ("no layout in documents"). A document says which children belong together on a line, or form a panel. It never says where, how wide, or how many per line.

## 2. Principles

- **RP-01 (M).** A group presentation shall be a hint, never a position, a size, a count of columns or a colour. It shall change no meaning: the same widgets, the same order, the same intents, the same focus order and the same reading order as the group drawn as a column. A renderer may ignore it and draw the column (RP-29).
- **RP-02 (M).** Presentations shall be opt-in. A document without a group presentation shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output, TUI output and raster goldens byte-identical (CR-01), with the one exception of RP-27 (a fix that changes output only where today's output cuts a `[ ]` box).
- **RP-03 (M).** Every renderer shall be able to fall back, item by item, to one item per line, which is today's drawing. A presentation therefore adds no refusal of a frame: a screen too small for one item per line is refused exactly as today (MUI-010, MUI-021).

## 3. Model

MUI-071's `Presentation` gains two variants for groups. No struct gains a field, and no widget is added.

```rust
#[non_exhaustive]
enum Presentation {
    Grid { detail: Option<usize> }, // MUI-071: a Table drawn as a grid of items
    Cascade,                        // MUI-071 GV-29, later
    Row,                            // MUI-077: a Group's children side by side, wrapping
    Panel,                          // MUI-077: a Group's children as tiles of one width, wrapping
}

Document::with_presentation(group: &str, Presentation::Row)  // the same mark as MUI-071
```

- **Row**: a line of short controls and facts, each as wide as its content, packed from the start side and wrapped by width: a toolbar's actions, filters, links, a pager, statuses, a search entry.
- **Panel**: a set of displays drawn as tiles of one width, as many per line as fit, so that columns line up: instruments, statuses, fields and checks.

**Rules**
- **RP-04 (M).** `Row` and `Panel` shall name a `Group` of the body that is not the root group; any other widget shall be refused (`presentation.widget`, MUI-071's code) and the root group too (`presentation.root`), so that a screen stays a column of groups and regions keep their rules (LR-04, LR-05). The group may be a region's group (MUI-070), such as a `Main` that is a panel of instruments, or any group below one.
- **RP-05 (M).** A `Row` shall hold only these children: a `Choice` marked as an action (MUI-051), a `Filter`, a `Link`, a `Pager`, a `Status` and a `TextEntry` (MUI-048). Anything else shall be refused (`presentation.child`): a group, a choice that is an option, a tree, a table, tiles, text, a warning, a field, a check, an instrument, a drawing, an untrusted block, a secret entry, a slot. A choice that is not an action is refused with `presentation.option`, so that MUI-051's options stay list rows whatever happens (§5). The check is made when the presentation is set, so a host marks its actions first: `with_presentation` before `with_action` on a row's choice is refused with `presentation.option` (Installer's review, correction E). An empty row is accepted.
- **RP-06 (M).** A `Panel` shall hold only an `Instrument`, a `Status`, a `Field` or a `Check`; anything else shall be refused (`presentation.child`). A panel therefore holds no focus zone this time: stage-1 instruments take no intent (MUI-056). An empty panel is accepted.
- **RP-07 (M).** A `Row` shall hold at most 16 children and a `Panel` at most 64 (proposed values), counted by `Document::new`'s limits (CR-05) and refused above (`presentation.count`). A row longer than that is a list, and a panel bounds what a microcontroller lays out per frame (MUI-076). Where the count depends on data, such as one status per node, a host that may exceed the limit shall leave the mark off and get the column: a document with a mark over the limit is refused whole, never drawn in part (Installer's review).
- **RP-07a (M).** Every refusal of a presentation shall name the group and, where one child causes it, that child (`DocumentError::InvalidPresentation { widget, child, problem }`, and both IDs in `manyui-json`'s error), so that a host whose children come from data knows which one to move (Installer's review).
- **RP-08 (M).** Presentations shall never nest: a `Row` or `Panel` holds no group (RP-05, RP-06). A group may carry one presentation at most (`presentation.repeated`, MUI-071's code).
- **RP-09 (S).** A host should give a `Panel` a non-empty label ("Pumping station"): it is drawn as the heading, as any group's label, and names the panel for assistive technology (RP-30). A `Row` may have an empty label, as a toolbar's line of buttons usually has; it then draws no heading and is an unnamed group.
- **RP-10 (M).** `manyui-document/1` shall write the presentation in MUI-071's top-level `presentations` object by widget ID, `{"tools": "row", "station": "panel"}`, absent when empty. A document without it encodes byte-identically, and a decoder older than this refuses one that has it (`deny_unknown_fields`, or the unknown name `presentation.name`). If MUI-071's core part has not landed first, this draft brings the enum, the mark and the object with these two variants only; MUI-071 adds `Grid` to them.
- **RP-10a (M).** The `manyui-document/1` decoder shall apply the actions, the literal marks and the full-view mark before the presentations, so that a row of actions is checked against marked actions (RP-05) and a literal or full-view refusal does not depend on the order of the members. It does so today; this makes the order a requirement, with a test (RP-36).

## 4. Conservative content

Rows and panels pack things closer. What a decision needs shall not be packed.

- **RP-11 (M).** A `Row` or `Panel` group shall not be marked literal (UT-13), nor hold a widget marked literal, such as a choice whose label is literal. `with_presentation` refuses such a group, and `with_literal` naming the group itself or a widget inside it is refused too (`presentation.literal`), so that the check holds in either order (`with_literal` accepts any widget but a slot, so the group's own mark is covered; Installer's review). A literal mark says that exact text matters to a decision, such as a file name a destructive command names (MUI-031, GV-18), and is kept in its own line, as MUI-070 never collapses a region holding literal text (LR-13). FileManager's untrusted location stays outside the row, in its `Toolbar` (§10).
- **RP-11a (M).** A host shall not put outside text (from files, the network, other people or another program: MUI-043's untrusted text) in the label, value or text of an item of a row or panel. Outside text goes in an `Untrusted` widget or an untrusted column, which a row or panel never holds (RP-05, RP-06). No mark makes a status, a choice, a link or a filter untrusted, so the core cannot check this one: it is the host's, as GV-05 makes icons the host's. (Installer's review: the first draft's `presentation.untrusted` could never occur, and is removed.)
- **RP-12 (M).** A `Warning` shall never be in a row or panel (RP-05, RP-06). It stays its own line, drawn whole, where a person reads it before deciding.
- **RP-13 (M).** A renderer shall never cut, abbreviate or hide an item of a row or panel: no ellipsis, no label replaced by an icon, no overflow menu. An item that does not fit the line's remaining width goes to the next line; an item wider than a whole line is drawn alone on its line, as it is drawn without the presentation. A compact button always shows its whole label.
- **RP-14 (M).** A `PrivateView` shall hold no presentation mark (`OnScreenError::PresentationInPrivateView`), as MUI-071's GV-38 and MUI-070's LR-35 say: on-screen content keeps its complete, unpaged view (MUI-018).
- **RP-15 (M).** A full-view document (MUI-072) shall hold no `Row` or `Panel` (`presentation.full-view`), as it holds no region (LR-15a): a screen that must be seen whole, such as Installer's erase confirmation, is drawn as the column Installer reviewed, and its fit does not depend on how many items share a line.
- **RP-16 (M).** A presentation shall never make anything activatable, enabled or reachable that is not without it, and never appear in the footer: only body groups carry it (RP-04).

Choices carry no destructive mark (LR-17), so a row cannot refuse a destructive action by its mark. A host that asks for a destructive confirmation does it on its own screen (MUI-042, MUI-072); in a row, the action keeps its whole label (RP-13) and its own focus rule (CA-04).

## 5. Compact choices and segmented filters

- **RP-17 (M).** In a `Row`, graphical renderers shall draw each action as a compact button: its whole label on one line, `[unavailable]` after it when disabled (as `choice_text` does), and its shortcut hint where the renderer shows hints for the same action drawn as a row (MUI-061, MUI-068 MK-19), never its choice ID: `manyui-raster` draws no choice ID today, and none is drawn in a row (FileManager's review; see RP-26 for why no rule needs it). Its height is one line of body text and the renderer's padding, its width its content's; on a touch screen it is at least 44 × 44 logical pixels (MUI-044, and MUI-076's touch target). Filled and ringed while focused, never a radio mark (CA-04).
- **RP-18 (M).** Actions in a `Row` are not MUI-051's trailing buttons: they are drawn in place, in their row, never moved to the bottom of the screen, and a row ends the trailing sequence as any other widget does. LR-10a's rule (no trailing buttons on a screen with regions, since they would act on a region the frame may have collapsed) does not apply to them: they belong to their region, and a pointer or focus activation of the drawn button acts only while its region is drawn (LR-10a, LR-20). A presentation shall change nothing in the routing of shortcuts (MUI-061 IA-10 to IA-15, MUI-068; `manyui-core`'s `route_shortcut` and `ShortcutRoute::Activate`): an action's shortcut in a row acts as the same action's shortcut does without the presentation, including while its region is collapsed into the region bar, since an action's route needs no focus on it. FileManager relies on Ctrl+F and Ctrl+L with its `Toolbar` collapsed below about 640 pixels of height (FileManager's review). RP-18's drawing rules are only about the drawn button.
- **RP-18a (M).** Actions in a `Row` shall not count as the screen's own actions for MUI-052's OK, on every renderer: a screen marked `with_ok()` whose only actions are in rows still draws OK, which does what Enter does. Today `web` drops OK where the screen has any action (`ts/component.ts`, about line 845) and `manyui-raster` only where it draws trailing buttons (`controller.rs`, about line 911), so FileManager's "Search…" in a toolbar row would remove OK in `web` alone. This amends MUI-052 (specification and [KMS graphical renderer §6.2](kms-graphical-renderer.md)), where the amendment is written (Installer's review, correction A). OK never acts on a row's action (CA-03).
- **RP-19 (M).** Options (choices not marked as actions) stay list rows, outside rows (RP-05). MUI-051's rule is unchanged: one answer to a question keeps the shape of a list, extensible to any number of options. One choice among a few options that narrows a list is a `Filter`, which a row may hold.
- **RP-20 (S).** In a `Row`, graphical renderers should draw a `Filter` as a segmented control: its label, then each option as a segment, the chosen one marked by more than colour (a check mark or bold and a pressed outline; MUI-030), in the options' order, mirrored in a right-to-left screen. A segmented control whose options do not fit one line wraps between segments, never inside one (RP-13). Where a renderer does not make filters operable yet (FileManager's R11), it draws the same segments without a focus stop, and the filter stays a fact on the line, as it is today.
- **RP-21 (M).** The keys shall not change. The actions of a row keep their place among the screen's choices, and filters, links and pagers their place among the focus stops, in document order: Up, Down, Tab and Shift+Tab reach them exactly as they reach the same widgets drawn as a column (MUI-022, KG-01, LR-23). A pointer acts on the item under it in the presented frame (MUI-029).
- **RP-22 (C).** Graphical renderers and the TUI could add Left and Right (mirrored in a right-to-left screen) to move to the previous or next focus stop of the same row, never leaving it and never wrapping, once the controller exposes it (MUI-022). Left and Right shall never do so while a text entry has the focus, where they move the caret (MUI-048; Installer's review, correction D). Until then, a row offers no arrow-key navigation of its own.

## 6. Per renderer

**Graphical renderers (`manyui-raster` on KMS and the desktop, MUI-076's microcontroller target, `web`)**
- **RP-23 (M).** A `Row` shall lay out its children from the start side, in document order, each as wide as its content (a text entry at least 20 characters wide, proposed, and taking the rest of its line), separated by the renderer's spacing, a line ending before an item that does not fit. A `Panel` shall lay out its children as tiles of one width, in reading order, start to end then line by line, mirrored in a right-to-left screen (UT-20): the tile width is the largest minimum width of its instruments at the screen's scale (MUI-056 §5: 200 logical pixels for a gauge, 80 for a tank, 24 for a LED), or 200 logical pixels (proposed) for a panel of statuses, fields and checks only, never wider than the column. The renderer fits as many tiles per line as the width allows, at least one, shares what is left equally among the line's tiles up to each instrument's own cap, and makes each line as tall as its tallest tile. There is no justification, alignment or span control. In the compact class this usually gives one item per line; in the medium and expanded classes, several.

At scale 1, the raster's column is capped at 828 logical pixels (`column()`, `body × 46`): three 200-pixel gauges per line. On a 7" 1024 × 600 panel at scale 2 (512 × 300 logical pixels, MUI-076's open question on the scale), two gauges fit per line and one line of gauges fits under the title, the rest scrolled; at scale 1.5 (683 × 400), three. The station example's tank, gauge and LED share one line from about 640 logical pixels wide (three 200-pixel tiles and their spacing).

- **RP-23a (S).** A `Panel` should be allowed the whole content width, beyond the text column's cap, where the renderer caps the column for line length (`manyui-raster`'s 828 logical pixels): tiles are not lines of text. A `Row` keeps the column's width.
- **RP-23b (M).** On every renderer, text renderers included, a text entry's error (MUI-048) in a row shall be drawn whole, on its own line under the row's line, never beside the next item (RP-12, RP-13; Installer's review, correction C).
- **RP-24 (M).** An instrument shall keep MUI-056's minimum box; below it, that instrument alone falls back to its text box, per instrument, never as a refused frame (MUI-056). A panel never scales an instrument below its minimum to fit one more per line.
- **RP-25 (M).** `web` shall use CSS that keeps the document order: flex wrapping for a row (`display: flex; flex-wrap: wrap`, as its filters and pagers already do) and a grid of one track width for a panel (`grid-template-columns: repeat(auto-fill, minmax(<tile>, 1fr))`), never `order`, `row-reverse`, absolute positions or a grid area, so that the DOM order, the tab order and the reading order stay the document's. It meets MUI-044 and MUI-045: no horizontal scrolling of the page at 320 CSS pixels and 200 % text, and 44 × 44 targets.

**Text renderers**
- **RP-26 (S).** In a later step (§13), `manyui-tui` and `webterminal` should put the items of a `Row` on one line when the whole line fits the width, and otherwise break before the item that does not fit, under these conditions (Installer's review, correction B):
  - items are separated by ` | `, which no item's own format uses (`filter_text` already puts two spaces between a filter's options, so two spaces between items would be ambiguous) and which screen readers and braille displays convey;
  - the two columns of the focus marker are reserved before every item, `> ` before the focused one and two spaces before the others, so that a focus move never pushes an item to another line;
  - only the focused item is in reverse video, never the whole line, and the terminal cursor is on it;
  - each item is drawn as on its own line, with its shortcut hint after it (MK-19), but without its choice ID, even where `Presentation::new` shows IDs, to save width (FileManager's review). No rule requires the ID to be drawn: MUI-001 and MUI-014 require stable IDs that adapters can inspect and keep bound to their labels, which the document still does; the console presentation (MUI-023, `Presentation::console`) already draws no ID; line mode names choices by their numbers (MUI-031) and ignores rows (RP-28). FileManager's path bar is then `  Search… [Ctrl+F] | > Go To… [Ctrl+L]`;
  - a text entry always has its own line, and an item wider than the width is drawn as today, on its own lines.

  A `Panel` is drawn as today, one item per line: a line of `name: text` pairs packed side by side reads worse in a terminal than a list. A frame with a row draws as without it where no two items fit on one line, choice IDs aside, so that 80 columns lose nothing.
- **RP-27 (M).** `manyui-tui` and `webterminal` shall never break a line inside a filter option's mark: an option's mark stays with the first piece of its label (`[x] Images`), and a filter's line breaks between options first. The rule shall come from the widget (`Widget::Filter`, its options and their marks), never from the text: `wrap()` in `paging.rs` sees only a string, and ordinary text such as `[x] Not a step` keeps today's wrapping. An option too wide for the line breaks at spaces first, and inside a word only where that word alone does not fit, as today. This applies with or without a presentation (FileManager's "Show" line, §1, 3c); it changes output only where today's output breaks a `[ ]` or `[x]` box, and Installer's screens hold no filter. Line mode wraps nothing, so it is not concerned (RP-28). (Installer's review: acceptable under these two conditions.)
- **RP-28 (M).** Line mode (`manyui-cli`) shall ignore presentations: a document prints byte-identically with and without them, every item on its own line and every choice numbered as today (MUI-031).

**Every renderer**
- **RP-29 (M).** A renderer that does not draw a presentation yet shall draw the group as a column, as today, and shall not refuse the document (GV-40). Only the decoder refuses an unknown presentation name.

## 7. Accessibility

- **RP-30 (M).** Graphical renderers shall expose a `Row` and a `Panel` as a group (AccessKit `Group`, ARIA `role="group"`), named by its label when it has one (`aria-labelledby` its heading on the web), with its children in document order as its children. They shall not set a `role_description` (LR-34a). Assistive technology reads the same sequence as without the presentation.
- **RP-31 (M).** A row of actions shall not be exposed with the `toolbar` role, even in a `Toolbar` region, for MUI-070's reason (LR-33): `toolbar` promises arrow-key navigation, which a row has only if RP-22 is done. A panel shall not be exposed as a grid, table or list box: it has no navigation of its own, and "item 2 of 3" would be a layout fact.
- **RP-32 (M).** Nothing in a row or panel shall be reachable only by pointer, and nothing shall be shown on hover only (MUI-044). The focus ring of a compact button and of a segment follows CA-04 and MUI-030.
- **RP-33 (S).** The Orca run in the VM should check that a labelled row and panel are announced as groups on entry, and that Tab and Down reach the compact buttons in the order of the column drawing.

## 8. Templates

- **RP-34 (M).** In a MUI-066 template, a presentation shall be written on its group, `presentation = "row"` or `presentation = "panel"`, as MUI-071 writes `presentation = "grid"` on a table (GV-37), and gives the document's `presentations`. It may be a parameter (GV-37), checked when the template is filled (TP-20). `GROUP`'s keys (`manyui-template` `keys.rs`) gain `presentation`. The loader applies the template's `actions` before its presentations, so that a row of actions is checked against marked actions (RP-05).
- **RP-35 (M).** The playground's "Instruments" example (MUI-067, fixture `gallery/instruments.toml`) shall be updated to put its three instruments in a labelled `Panel` under the root group, so that the web and raster tabs show them side by side from the medium class, and the line and terminal tabs show them unchanged. A second example could show a `Toolbar` region with a row of two actions and a row of two filters.

```toml
[[widget]]
type = "group"
id = "main"
label = ""

[[widget]]
in = "main"
type = "group"
id = "station"
label = "Pumping station"
presentation = "panel"

[[widget]]
in = "station"
type = "instrument"
id = "tank"
kind = "tank"
name = "Tank level"
text = { param = "tank_text" }
traits = { param = "tank" }
# then "pressure" (gauge) and "pump" (led), in = "station"
```

## 9. Tests

- **RP-36 (M).** `manyui-core` and `manyui-json`: each refusal of §3 and §4 in both orders of marks, naming the group and the offending child (RP-07a); `with_presentation` before `with_action` refused with `presentation.option` (RP-05); the literal mark on the group itself refused (RP-11); an empty row and an empty panel accepted, 16 and 64 children accepted and one more refused (RP-07); the decoder's order, actions, literals and the full-view mark before presentations, with the members written in the other order (RP-10a); round trip; `presentations` absent when empty; equality and `Debug` unchanged without a mark (CR-07).
- **RP-37 (M).** Goldens shall show that documents without a presentation are unchanged: TUI at 80 × 24 and 120 × 40, line mode, and raster at the same geometry, Installer's screens included. Line mode shall have a test that a document prints the same with and without its presentations (RP-28). The TUI shall have a test of a filter in a narrow pane that never breaks a box, and one that ordinary text such as `[x] Not a step` wraps as today (RP-27). `web` and `manyui-raster` shall have a test that a screen marked OK whose only actions are in a row still draws OK (RP-18a).
- **RP-38 (M).** New goldens: the station panel and FileManager-like toolbar row in `manyui-raster` at 360, 720 and 1024 logical pixels wide, in both schemes and both directions, and at 512 × 300 (the 7" panel at scale 2); `web` at 320, 360, 768 and 1280 CSS pixels (MUI-045); `manyui-tui` at 40, 80 and 120 columns.

## 10. FileManager's cases

- **Toolbar buttons (3a).** The path bar region holds its location (untrusted, outside any row) and a row with the actions "Search…" and "Go To…", each with its shortcut. In `manyui-raster` the row is one line of two compact buttons, about 40 logical pixels instead of two full-width rows, so the `Toolbar` keeps its place at lower heights (LR-11). Ctrl+F and Ctrl+L keep working while the `Toolbar` is collapsed into the region bar (RP-18). In the TUI at 80 columns, once RP-26 is done, `  Search… [Ctrl+F] | > Go To… [Ctrl+L]` on one line. Confirmed by FileManager (2026-12-28).
- **Kind and View on one line (3b).** A row in `Main` holding the "Show" and "View" filters, drawn as two segmented controls on one line where they fit (RP-20), each on its own line otherwise. A segmented filter is enough for "View" (List, Tree, later Icons), FileManager's answer (2026-12-28). Filters stay `Filter` widgets with their `applies_to`; when the front ends emit their intents is FileManager's R11, not this draft's.
- **The cut box (3c).** RP-27.
- **Later.** FileManager sees two more rows that RP-05 already allows: "Try Again" and "Connect As…" as a row of actions, and a row of statuses for "N items, M selected".

## 11. Won't, this time

- **RP-39 (W).** Free layout, positions, sizes, spans, alignment or justification, a count of items per line or a maximum of them, ordering different from the document's, nested scroll areas, rows in the footer, and nested presentations.
- **RP-40 (W).** A screen-level menu bar (FileManager's "View" or "Show" menu; its own request, separate), the emission of filter intents by the front ends (R11, separate), a general segmented choice that is not a filter, focusable controls in panels (instruments' stage 2), groups as tiles of a panel (a pump's LED and status in one tile), and breadcrumbs of untrusted names: a row of links for a path's components would put outside text in a row, which RP-11a forbids, and FileManager accepts it (2026-12-28).

## 12. Alternatives considered

- **A. Let renderers guess** (short siblings side by side). Refused by MUI-051's principle: the shape is stated by the product, never guessed from labels or counts.
- **B. Positions, grid areas, column counts or sizes in the document.** Refused by §2.10: layout breaks the TUI, line mode and the width classes.
- **C. One hint, `Flow`, for both uses.** Smaller, but instruments would pack by content: a gauge beside a LED beside a tank, columns that never line up from one line to the next, and one list of accepted children mixing controls and displays. Two variants keep each check short and each drawing predictable. If the owner prefers one hint, `Row` alone with `Panel`'s children allowed is the fallback, and panels lose their aligned columns.
- **D. An items-per-line cap, clamped by the renderer** (`Panel { at_most: Option<u8> }`). Set aside (RP-39): it is a column count by another name, its usual use is a look ("two by two") that differs per width, and renderers already fit by the minimum boxes. Asked of the owner (question 2).
- **E. New widgets** (`Widget::Toolbar`, `Widget::Segmented`, `Widget::Panel`). Every renderer would refuse them until it draws them (CR-02); a mark on a group falls back to the column (RP-29), as regions and grids do.
- **F. Lift LR-10a for the `Toolbar` region**, so that trailing actions become buttons there. It guesses again (trailing, at most three, short), moves them away from their place, and covers neither filters nor instruments.
- **G. Draw the `Toolbar` region as a row by itself.** A region is a role, never a position (LR-01); its content (FileManager's untrusted location) is not all row-like, and instruments in `Main` would get nothing.
- **H. Options in a row as segmented buttons.** It would undo MUI-051's decision for language and disk choices. A filter is the segmented choice; a general one is (W) (RP-40).

## 13. Order

1. This draft, reviewed by FileManager and Installer (core, JSON, TUI, line mode; done, 2026-12-28), then by DesktopApp, KmsConsole and ClusterConsole, and the owner's go.
2. `manyui-core`, `manyui-json` and `manyui-template` (Installer's review): the variants, their checks and codes naming the child (RP-07a), the decoder's order with its test (RP-10a), the template key, RP-27's unbreakable filter options in the TUI. Every renderer still draws the column (RP-29); goldens show documents without a presentation unchanged (RP-37).
3. `manyui-raster` and `manyui-desktop` (and MUI-076's microcontroller target when it exists): rows, compact buttons, segmented filters, panels, OK kept beside a row's actions (RP-18a), groups for AccessKit, then the Orca run.
4. `web` and the playground: rows and panels in CSS, OK not dropped for a row's actions (RP-18a), and the "Instruments" example updated to a panel (RP-35).
5. Later: `manyui-tui` and `webterminal`, rows sharing a line under RP-26's conditions.
6. FileManager's pilot: the path bar's row of buttons and the "Show" and "View" filters on one line, in the TUI and the window.

## 14. Open questions

**The owner**
1. ~~Does a row or panel stay within "no layout in documents" (§2.10)?~~ Decided by the owner (2026-12-31, on the coordinator's recommendation): yes, as for the split hint and grids, since it changes no meaning, text renderers may ignore it, and it carries no position, size or count (RP-01). Any later number in a presentation (a position, a size, a count) would leave that principle and needs its own decision.
2. ~~One hint or two (alternative C)? And no items-per-line cap (alternative D)?~~ Decided by the owner (2026-12-31, on the coordinator's recommendation): two hints, `Row` and `Panel`, so that each check stays short and instrument panels keep aligned columns; and no items-per-line cap (RP-39), since a cap is a column count by another name.
3. ~~Literal marks refused in rows and panels (RP-11), outside text kept out by the host (RP-11a), and rows and panels refused on full-view screens (RP-15): conservative enough, or too strict?~~ Decided by the owner (2026-12-31, on the coordinator's recommendation): kept as written, since relaxing a refusal later breaks nothing while adding one would. Installer confirms RP-11, RP-12, RP-14 and RP-15.

**Installer (core, JSON, TUI, line mode)**
4. ~~The codes and the limits of 16 and 64 (RP-04 to RP-15).~~ Answered by Installer (2026-12-28): the limits are fine; `presentation.untrusted` could never occur and is removed for a host rule (RP-11a); errors name the offending child (RP-07a); the literal mark on the group itself is refused (RP-11); a count that depends on data leaves the mark off, and empty rows and panels are accepted (RP-07); actions are marked before the presentation in code too, and the decoder's order is a requirement (RP-05, RP-10a).
5. ~~RP-27 changes the output of documents without a presentation where a filter's box was broken.~~ Answered by Installer (2026-12-28): acceptable, if the rule comes from `Widget::Filter`, never from the text, and a too-wide option still breaks at spaces first; line mode, which wraps nothing, is out of RP-27.
6. ~~RP-26: rows sharing a line in the TUI?~~ Answered by Installer (2026-12-28): yes, as a later step, with ` | ` between items, only the focused item reversed with the cursor on it, and the marker's two columns always reserved (RP-26). Also: OK is kept where the only actions are in rows (RP-18a, amending MUI-052), a text entry's error has its own line (RP-23b), and Left and Right stay the caret's in a text entry (RP-22).

**FileManager**
7. ~~Does a row cover the path bar's two actions and the "Show" and "View" filters (§10)? Is a filter as a segmented control enough for "View"?~~ Answered by FileManager (2026-12-28): yes to both (§10), with three changes: shortcut routing is unchanged, so Ctrl+F and Ctrl+L act with the `Toolbar` collapsed (RP-18); a row draws no choice ID (RP-17, RP-26); breadcrumbs of untrusted names are a deliberate won't (RP-40). It pilots at §13 step 6.

**KmsConsole (`manyui-raster`, KMS, the 7" panel)**
8. A panel beyond the text column's cap (RP-23a), the 200-pixel tile for statuses, fields and checks, and the 512 × 300 golden.

**DesktopApp (AccessKit, Orca)**
9. `Group` for rows and panels, and no `toolbar` role until arrow keys exist (RP-30, RP-31, RP-22).

**ClusterConsole (`web`)**
10. Flex wrapping and an `auto-fill` grid that keep DOM order (RP-25), and compact buttons in a row against `web`'s current buttons.

## 15. References

- [Icons and grid views](icons-grid-views.md) (MUI-071): §5, GV-20, GV-26, GV-28, GV-37, GV-38, GV-40.
- [Layout regions](layout-regions.md) (MUI-070): LR-01, LR-04, LR-05, LR-07, LR-10a, LR-11, LR-13, LR-15a, LR-17, LR-20, LR-23, LR-28, LR-33, LR-34a, LR-35.
- [Choice actions](choice-actions.md) (MUI-051): CA-03, CA-04. [KMS graphical renderer](kms-graphical-renderer.md): KG-01, §6.2 (MUI-052).
- [Instruments](instruments.md) (MUI-056) §5. [Console widgets](console-widgets.md) (MUI-046): `Filter`.
- [Document templates](document-templates.md) (MUI-066): TP-10, TP-20. [Playground](playground.md) (MUI-067).
- [Full-view documents](full-view.md) (MUI-072). [Desktop adopter](desktop-adopter.md): §2.10, CR-01 to CR-07.
- [Specification](../specification.md): MUI-001, MUI-010, MUI-014, MUI-018, MUI-021, MUI-022, MUI-023, MUI-029, MUI-030, MUI-031, MUI-043, MUI-044, MUI-045, MUI-048, MUI-052.
- The microcontroller target and touch (MUI-076, draft on branch `mcu-target`).
- Code read: `manyui-rs` main 8249789 (`Widget::Group`, the marks, `filter_text`, `manyui-template` keys), branch `icons-grid-views` ac5cae8 (`Presentation`); `manyui-raster` main 671aa46 (`layout.rs` `widget_ops`, `row`, `buttons`, `fitting_buttons`, `column`; `layout/instruments.rs` `minimum_width`; `regions.rs`); `web` (`ts/component.ts`, `ts/app.ts` width classes, `manyui-web.css`); `manyui-tui` `paging.rs` `wrap`.

## 16. Review history

1. **Draft** (2026-12-28): RP-01 to RP-40, with RP-23a, at the owner's request, for the playground, instrument panels and FileManager.
2. **FileManager's and Installer's reviews** (2026-12-28). FileManager: §10 confirmed, a segmented filter enough for "View"; shortcut routing unchanged while a region is collapsed (RP-18); no choice ID in a row (RP-17, RP-26); breadcrumbs of untrusted names a won't (RP-40). Installer: the model agreed; `presentation.untrusted` removed for a host rule (RP-11, RP-11a); refusals name the child (RP-07a); the group's own literal mark covered (RP-11); data-dependent counts and empty groups (RP-07); OK kept beside a row's actions, amending MUI-052 (RP-18a, correction A); ` | ` between items, the focused item alone reversed, the marker reserved (RP-26, correction B); a text entry's error on its own line (RP-23b, correction C); Left and Right left to the caret (RP-22, correction D); actions before presentations in code and in the decoder (RP-05, RP-10a, correction E); RP-27 by widget, breaking at spaces first, without line mode. Installer did not review the raster sizes and tiles, the CSS, or AccessKit and Orca.
3. **The owner's decisions** (2026-12-31, on the coordinator's recommendation): question 1, rows and panels stay within "no layout in documents" (RP-01); question 2, two hints, `Row` and `Panel` (alternative C set aside), and no items-per-line cap (alternative D set aside, RP-39). Question 3 (the conservative refusals) stays open for the owner; DesktopApp, KmsConsole and ClusterConsole still to review.
4. **The owner's decision on question 3** (2026-12-31, on the coordinator's recommendation): the conservative refusals stay as written (RP-11, RP-11a, RP-15); relaxing one later is not a breaking change. DesktopApp, KmsConsole and ClusterConsole still to review.
