<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Initial focus chosen by the host (MUI-075, draft)

Status: **draft**, asked by FileManager (2026-12-28), relayed by the coordinator; the owner let it go to drafting. Reviewed by FileManager and Installer (2026-12-28); the owner's approval pending; DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`) pending. Not implemented. Requirements IF-01 to IF-33, with IF-06a and IF-16a.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager's browser has a sidebar of places in `Navigation` and the file table in `Main` (MUI-070). From a place in the sidebar, the person asks to forget a server. FileManager shows a question screen ("Forget Server?"), then returns to its browser. For the renderer, the browser is a new screen: it has a new screen instance ID (MUI-027), so the gate builds a new controller (`ControllerGate::replace_document`), and `DocumentController::new` puts the focus on `Document::first_focus()`, which is always the first zone of `Main`, the file table (LR-17). The person expected the focus back on the sidebar row they came from, as desktop file managers such as Dolphin do.

The host cannot say so today:

| What the host has | What it does | Why it is not enough |
|---|---|---|
| A tree's or table's `focused` (MUI-024) | Picks the row inside that widget | It never says which widget has the focus |
| `first_focus()` (LR-17) | `Main`'s first zone | Fixed; the host has no say |
| A focused choice given with the document (`new_focused`, `replace_document_focused`) | Focuses an enabled choice | Choices only; not a tree, a table, tiles or an entry |
| `set_focused_entry` (MUI-073 SI-03, not implemented) | Focuses an entry on a controller | Entries only; a controller call, so not in the document that `web` and `webterminal` receive |
| LR-19's memory of the last zone per region | F6 returns to it | The controller's state: it dies with the controller on a screen change |

This draft lets the document name the zone that gets the focus when the screen is new. The row inside a tree or table stays that widget's `focused`.

## 2. Principles

- **IF-01 (M).** The initial focus shall be the host's choice of the focus zone for a new screen, and nothing more: it moves no row, selects nothing, activates nothing and gives no intent. It is a document mark, as a region is (LR-01), not a key and not an event.
- **IF-02 (M).** The initial focus shall be opt-in. A document without it shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output, TUI output and raster goldens byte-identical (CR-01, CR-07), and every renderer shall pick its first focus exactly as today.
- **IF-03 (M).** An initial focus that cannot be honoured shall be refused when the document is built, never silently replaced by another focus (the rule of `set_focused_choice`: "focus is never moved to another choice instead"). A widget that is absent or not a focus zone, a disabled one, or a zone in a region the person collapsed is a validation error, never a fallback to `first_focus()`: the host knows each of these when it builds the document, as it knows a window's row cap. An empty collection is a zone, and is focused (IF-06). Renderers honour every initial focus the core accepts; IF-24 is the one renderer-side exception, and says why it is not a silent fallback.

## 3. Model

```rust
Document::with_initial_focus(self, widget: &str) -> Result<Document, DocumentError> // a document mark
Document::initial_focus(&self) -> Option<&str>
```

A focus zone, for this draft, is one of: a `Tree`, `Table` or `Tiles`, empty or not (IF-06); an enabled `TextEntry`, in the body or the footer; an enabled `SecretEntry`, once MUI-073 makes it a zone (SI-01, SI-02); an enabled `Choice`. These are the zones every controller already has, and the ones `first_focus()` ranks (KG-01).

**Checks in the core**

