<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Layout regions (MUI-070, draft)

Status: **approved draft (the owner, 2026-12-26)**, reviewed by Installer and FileManager. Not implemented. Requirements LR-01 to LR-40, with LR-10a, LR-13a, LR-15a, LR-16a, LR-18a, LR-18b, LR-21a and LR-34a. DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`) are asked for their remarks too.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager, a file manager relayed by Installer, uses `manyui-core` with `manyui-tui`, and `gui-desktop`. Its main screen has the usual parts: a sidebar of places, a toolbar with a path bar, the file list, a preview pane and a status bar. On the desktop, people drag the boundaries between them.

Today a document is one column. Its groups are drawn in order, and its footer is pinned below them. Nothing says that a group is a sidebar or a preview, so no renderer can put two of them side by side, and assistive technology cannot jump between them.

What already exists, and is reused here:

| Need | Already there | Where |
|---|---|---|
| A status bar, always shown | The footer: pinned, always shown whole, never holding a collection | MUI-023, MUI-028 |
| A sidebar or a list beside its detail on wide screens | Width classes, for routed views only | MUI-044, [console engine](console-engine.md) |
| Draggable splits | Under study, with one open question | [desktop adopter](desktop-adopter.md) §2.9.6 |
| Free layout in documents | Refused | [desktop adopter](desktop-adopter.md) §2.10 |
| Moving between focus zones | Tab and Shift+Tab | MUI-022 |
| Reveal before acting | A key on something not drawn whole only reveals it | MUI-029, KG-08a, IC-57 |
| A screen too small | An explicit refusal; while refused, a front end forwards only Cancel | MUI-018, MUI-021 |

This draft takes up §2.9.6 of the desktop adopter study for every renderer. It does not reopen §2.10: a document still says what its parts are, never where they go.

## 2. Principles

- **LR-01 (M).** A region shall be a semantic role of a part of the screen (a landmark), never a position, a size or a colour. Each renderer decides how to arrange the regions in the room it has: side by side, one at a time, or stacked (§4).
- **LR-02 (M).** Regions shall be opt-in. A document without regions shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output, TUI output and raster goldens byte-identical (CR-01). The marks are empty when unused and invisible in equality and `Debug` (CR-07).
- **LR-03 (M).** Every region shall stay reachable on every renderer, including line mode. A renderer may collapse a region, never drop it silently (MUI-009).

## 3. Model

A region is a mark on a group, as literal and untrusted columns are marks (UT-13, MUI-046). No struct gains a field, and no new widget is added.

```rust
#[non_exhaustive]
enum RegionRole {
    Toolbar,    // top: a path bar, a search entry, view switches
    Navigation, // side: places, folders, sections
    Main,       // the content: the file list
    Aside,      // complementary: a preview, details of the focused item
}

Document::with_region(group: &str, RegionRole)     // a document mark, absent when none

struct SplitHint {
    pixels: Option<u16>, // the region's width in logical pixels, for graphical renderers
    cells: Option<u16>,  // the region's width in columns, for the TUI
    collapsed: bool,     // the person collapsed this region
}
Document::with_split_hint(group: &str, SplitHint)  // Navigation and Aside only; Main takes the rest