- **IF-04 (M).** `manyui-core` shall refuse an initial focus whose ID names no widget of the document, or names a widget that is not a focus zone, such as a `Group` (a region included: the host names the zone in it), a `Text`, a `Link`, a drawing area or an instrument (`initial-focus.widget`).
- **IF-05 (M).** `manyui-core` shall refuse an initial focus on a disabled `TextEntry`, `SecretEntry` or `Choice` (`initial-focus.disabled`).
- **IF-06 (M).** `manyui-core` shall accept an initial focus on a `Tree`, `Table` or `Tiles` that holds no row or tile, and the renderer shall give it the focus, with no row or tile focused: it is neither refused nor replaced by `first_focus()`. An empty collection is a zone today: `ListFocus::new` and `TileFocus::new` give one with no item focused, and `first_focus()` picks a tree or table without counting its rows. Forgetting the last server can empty FileManager's places tree; refusing would leave the host with no document to show because of its data, not a programming error, and a fallback would send the focus to `Main`, which is what this draft avoids. In an empty collection, Enter, the arrows and the item keys act on nothing and give no intent; Tab and F6 move on (Installer's review, 2026-12-28).
- **IF-06a (M).** `manyui-core` shall refuse an initial focus inside a region whose split hint has `collapsed` set (LR-31), which is how the person's own collapse comes back from their `SplitIntent` (LR-27, LR-28) (`initial-focus.collapsed`). No renderer shall expand such a region for an initial focus: that would override the person's choice without the host knowing, and the host's next `SplitHint` would contradict the screen. The host names another zone instead; FileManager puts it on the file table (FileManager's answer, 2026-12-28). A collapse the renderer makes for lack of room is not this case (IF-16).
- **IF-07 (M).** Setting the mark shall return a `Result`, its checks run when it is set and again by every later builder that adds or replaces widgets (`with_footer`, `with_region`), with the same errors, as FV-01 does, so that no order of calls gives a document whose initial focus is invalid. Setting it twice replaces it. `with_split_hint` is such a builder, for IF-06a.

- **IF-08 (M).** A `PrivateView` (a document holding a `Slot`) shall carry no initial focus (`OnScreenError::InitialFocusInPrivateView`). A private view already refuses entries (SI-24) and regions (LR-35), and a host gains nothing there that would be worth a focus of its own on a screen that shows a recovery key. Its focus stays the renderer's rule and the focused choice the host gives with it (`render_private_view(…, focused_choice, …)` in `manyui-tui`), a path this draft keeps unchanged (Installer's review, 2026-12-28).

The refusals of IF-04, IF-05 and IF-06a are one core error, `DocumentError::InitialFocus { widget, problem }`, whose `InitialFocusProblem` is `Widget`, `Disabled` or `Collapsed` (non-exhaustive), each with the code above, as `RegionProblem` gives the `region.*` codes.
- **IF-09 (M).** `manyui-document/1` shall write the mark as a top-level `"initial_focus": "<widget ID>"`, absent when none. A decoder shall refuse an empty string or a non-string (`json.shape`) and give IF-04, IF-05 and IF-06a's codes for the rest, so that decoding then encoding gives back the same bytes. An older decoder refuses the key (`deny_unknown_fields`); a host that must talk to an older `web` component leaves it out. The JSON Schema's description lists the new codes.
- **IF-10 (S).** In a MUI-066 template, the mark should be written as a top-level `initial_focus` (TP-04), a literal or `{ param = "initial_focus" }` (TP-10). It may be a parameter, as a split hint may (LR-39): where the person came from is run-time state, and the filled document is checked by the core like any other.

A full-view document (MUI-072) may carry an initial focus: on an erase confirmation, it is how a host puts the focus on Back or a safe choice (IF-20).

## 4. A new screen only

- **IF-11 (M).** When a controller is built for a document (`Controller::new`, which the gate calls for its first document and for every document with another screen ID), it shall put the focus on the document's initial focus, before `first_focus()` and before its own default. Within a tree or table, the focused row shall stay the widget's `focused`, else the controller's default row (MUI-024). For tiles, the selected tile stays the controller's (MUI-029).
- **IF-12 (M).** When a new revision of the screen on display arrives (the same screen ID, MUI-027), the controller shall ignore the initial focus, whether it is unchanged, changed or newly added, and follow the focus by ID as today. A host moves the focus on a screen already shown with `focused`, `set_focused_choice` or `set_focused_entry`, never with this mark. So a host that sends every revision whole may keep the mark in all of them, and the focus never jumps back to it. A gate built again on the same screen (`ControllerGate::new` or `new_focused`, as Installer's KMS front end does when a screen moves from graphical to cell rendering) is a new controller: without a focused choice, it starts again from the mark. A host that rebuilds a gate therefore gives the current focus: its focused choice, or a mark naming the zone that has the focus now.
- **IF-13 (M).** The order of precedence on a new screen shall be: the host's focused choice given with the document (`new_focused`, or `replace_document_focused` and `replace_document_focused_by` with another screen ID), then the initial focus, then `first_focus()` (LR-17), then the renderer's own first focus (KG-01). This extends what `first_focus()`'s documentation already says: "a host's focus still takes precedence". The focused choice is the current state; the mark is a starting point.
- **IF-14 (M).** When a document with an initial focus starts a new screen, a focused choice `Some(id)` given by the host shall win over the mark, whatever the mark names (IF-13), and is checked as today (`GateError::UnknownChoice` for an ID that is not an enabled choice). A different choice is a normal state, never a conflict: a gate rebuilt on the same screen after the person moved the selection, with the mark kept as IF-12 allows, gets exactly that. A focused choice of `None` shall mean "no choice from the host": the initial focus stands, and `None` clears nothing. On a document without the mark, `None` keeps today's meaning (IF-02). The documentation of `new_focused`, `replace_document_focused` and `replace_document_focused_by`, which says "`None` focuses no choice", shall say so for a marked document (Installer's review, 2026-12-28).
- **IF-15 (M).** `set_focused_choice` and `set_focused_entry`, called on a controller after it was built, shall keep their meaning: they move the focus on the screen shown, and the initial focus is never applied again.