struct SplitIntent { screen_id: String, revision: Option<u64>, region: String, pixels: u16, collapsed: bool }
```

The bottom region is the existing footer. It is already pinned and always shown whole, as a status bar is, so there is no separate status role (§10, alternative C).

| Role | Conventional place | AccessKit | `web` |
|---|---|---|---|
| `Toolbar` | above the other regions, full width | `Toolbar` (AT-SPI ToolBar) | `<section aria-label>` |
| `Navigation` | the start side (left in a left-to-right screen) | `Navigation` | `<nav aria-label>` |
| `Main` | the rest | `Main` | `<main>` on the host's opt-in, else a named region (LR-33) |
| `Aside` | the end side | `Complementary` | `<aside aria-label>` |
| the footer | below the other regions, full width | `Group`, named by a new `Labels::status`, not a landmark | `<section aria-label>` |

**Rules**
- **LR-04 (M).** A region mark shall name a `Group` that is a direct child of the body's root group. Any other target shall be refused (`region.place`). Regions therefore never nest.
- **LR-05 (M).** When a document has a region, every child of the root group shall be a region, so that nothing floats between them, and exactly one shall be `Main` (`region.main`). Each role shall appear at most once (`region.duplicate`).
- **LR-06 (M).** A region's group shall have a non-empty label, which is its accessible name and the title renderers may draw (`region.label`). The label is canonical, never untrusted text (MUI-043), so that a file's content can never name a landmark.
- **LR-07 (M).** A split hint shall name a `Navigation` or `Aside` region (`split.region`). Its width is in logical pixels for graphical renderers and in columns for the TUI, each given or not and at least 1 when given (`split.extent`), and `Main` takes the rest, since sidebars keep their width when the window grows (FileManager's answer, 2026-12-26). A renderer reads the unit it draws in and uses its own default where that unit is absent. It clamps the width to a minimum for the region, 120 logical pixels or 12 columns (proposed), and to LR-10's minimum for `Main`.
- **LR-08 (M).** `manyui-document/1` shall gain a top-level `regions` object by group ID, `{"places": {"role": "navigation"}}`, and a top-level `splits` object, `{"places": {"pixels": 220, "cells": 24, "collapsed": false}}`, with `pixels` and `cells` only when given, each object absent when empty. An older decoder refuses a document that has them (`deny_unknown_fields`). `manyui-intent/1` shall gain the event `split`.
- **LR-09 (M).** Where the base direction is `rtl`, start and end shall swap (UT-20): `Navigation` goes right and `Aside` left.

## 4. Fitting to the room

A renderer chooses one arrangement for each frame:
- **side by side**: `Toolbar` on top, then `Navigation`, `Main` and `Aside` in a row, then the footer;
- **one at a time**: `Toolbar`, then one region in full width, then the footer. Each other region is collapsed to its title in a one-line region bar;
- **stacked**: every region in document order, each under its label as a heading, scrolled as one column with the footer pinned. This is exactly how groups are drawn today.

- **LR-10 (M).** `Main` shall never be collapsed. A renderer shall give it at least a minimum width before it places any other region beside it: 40 columns in `manyui-tui`, 320 logical pixels in `manyui-raster` and `manyui-desktop`, 320 CSS pixels in `web` (proposed values).
- **LR-10a (M).** In the one-at-a-time arrangement, when the focus moves to another region (LR-21), `Main` shall be collapsed into the region bar as any other region is, and drawn again when the focus comes back. LR-10 forbids collapsing `Main` for lack of room, never this. A key shall act only on the region drawn: none reaches `Main` while it is collapsed, Enter included (LR-20). (Installer's review of step 3, 2026-12-27.)
- **LR-11 (M).** When the room is short, the renderer shall collapse `Aside` first, then `Navigation`. `Toolbar` keeps its place above `Main` in every arrangement. It collapses only when it would take more than a third of the height, and never while it holds the focus.
- **LR-12 (M).** A collapsed region shall stay named on screen. The region bar shows each collapsed region's label and the key that reaches it (in the TUI, `F6 Places | Preview`; on the desktop and the web, a button per region). F6, Tab and a click on its button reach it. A click on the bar only reveals the region: it acts on nothing inside it.
- **LR-13 (M).** A renderer shall not collapse a region that holds the focus, a warning, a choice or command the host marks destructive (MUI-042, MUI-061), or text marked literal (UT-13). Where such a region cannot stand beside `Main`, the renderer shall use the stacked arrangement, so that a small screen never hides what a destructive decision needs (MUI-009).
- **LR-13a (M).** LR-13 shall apply to `Navigation`, `Aside` and `Toolbar`, never to `Main`, which LR-10 and LR-10a govern: one at a time, a `Main` holding a warning, a destructive command or literal text still gives way to the region the person moved to, and is reached again with F6 or Tab. A sidebar that LR-13 keeps makes the screen stacked where it cannot stand beside `Main`, which at 80 to 99 columns is always. (Installer's review of step 3, 2026-12-27.)
- **LR-14 (M).** Text renderers shall always be able to draw the stacked arrangement. It is also what a renderer that does not know regions yet draws, since it is today's drawing of groups: no renderer needs to refuse a document for its regions.
- **LR-15 (M).** When even the stacked arrangement cannot show the focus or the content a screen requires (MUI-012, MUI-021), the renderer shall refuse the screen with today's explicit error, which names no content (MUI-010). While it is refused, the front end shall forward only Cancel, as for every refused screen (MUI-018), and shall send no split intent. Regions add no new refusal.
- **LR-15a (M).** A screen marked full-view shall never be split into regions: the core refuses a document that has both the full-view mark and a region mark (`region.full-view`), and a renderer never draws a full-view document side by side or one at a time. Installer's erase confirmation is such a screen. The mark, `Document::with_requires_full_view()`, and the refusal are defined by MUI-072 ([full-view documents](full-view.md), FV-01 and FV-04, draft on branch `full-view`), not here.
- **LR-16 (S).** The arrangement should change only on a resize or a new revision, and when the focus moves into a collapsed region (LR-20), never on any other key, so that the screen does not jump as the person moves within a region.
- **LR-16a (M).** In `manyui-tui`, an arrangement shall be kept, for the same frame size and revision, while it shows the focus. A frame that falls back to the stacked arrangement (under LR-13, or because the arrangement could not be drawn: a region bar or a focused choice wider than its room, too little height) therefore stays stacked until the size or the revision changes, even where the focus later leaves the region that caused it. (Installer's review of step 3, 2026-12-27.)

**Per renderer** (proposed thresholds, for review):

| Renderer | Side by side | One at a time | Stacked |
|---|---|---|---|
| `manyui-tui`, `webterminal` | from 100 columns, the threshold MUI-044 uses for navigation | from 80 columns | below 80, or under LR-13 |
| `manyui-raster` on KMS | when `Main` keeps 640 logical pixels; the 960-pixel content cap applies to `Main` only | otherwise | under LR-13 |
| `manyui-desktop` | the expanded class (960 logical pixels and up, MUI-044), with draggable splits | medium and compact | under LR-13 |
| `web` | CSS grid in the expanded class; `Navigation` as a collapsible rail in medium (MUI-044) | compact: `Navigation` behind the menu button, `Aside` behind its own | under LR-13 |
| `manyui-cli` (line mode) | never | never | always (LR-37) |

In `manyui-tui` (step 3, accepted in Installer's review of 2026-12-27):

- Without a hint's `cells`, `Navigation` is 24 columns wide and `Aside` 32, so that both stand beside a 40-column `Main` from 100 columns, one column apart (LR-07, LR-10).
- The region bar is one line, after the focused row's whole text when it is pinned, and directly above the footer. It is never cut: a bar wider than the frame makes the frame stacked, where each region's label is a heading (LR-12, LR-14).
- F16 is taken as Shift+F6 only once the host says that the terminal is the Linux console (`DocumentController::set_linux_console`, for `TERM=linux`); the renderer never guesses, since F16 is Do on vt220-class terminals (LR-18b).

At 80 × 24, FileManager's screen is drawn one at a time: the path bar on top, the file list, the region bar, and the footer as the status line. F6 shows the places, F6 again the preview.

## 5. Focus between regions

- **LR-17 (M).** On a new screen with regions, the first focus shall be the first focus zone of `Main` (a tree, a table, tiles, an entry, then the choices, as KG-01 orders them), not of the region that comes first in the document. A host's focus still takes precedence. Choices carry no destructive mark, so a host whose `Main` holds a destructive or irreversible choice shall give its own focus, on Back or a safe choice (Installer's review of step 2, 2026-12-27).
- **LR-18 (M).** F6 shall move the focus to the next region that has a focus zone, in document order, the footer last, wrapping around. Shift+F6 shall move it to the previous one where the renderer receives it (LR-18a). A region with no focus zone, such as a preview holding only text, is skipped by F6 where it is drawn, and stays a landmark for assistive technology. Where it is collapsed into the region bar (one at a time), F6 and Shift+F6 shall show it read-only, so that every region the bar names can be reached (LR-12, LR-21a): its title is marked as the region shown (LR-25) and the bar no longer names it. While it is shown, nothing has the focus, in it or in any other region: a focus remembered in `Main` stays state, never the focused choice for any key. Enter and every other key act on nothing; the scroll keys scroll it; F6 and Shift+F6 move on; Tab and Shift+Tab move to the next, or previous, focus zone in another region, whose region becomes the one shown, and LR-20 holds every key but moves, Cancel and Interrupt until a frame has shown it. A new revision that still holds the region keeps it shown; otherwise the focus goes back to `Main`. In line mode (LR-37), such a region may be the active one: its text is printed without numbers, no number reaches `Main`'s choices, and the entry that lists the regions is still numbered. (The tmux probe of step 3, with Installer's conditions, 2026-12-27.)
- **LR-18a (M).** `manyui-tui` shall not depend on Shift+F6. F6 alone cycles through every region, so that each is reached with F6 alone; Shift+F6 acts only where the terminal reports it with xterm's modifier parameters (`ESC[17;2~`, MUI-068 MK-13). F6 arrives on the Linux virtual console (`ESC[17~`) and on vt220-class serial terminals, but Shift+F6 does not reliably: the default Linux keymap sends Shift+F1 to Shift+F10 as F11 to F20, so crossterm reports F16, and a vt100 has no F6 at all. Tab and Shift+Tab (LR-23) and line mode's numbered list (LR-37) remain. `manyui-kms` receives F6 and Shift+F6 from xkb (Installer's review, 2026-12-26).
- **LR-18b (C).** On the Linux console (`TERM=linux`), `manyui-tui` could accept F16 as Shift+F6. This draft says yes, as a COULD: F16 is outside MUI-068's `F(1)` to `F(12)`, so it can mean nothing else, and a console whose keymap is not the default merely loses the key, which LR-18a already allows for. No hint names F16. The host opts in: the renderer accepts F16 only once the host says the terminal is the Linux console.
- **LR-19 (M).** When F6 enters a region, the focus shall go to the zone that last had the focus in that region on this screen instance (the renderer's memory, by widget ID), else to its first zone. Within a tree or table, the focused row stays the controller's (MUI-024).
- **LR-20 (M).** When F6, Tab or a host's `focused` moves the focus into a region that the frame on screen does not show (collapsed, or scrolled away in the stacked arrangement), the renderer shall reveal the region and scroll the focus into view. A key that would act on it acts on nothing until a frame has shown it whole: this is MUI-029's rule, KG-08a's and IC-57's, for regions.
  *Exception in [desktop adopter](desktop-adopter.md) §5.3 (IA-18c; Installer's review, 2026-12-31; approved draft (the owner, 2026-12-31)): when the person's own move (F6, Tab, Shift+Tab or a focus shortcut) reaches a text entry or text area, a relative edit to it (`Insert`, `Backspace`, `Delete`, and MUI-048's relative caret moves) is always sent, in key order, since it is relative and commits nothing, and the reveal follows. A caret move computed from the renderer's layout (MUI-059 TA-21) still waits for a frame that shows the area, and a host's `focused` is not the person's move: the rule above holds for it unchanged.*
- **LR-21 (M).** In the one-at-a-time arrangement, the region shown shall be the one that holds the focus. Escape keeps its meaning (Back, MUI-052) and never closes a region.
- **LR-21a (M).** A host whose `Aside` previews the item focused in `Main` shall update it on each select from `Main` (MUI-029) whatever the arrangement, so that when F6 shows `Aside` one at a time, it shows the entry focused in `Main`. The renderer keeps no earlier preview of its own (FileManager's condition for 80 × 24, 2026-12-26).
- **LR-22 (M).** F6 shall be a focus move only: it activates nothing and gives no intent other than the select that focus reaching a row already gives (MUI-029). It is ignored while an input method composes and on auto-repeat (MUI-022).
- **LR-23 (M).** Tab and Shift+Tab shall keep their meaning (MUI-022): they move through every focus zone in document order, across regions, so that F6 is never the only way. Terminals that do not deliver F6 (some serial consoles) therefore lose nothing, and no printable fallback is added.
- **LR-24 (M).** F6 and Shift+F6 shall be added to the keys the gate reserves (IA-11), so that no shortcut takes them, wherever they are received. Ctrl+F6 is left to the platform's convention (the next window or document, MUI-065), and the gate never takes it.
- **LR-25 (M).** Renderers shall mark the region that holds the focus by more than colour: in the TUI, its title in reverse video between brackets (never the choice marker `> `, IC-40); in graphical renderers, its title in bold beside the focus ring of the zone.

## 6. Splits

- **LR-26 (M).** The position of a split shall be renderer state, as a menu is (IA-23): layout is the renderer's. While the person drags a boundary, nothing reaches the host.
- **LR-27 (M).** When a drag ends, or a keyboard or assistive-technology move of a splitter ends, the renderer shall send one `SplitIntent` naming the region, its new width in logical pixels and whether it is collapsed, through the gate, on the presented frame. `Document::check_split_intent` checks the screen, that the region exists and takes a hint, and that the width is at least 1. A split intent changes no decision, so it is never refused for an older revision of the same screen, never counted in flight and never held behind edits (MUI-048), and it holds nothing back.
- **LR-28 (M).** The host shall be the one that keeps the preference, per screen kind and per unit, and gives it back as a `SplitHint` in later documents. The renderer shall follow a hint that changed from the previous revision, as it follows `focused` (MUI-027), clamped as LR-07 says. Otherwise it keeps its own split. A hint never puts a region beside `Main` where the arrangement rules (LR-10, LR-11) do not.
- **LR-29 (S).** On a window resize, the renderer should keep the absolute width of `Navigation` and `Aside` and give the rest to `Main`, as file managers do. It sends no split intent for a resize: only the person's moves are reported, so a hint that has not changed does not make the split jump.
- **LR-30 (M).** A split shall be operable without dragging (WCAG 2.5.7). Graphical renderers shall expose each splitter to assistive technology (AccessKit `Splitter`, ARIA `separator` with a value, the region's width in logical pixels, with its minimum and maximum), accepting `SetValue`, `Increment` and `Decrement`. The splitter is not a Tab stop. Once a click or assistive technology has focused it, Left and Right move it by 16 logical pixels (proposed), and Enter collapses or restores its region.
- **LR-31 (S).** A person should be able to collapse `Navigation` or `Aside` on purpose, by a double click on its splitter or from the region bar. The renderer then sends a split intent with `collapsed` set, and draws the region collapsed while the host's hint says so, even where there is room.
- **LR-32 (W).** Resizing a split in the TUI, this time. `manyui-tui` takes the hint's `cells`, clamped as LR-07 says. Line mode ignores hints.

## 7. Accessibility

- **LR-33 (M).** Graphical renderers shall expose each region as a landmark named by its label, with the roles of the table in §3. `web` shall use `<main>` only when the host says the component is the page's main content (an option), since a page has one main landmark; otherwise `Main` is a named region. `Toolbar` shall not use the ARIA `toolbar` role, which promises arrow-key navigation the gate does not give, and the footer shall not use `role="status"`, a live region that would announce every revision: announcements stay those of MUI-062.
- **LR-34 (S).** The Orca run in the VM should check that landmarks are announced on entry and listed, and that F6 is announced as a move to the region's name.
- **LR-34a (M).** Graphical renderers shall not set an AccessKit `role_description` on a region. The pinned `accesskit_atspi_common` (0.21.2, AccessKit 0.25.2) turns any node with a role description into AT-SPI `Extended`, which would hide it as a landmark. That crate maps every landmark role (`Navigation`, `Main`, `Complementary`, `Region`, …) to one AT-SPI `Landmark` with no `xml-roles` attribute, so Orca tells landmarks apart only by name: LR-06's label is what a person hears, and it shall name the region's purpose ("Places", "Preview"), not only its content. `Toolbar` maps to AT-SPI `ToolBar`. The footer is a labelled `Group`, not a landmark: a status line is not worth a landmark on every screen (confirmed by DesktopApp from the crate's source, 2026-12-26).

## 8. Private views, secrets and entries

- **LR-35 (M).** A `PrivateView` (a document holding a `Slot`) shall hold no region mark (`OnScreenError::RegionInPrivateView`). On-screen content is shown in a complete, unpaged view (MUI-018), never beside another region and never collapsed.
- **LR-36 (M).** A `SecretEntry` shall be in `Main` or in the footer only (`region.secret`), never in a region that can be collapsed, so that the field a person types into is never hidden while they type. Echo stays off while the document holds a `SecretEntry`, whether or not its region is drawn (MUI-047). A `TextEntry` may be in any region, such as a path bar in `Toolbar`; while it has the focus, LR-13 keeps its region shown. Untrusted text keeps its marks and its escape in every region (MUI-043): a region never changes trust.

## 9. Line mode and templates

- **LR-37 (M).** Line mode shall print the regions in document order, each label as a heading, then the footer, exactly as it prints groups. It shall number the items of one region only, the active one: the region holding the focus the host set, else `Main`. The other regions are printed with their items unnumbered. MUI-031's rule, that a number never names two things, then applies to the active region, so that FileManager's places tree and file table can share a screen. A person makes another region active in two steps, as IA-22 does for commands: after the active region's items, line mode prints one more numbered entry, `Labels::regions` ("Regions"), numbered after the items so that every number on screen stays unique (MUI-031); choosing it prints a numbered list of the regions that have items, with 0 for back, and choosing a region prints the screen again with that region active and its items numbered. This is the renderer's state: it gives no intent, as F6 gives none (LR-22). It keeps the approved line syntax, with no `:region` command, and no host has to put a region choice in its footer (Installer's review, 2026-12-26).
- **LR-38 (M).** In a MUI-066 template, a region shall be written on its group, `region = "navigation"`, and gives the document's `regions`. It is structure, never a parameter (TP-10).
- **LR-39 (S).** A split hint should be a key of its group, `split = { param = "places_split" }`, and may be a parameter, since the host keeps it (LR-28). A static hint is the screen's default, which the renderer follows once.

- **LR-40 (W).** This time: a bottom panel region (an operations log, a terminal) and a split `Main` (two folders side by side, F3). FileManager needs them later; `Toolbar` with its path bar, `Navigation` for places, `Main`, `Aside` for a preview or details and the footer as status are enough for its first cut (2026-12-26).

```toml
format = "manyui-template/1"
screen_id = "browser"
title = { param = "title" }

[[widget]]
type = "group"
id = "root"
label = ""

[[widget]]
in = "root"
type = "group"
id = "bar"
label = { message = "browser.location" }
region = "toolbar"

[[widget]]
in = "bar"
type = "text_entry"
id = "path"
label = { message = "browser.path" }
value = { param = "path" }
caret = { param = "path_caret" }
max_length = 4096
enabled = true

[[widget]]
in = "root"
type = "group"
id = "places"
label = { message = "browser.places" }
region = "navigation"
split = { param = "places_split" }

[[widget]]
in = "places"
type = "table"
id = "place-list"
columns = [{ header = "Place", align = "start" }]
rows = { param = "places" }

[[widget]]
in = "root"
type = "group"
id = "files"
label = { message = "browser.files" }
region = "main"

[[widget]]
in = "files"
param = "file_list"

[[widget]]
in = "root"
type = "group"
id = "preview"
label = { message = "browser.preview" }
region = "aside"
split = { param = "preview_split" }

[[widget]]
in = "preview"
param = "preview_body"

[[footer]]
type = "text"
id = "status"
text = { param = "status" }
```

## 10. Alternatives considered

- **A. A new `Widget::Region`.** Rejected: every renderer would have to refuse it until it draws it (CR-02), whereas a mark on a group falls back to today's drawing (LR-14), and marks keep CR-07.
- **B. Grid areas or sizes in the document** (a CSS grid template, pixel widths). Refused by §2.10: they are layout, which breaks the TUI and line mode and the width classes.
- **C. A status region apart from the footer.** Rejected: the footer is already pinned and always shown whole. A second bottom part would compete with it for the last lines of a terminal.
- **D. The split as a view event outside intents**, as §2.9.6 sketched. Rejected by the owner (2026-12-27, §12, question 2): an intent gains core's check and the gate's rule on the presented frame (MUI-022), at the cost of a new event type that is never held (LR-27).
- **E. The extent in per mille** of the shared width, as the first draft had it. One unit everywhere, but a sidebar would then grow with the window, which file managers do not do. Replaced by logical pixels for graphical renderers and columns for the TUI, `Main` taking the rest (FileManager's answer, 2026-12-26). Per mille would be the fallback only if a single unit were needed everywhere, and then with a minimum size.
- **F. One window per pane** (MUI-065). It loses the side-by-side screen, and text renderers have no windows.
- **G. Routed views and MUI-044 only.** The console engine's navigation sidebar belongs to `manyui-app` routes. FileManager is not a console engine, and a preview pane is not navigation. Regions give MUI-044's "navigation sidebar" and "list beside its detail" a meaning in `manyui-core`; `manyui-app` can map its navigation onto `Navigation` later.

## 11. Order

1. This draft, reviewed by Installer (core, JSON, TUI, line mode) and FileManager, then by DesktopApp, KmsConsole and ClusterConsole, and the owner's go.
2. `manyui-core` and `manyui-json` (Installer's review): the marks, their checks and error codes, the refusal of regions on a full-view document (LR-15a, once MUI-072's mark exists), `SplitIntent` and `check_split_intent`, F6 reserved (LR-24), the first focus (LR-17). Every renderer draws the stacked arrangement (LR-14); goldens show that a document without regions is unchanged.
3. `manyui-tui` and `webterminal`: the three arrangements, the region bar, F6 and the reveal rule, F6 alone cycling and F16 on the Linux console (LR-18a, LR-18b), goldens at 80 × 24 and 120 × 40, both directions. `manyui-cli`: the active region and its two steps (LR-37).
4. `manyui-raster` and `manyui-desktop`: splits, the pointer drag, the splitter for assistive technology, landmarks, LR-29's resize rule, then the Orca run.
5. `web`: CSS grid by width class, landmarks, the `<main>` option.
6. `manyui-template`: the `region` and `split` keys (LR-38, LR-39), and an example in the playground's gallery (MUI-067).
7. FileManager's pilot: places, files and preview with the path bar and the status footer, in the TUI at 80 × 24 and on the desktop.

## 12. Open questions

**The owner**
1. ~~Does a split hint in the document stay within "no layout in documents" (§2.9.6's open question)? This draft says yes: it changes no meaning, text renderers may ignore it, and the renderer clamps it. Since FileManager's answer, the hint is a width in logical pixels (columns in the TUI) for a sidebar, never for `Main` (LR-07).~~ Answered by the owner (2026-12-27): yes. A split hint is allowed: it changes no meaning, the renderer clamps it, and text renderers may ignore it (LR-07, LR-28).
2. ~~The split as an intent that is never held (LR-27), or as a view event outside intents (alternative D)?~~ Answered by the owner (2026-12-27): an intent, `SplitIntent`, checked by core and sent through the gate on the presented frame, never held (LR-27). Alternative D is rejected.

**Installer (core, JSON, TUI, line mode)**
3. ~~Line mode numbers the active region only (LR-37). How does a person make another region active: a new line command such as `:region` (a change to the approved line syntax), a numbered list of regions in two steps as IA-22 does for commands, or a choice the host puts in the footer?~~ Answered by Installer (2026-12-26): the numbered list in two steps, as IA-22 does. It keeps the approved line syntax and numbers unique on screen (MUI-031), and it is accessible; a footer choice would make every host reimplement it. LR-37 changed.
4. ~~Are F6 and Shift+F6 delivered on the virtual and serial consoles you target? Tab covers them in any case (LR-23).~~ Answered by Installer (2026-12-26): F6 is, on the Linux VT and vt220-class serial terminals; Shift+F6 is not reliably (F16 on the default Linux keymap, no F6 on a vt100). F6 alone cycles in the TUI (LR-18a), and F16 is accepted as Shift+F6 on the Linux console as a COULD (LR-18b).
5. ~~The TUI thresholds: side by side from 100 columns, one at a time from 80, and `Main` at least 40 columns (LR-10, §4).~~ Answered by Installer (2026-12-26): fine, for its 80 × 25 VT and 80 × 24 serial console, with a full-view screen never split into regions (LR-15a).

**FileManager**
6. ~~Are `Toolbar`, `Navigation`, `Main`, `Aside` and the footer enough, or do you need a second aside, or a bottom panel such as a terminal or an operations log?~~ Answered by FileManager (2026-12-26): enough for a first cut; a bottom panel and a split `Main` later (LR-40).
7. ~~Is the extent better saved in per mille or in logical pixels (alternative E)?~~ Answered by FileManager (2026-12-26): logical pixels (columns in the TUI) for `Navigation` and `Aside`, `Main` taking the rest (LR-07, LR-08, LR-27 to LR-30, LR-32, alternative E).
8. ~~At 80 × 24, one at a time hides the preview while the file list has the focus. Is that acceptable, or should the preview take the place of the status line?~~ Answered by FileManager (2026-12-26): acceptable, if F6 moves between regions (LR-18, LR-18a) and the preview follows the focused entry when shown (LR-21a).

**DesktopApp**
9. ~~The AccessKit roles for `Toolbar` and the footer, and the AT-SPI mapping of landmark roles.~~ Answered by DesktopApp (2026-12-26), folded into §3's table and LR-34a: `Toolbar`, a labelled `Group` for the footer, `Main` for the main region, and no role description on any landmark.

**ClusterConsole (`web`)**
10. `<main>` only on the host's opt-in (LR-33), and the medium class's rail for `Navigation` with `Aside` behind a button.

## 13. References

- [Desktop adopter](desktop-adopter.md): §2.9.6 resizable panes, §2.10 refused, MUI-061 (IA-11, IA-20, IA-23), MUI-062, MUI-065, CR-01 to CR-07.
- [Console engine](console-engine.md) and MUI-044: width classes.
- [Document templates](document-templates.md) (MUI-066): TP-04, TP-10, TP-20a.
- [KMS graphical renderer](kms-graphical-renderer.md) §6.4: KG-01, KG-08a. Control instruments (MUI-056 stage 2, draft on branch `instruments-controls`): IC-40, IC-57.
- [Secret entry](secret-entry.md) (MUI-047), [text entry](text-entry.md) (MUI-048), [Unicode text](unicode-text.md) (UT-13, UT-20).
- [Full-view documents](full-view.md) (MUI-072, draft on branch `full-view`): FV-01, FV-04.
- [Specification](../specification.md): MUI-009, MUI-010, MUI-012, MUI-018, MUI-021, MUI-022, MUI-027, MUI-029, MUI-031, MUI-043.
- The parallel drafts on modified keys and context menus, and on multi-selection (MUI-068 and MUI-069), for the keys they reserve.

## 14. Review history

1. **Draft** (2026-12-26): LR-01 to LR-39, for FileManager's request relayed by Installer, at the owner's request.
2. **DesktopApp's accessibility answers** (2026-12-26): §3's table and LR-34a.
3. **Installer's review and FileManager's answers** (2026-12-26). Installer: line mode's two steps for the active region (LR-37); F6 alone in the TUI, Shift+F6 where reported, F16 on the Linux console as a COULD (LR-18, LR-18a, LR-18b, LR-24); thresholds confirmed, and a full-view screen never split (LR-15a). FileManager: the roles are enough for a first cut, a bottom panel and a split `Main` later (LR-40); split widths in logical pixels and columns (LR-07, LR-08, LR-27, LR-28, LR-30, LR-32, alternative E); the preview follows the focus (LR-21a). Installer uses none of `Table`, `Align` or `Shortcut` in its projection, so nothing here breaks it.
4. **Full-view mark moved** (2026-12-26): LR-15a now refers to MUI-072 (FV-01, FV-04), which defines the mark at Installer's request.
5. **Installer's review of step 3** (2026-12-27): the three choices the TUI made where this draft was silent, now LR-10a (`Main` collapsed one at a time while the focus is elsewhere, keys acting only on the region drawn), LR-13a (LR-13 for sidebars and `Toolbar` only) and LR-16a (a stacked fallback kept until the size or the revision changes); the TUI's default widths (24 and 32 columns), the region bar's position, and F16 on the host's opt-in (§4, LR-18b). Then the tmux probe's finding: one at a time, the region bar named a text-only preview that F6 never reached, against LR-12 and LR-21a; LR-18 now shows such a region read-only, with Installer's two conditions (Tab from it and the reveal rule, no focus anywhere while it is shown, line mode included).