## 5. Regions

- **IF-16 (M).** When the initial focus is in a region that the renderer collapsed by itself for lack of room, with no intent from the person (collapsed into the region bar one at a time, or behind the menu button in `web`'s compact class), the renderer shall show that region, as LR-20 and LR-21 do for a host's `focused`: one at a time, the region shown is the one holding the focus, and `Main` is collapsed into the region bar (LR-10a). The host does not see such a collapse, which depends on the room the renderer has, so it cannot avoid it, and showing the region overrides no choice of the person's. LR-13 then keeps the region shown while it holds the focus.
- **IF-16a (M).** A region the person collapsed on purpose (LR-31) is a different case: the core refuses an initial focus in it (IF-06a), so no renderer meets one there, and LR-13 never has to choose between the focus and the person's collapse on a new screen. What a renderer does when a later revision collapses, on purpose, the region that holds the focus stays MUI-070's (LR-13, LR-31), not this draft's.
- **IF-17 (M).** The region that holds the initial focus shall be the active region: F6 moves to the next region from it, Shift+F6 to the previous one (LR-18), and LR-25 marks it. LR-19's memory starts with the initial focus as that region's last zone; the other regions start empty, so F6 into `Main` reaches `Main`'s first zone, `first_focus()`. An initial focus in the footer (an entry, IF-04) is in no region: the footer, last in F6's cycle (LR-18), holds the focus and keeps it in LR-19's memory, F6 moves from it to the first region, and no region title is marked; in line mode `Main` stays active (IF-26).
- **IF-18 (M).** In the stacked arrangement, and on a screen without regions, the first frame shall follow the renderer's own rule for a new screen: `manyui-raster` and the desktop open at scroll offset 0 (KG-01); `manyui-tui` keeps the focus in view, as it does after `set_focused_choice`. Where the first frame does not draw the focused row or zone whole in view, the first key that would act on it only reveals it and acts on nothing (MUI-029, KG-08, KG-08a, LR-20).

## 6. Safety

- **IF-19 (M).** Arriving at the initial focus shall activate nothing and give no intent, not even the select that a focus move onto a row gives (MUI-029, LR-22): the host named it, so it already knows. Enter shall act on it only once a frame that shows it focused has been drawn or presented (the gate's rule, MUI-022, KG-08a, KG-08c). An auto-repeated Enter, held from the question screen, never acts on the new screen (MUI-022).
- **IF-20 (M).** A host shall not name as initial focus a choice whose activation is destructive or irreversible. Choices carry no destructive mark in the core (LR-17), so the core cannot refuse it; a host whose screen holds such a choice names Back or a safe choice, or no initial focus and its own safe focus, as LR-17 says for `Main`. An item command's destructive mark (MUI-061) is not a zone and is unaffected.
- **IF-21 (W).** A destructive mark on `Choice`, so that the core could refuse IF-20's case itself, this time. If a later draft adds one, IF-20 becomes a refusal (`initial-focus.destructive`).
- **IF-22 (M).** The initial focus may be an enabled `SecretEntry` (IF-04), once MUI-073 makes it a zone: a sign-in form whose user name the host already knows puts the focus on the password, as SI-03 lets a host do with `set_focused_entry`. Installer will not use the mark for its passphrase: the field is the screen's only zone, which SI-01 already focuses, and both entries (1/2 and 2/2) share the screen ID `question/luks.passphrase`, so IF-12 would ignore the mark on the second; it keeps `set_focused_entry` (Installer's review, 2026-12-28). SI-10 applies: on a new screen, the secret's keys are dropped until a frame that shows the secret with the focus is drawn or presented, so nothing typed for the previous screen lands in it. SI-25 applies: the focus entering it is announced with the label, the role and the count, never a character.
- **IF-23 (M).** Echo and speech rules stay those of MUI-047 and SI-27, whatever has the initial focus: a document holding a `SecretEntry` keeps echo off, even while the initial focus is on a text entry beside it.
- **IF-24 (M).** Where a renderer does not make a secret entry a zone (`web`, SI-30; any renderer before it implements SI-01), it shall treat an initial focus on a secret entry as absent and keep `first_focus()`, then its own first focus. This is IF-03's one exception, and it is not a silent fallback: it depends on a fixed, documented property of the renderer (SI-30), never on the document's data, so the host knows it before it builds the document, and the same document is valid and honoured wherever a secret entry is a zone. Refusing it instead would make `web` refuse a sign-in document that every other renderer draws. The secret is never drawn as focused there. Installer is asked to confirm (§11).

## 7. Renderers and assistive technology

- **IF-25 (M).** `manyui-tui`'s `DocumentController::new` shall implement IF-11 and IF-16 to IF-18, ahead of its `first_focus()` lookup. `manyui-cells` and `webterminal` follow through `DocumentController` (MUI-035), with no code of their own. The terminal's cursor is placed as for any focus, so that speakup and braille follow it (MUI-048).
- **IF-26 (M).** `manyui-cli` (line mode) has no focus, and its numbering shall not change: no number is added, moved or removed for the initial focus, and an empty line never answers it. On a screen with regions, `active_region()` shall choose, in this order: the region the person chose (`LineOptions::active_region`), the region holding `LineOptions::focused_choice`, the region holding the initial focus, then `Main`; this is LR-37's "the region holding the focus the host set". The mark's region is skipped, and `Main` stays active, when it has no numbered item (a `TextEntry` alone in `Toolbar`, for example), so that `Main`'s choices never lose their numbers for nothing, and when the initial focus is in the footer, which is not a region. `active_region()` is stateless and cannot tell a new screen from a revision: the front end shall keep the region of the screen's first display in `LineOptions::active_region` for every later revision of that screen, so that the active region stays the person's and a mark changed in a revision never moves it (IF-12). On a screen without regions, the mark changes nothing in line mode (Installer's review, 2026-12-28).
- **IF-27 (M).** `manyui-raster`'s `RasterController::new`, and so `manyui-desktop` and `manyui-kms`, shall implement IF-11 and IF-16 to IF-18. The desktop's first accessibility tree for the new screen shall put AccessKit's focus on the zone's node (on the focused row within a tree or table), so that it is announced as any focus on a new screen is, after the window's and the screen's names. No live region and no extra announcement are added.
- **IF-28 (M).** `web` shall make the initial focus the component's focused zone on a new screen: its roving `tabindex`, so that Tab into the component lands there. It shall move the page's DOM focus to it, with `preventScroll`, only where the DOM focus was already inside the component, as it restores focus today, so that a component never takes the focus from the rest of the page. Its first frame scrolls the focused row into view as today (`scrollIntoView` with `block: "nearest"`).
- **IF-29 (S).** The Orca run in the VM should check, on FileManager's return from a question screen, that the sidebar's landmark and focused row are announced, and nothing from `Main`.

## 8. Tests

- **IF-30 (M).** `manyui-core` and `manyui-json` shall test each refusal of IF-04, IF-05, IF-06a and IF-08 with its code, an empty tree, table and tiles accepted (IF-06), IF-06a whichever of the mark and the split hint is set first, the order of builders (IF-07), a round trip of `"initial_focus"`, and that a document without the mark encodes byte-identically (IF-02).
- **IF-31 (M).** `manyui-gate` shall test: a new screen with the mark focuses it; a revision with a changed mark does not move the focus (IF-12); a gate rebuilt on the same screen with a different focused choice takes that choice (IF-12, IF-14); `None` keeps the mark on a marked document and focuses no choice on an unmarked one (IF-14); Enter before the first presented frame acts on nothing (IF-19).
- **IF-32 (M).** Each renderer shall test FileManager's case: a browser with `Navigation` and `Main`, a question screen, then the browser again with the initial focus on the places tree and its `focused` row. `manyui-tui` at 80 × 24 (one at a time: the places shown, `Main` named in the region bar) and at 120 × 40 (side by side, the places' title marked by LR-25), then F6 reaching `Main`'s first zone; `manyui-cli` with the places as the active region and the numbers unchanged, a mark in `Toolbar` on an entry alone or in the footer leaving `Main` active, and a revision with a changed mark keeping the front end's region (IF-26); `manyui-raster` goldens and the AccessKit focus node; `web` with and without DOM focus inside the component; `webterminal` by buffer parity with the TUI. Each renderer also tests an initial focus on a text entry in `Toolbar` and on a choice, IF-24's case where it applies, an initial focus on an empty tree or table on which Enter acts on nothing (IF-06), a region the renderer collapsed for lack of room shown for the focus (IF-16), and, in the core, a region the person collapsed refused (IF-06a).

- **IF-33 (W).** A scroll position in the initial focus, this time and as a non-goal: the target row may have moved or disappeared since the person left, so a saved position would point at the wrong rows. Within a tree or table, the renderer makes the widget's `focused` row visible, as it already does (MUI-027); FileManager puts `focused` on the row next to the forgotten one (FileManager's answer, 2026-12-28).

## 9. Alternatives considered

- **A. `Document::with_initial_focus` (this draft).** Explicit, in the document, so every renderer gets it, `web` and `webterminal` included; checked once by the core; one rule for every zone type. FileManager's preference.
- **B. Keep LR-19's memory when the person comes back to the same screen right after a transient screen.** Implicit, renderer-side. Not chosen: coming back is a new screen instance, whose ID MUI-027 says is not reused while an earlier event could still arrive, so the renderer would have to recognise "the same screen" by something the model does not have, or hosts would have to reuse IDs, which weakens the stale-intent check exactly when an intent from the question screen could still arrive. The renderer would also keep focus state across screens it no longer shows, from a screen whose content may have changed (the forgotten server's row is gone), each renderer would guess "transient" its own way, line mode has no such memory, and the host, which knows where the person came from, would have no say.
- **C. A controller call, `set_focused_zone`, as SI-03's `set_focused_entry`.** Not chosen: `web` and `webterminal` receive documents, not controller calls, and the gate's new-screen paths (`replace_document`, `replace_document_focused`) would each need another argument. SI-03 stays, for moves on a screen already shown.
- **D. Infer the zone from the tree's or table's `focused`.** Not chosen: every collection may carry a `focused` row (the file table does), so it is ambiguous, and it would change where the focus starts for documents that exist today, against IF-02.
- **E. Name a region, not a zone,** and let LR-19's rule pick its first zone. Not chosen for now: FileManager needs a given tree, and a region's first zone is what `first_focus()` already gives for `Main`. A could for later.
- **F. Show a region the person collapsed when the initial focus is in it,** as the first draft did through LR-13. Rejected by FileManager (2026-12-28): it overrides the person's choice without the host knowing, and the next `SplitHint`, still `collapsed`, would contradict the screen. Refused by the core instead (IF-06a).

## 10. Order

1. This draft, reviewed by Installer (core, gate, TUI, line mode) and FileManager, then by DesktopApp, KmsConsole and ClusterConsole, and the owner's go.
2. `manyui-core` and `manyui-json` with `manyui-gate` and `manyui-tui` (Installer's review): the mark and its checks (IF-04 to IF-09, with IF-06a), the gate's `None` for a marked document (IF-14), `DocumentController::new` (IF-25), `manyui-cli`'s active region (IF-26), the tests of IF-30 to IF-32; `manyui-cells` follows. Goldens show that documents without the mark are unchanged.
3. `manyui-raster` and `manyui-desktop`: `RasterController::new`, the AccessKit focus, KMS through `manyui-raster` (IF-27), then the Orca run (IF-29).
4. `webterminal` (a pin bump, with the parity test) and `web` (IF-28).
5. `manyui-template`: the `initial_focus` key (IF-10).
6. FileManager's pilot: "Forget Server" from the sidebar, back to the sidebar row, in the TUI at 80 × 24 and on the desktop.

## 11. Open questions

**Installer (core, gate, TUI, line mode)**
1. ~~Refuse a conflicting focused choice on a new screen (IF-14, `GateError::FocusConflict`), or let the focused choice win, as it does over `first_focus()` today?~~ Answered by Installer (2026-12-28): the focused choice wins, and `GateError::FocusConflict` is dropped. The focused choice is the current state, the mark a starting point (IF-13, LR-17); a gate rebuilt on the same screen meets a different choice as a normal state. `None` means "no choice from the host" for a marked document (IF-12, IF-14).
2. ~~Refuse an empty collection (IF-06, `initial-focus.empty`), or fall back to `first_focus()`? Refusal is the codebase's style, but the condition depends on the host's data.~~ Answered by FileManager (2026-12-28): refuse, never a silent fallback, for consistency with the window's row cap. Answered by Installer (2026-12-28): neither refused nor a fallback, but accepted and focused, since an empty collection is a zone today and forgetting the last server can empty the places tree (IF-06). The coordinator resolved it Installer's way, which covers FileManager's own case; FileManager agreed (2026-12-28) and withdrew its preference.
3. ~~Is the refusal in a private view (IF-08) right for your recovery-key notice, or does it need a focused choice there? Does your passphrase screen want the initial focus on its `SecretEntry` (IF-22), or do you keep `set_focused_entry` (SI-03)?~~ Answered by Installer (2026-12-28): the refusal is right, and the focused choice given with a private view stays (IF-08). The passphrase keeps `set_focused_entry`, since both entries share one screen ID; the mark on a `SecretEntry` in general is fine, SI-10 dropping keys until the first frame (IF-22).
4. ~~Line mode: is making the initial focus's region the active one (IF-26) the right reading of LR-37's "the region holding the focus the host set"?~~ Answered by Installer (2026-12-28): yes, after the person's region and the focused choice's, with `Main` kept for a region with no numbered item and for the footer, and the front end keeping the first display's region across revisions, since `active_region()` is stateless (IF-26, IF-17).

5. (Not taken up in Installer's review of 2026-12-28, still open.) Is IF-24's exception for a secret entry in `web` acceptable as drafted (the renderer keeps `first_focus()`, because a secret entry is never a zone there), or should the core refuse an initial focus on a secret entry for documents meant for `web`, which it cannot know?

**FileManager**
6. ~~Is a zone, with the row from the tree's `focused`, enough, or do you also need the scroll position of the places restored?~~ Answered by FileManager (2026-12-28): zone and row are enough; no scroll position, since the target row may have moved or disappeared, and the renderer makes the `focused` row visible as it already does (IF-33, **W**). After "Forget Server", the focus goes back to the sidebar, on the row next to the forgotten one.
7. ~~When you return to a sidebar whose region the person collapsed on purpose (LR-31), should the region be shown for the focus (IF-16, as drafted), or should you clear `collapsed` in your hint yourself, and the core refuse the combination?~~ Answered by FileManager (2026-12-28): the core refuses it (IF-06a, `initial-focus.collapsed`), and FileManager names the file table instead; a region is never expanded implicitly. A collapse the renderer makes for lack of room, which the host does not see, is shown for the focus (IF-16, IF-16a).

**DesktopApp**
8. Is AccessKit's focus on the zone's node in the first tree update (IF-27) announced by Orca after the window's name, or does it need the tree to be sent first and the focus in a second update?

**KmsConsole**
9. Should `manyui-raster` scroll an initial focus outside `Main` into view on the first frame, rather than open at offset 0 (KG-01, IF-18)?

**ClusterConsole (`web`)**
10. Is the DOM focus rule of IF-28 (moved only when it was already inside the component) right for your console, and should `webterminal` treat a secret entry as `web` does (IF-24) rather than as the TUI does (SI-19)?

## 12. Changes to other drafts, once approved

- MUI-070 LR-17: "A host's initial focus (MUI-075) or focus still takes precedence."
- MUI-070 LR-37: the active region of a new screen is the one holding its initial focus (IF-26).
- MUI-070 LR-31: a region whose hint says `collapsed` holds no initial focus (IF-06a).
- KMS graphical renderer KG-01: "The first focus is the document's initial focus (MUI-075), else unchanged: …"
- `manyui-gate`: the documentation of `new_focused`, `replace_document_focused` and `replace_document_focused_by` says that `None` is "no choice from the host" on a marked document (IF-14).
- `manyui-cli`: `active_region()`'s order gains the mark's region, after the focused choice's (IF-26).

## 13. References

- [Layout regions](layout-regions.md) (MUI-070): LR-10a, LR-13, LR-17 to LR-22, LR-25, LR-31, LR-35, LR-37, LR-39.
- [Secret input](secret-input.md) (MUI-073): SI-01 to SI-03, SI-10, SI-19, SI-24, SI-25, SI-27, SI-30. [Secret entry](secret-entry.md) (MUI-047).
- [Full-view documents](full-view.md) (MUI-072): FV-01. [Document templates](document-templates.md) (MUI-066): TP-04, TP-10.
- [KMS graphical renderer](kms-graphical-renderer.md) §6.4: KG-01, KG-08, KG-08a, KG-08c.
- [Desktop adopter](desktop-adopter.md): MUI-061, CR-01, CR-07.
- [Specification](../specification.md): MUI-022, MUI-024, MUI-026, MUI-027, MUI-029, MUI-035, MUI-048.
- `manyui-rs` main `8249789`: `Document::first_focus` (`manyui-core/src/region.rs`), `DocumentController::new` and `set_focused_choice` (`manyui-tui/src/input.rs`), `ControllerGate::replace_document*` (`manyui-gate`); `manyui-raster` main `671aa46`: `RasterController::new` (`src/controller.rs`).

## 14. Review history

1. **Draft** (2026-12-28): IF-01 to IF-32, for FileManager's request, relayed by the coordinator; option (a) of the request as the proposal, option (b) as alternative B.
2. **FileManager's review** (2026-12-28): (a), the rejection of (b), the precedence (IF-13), no select on arrival (IF-19) and new screens only (IF-12) agreed. Zone and row are enough, and a scroll position is a non-goal (IF-33, **W**). An initial focus in a region the person collapsed is refused by the core (IF-06a, `initial-focus.collapsed`, `DocumentError::InitialFocus`), never expanded (alternative F); a collapse the renderer makes for lack of room is shown for the focus (IF-16, IF-16a). Every invalid initial focus is a validation error, never a fallback (IF-03, IF-06); IF-24 says why the `web` secret-entry case is not a silent fallback, for Installer to confirm.
3. **Installer's review** (2026-12-28): option (a) agreed in principle, with two changes and three clarifications. A different focused choice given by the host wins, and `GateError::FocusConflict` is dropped; `None` means "no choice from the host" on a marked document, and a gate rebuilt on the same screen starts again from the mark unless the host gives its focus (IF-12, IF-13, IF-14). An empty collection is accepted and focused, neither refused nor replaced, and `initial-focus.empty` is dropped (IF-03, IF-06, §3's zones); FileManager had preferred a refusal, and the coordinator resolved it Installer's way, which covers FileManager's own case; FileManager agreed (2026-12-28). The private-view refusal stands, and the host's focused choice there stays (IF-08). Installer keeps `set_focused_entry` for its passphrase (IF-22). Line mode's order and its three clarifications (IF-26), and the footer (IF-17). The owner's approval pending; DesktopApp, KmsConsole and ClusterConsole pending.
4. **FileManager's agreement** (2026-12-28): FileManager withdrew its preference for refusing an empty collection, and agreed that it is accepted and focused (IF-06) and that the host's focused choice wins with no `FocusConflict` (IF-14). It keeps `initial-focus.widget`, `initial-focus.disabled` and `initial-focus.collapsed` as host programming errors (IF-04, IF-05, IF-06a).
