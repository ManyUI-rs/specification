<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Detached focus in windowed collections (MUI-027 amendment, draft)

Status: **draft**, requested by Installer and FileManager on 2026-12-28, **awaiting the owner's approval**. Not reviewed yet; KmsConsole and DesktopApp to consult (§9). Not implemented. Requirements MUI-027a to MUI-027y amend MUI-027 and complete MUI-026; nothing else in MUI-024 to MUI-031 changes.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

MUI-026 lets a `Tree` or `Table` hold a window of at most 4,096 rows of its `total`, and MUI-027 says how the focus follows a new revision: a host `focused` that changed, then the position a `need` asked for, then the focused item by ID, then "the row now at the same absolute position, or none". `ListFocus::rebase` (`manyui-core/src/focus.rs`, `manyui-rs` main `9d38ab3`) does exactly that.

`manyui-raster`'s wheel now asks for rows past the window (branch `focus-fixes`, `RasterController::wheel_need`): at the end of what is drawn, a wheel step gives `ItemAction::Need` for a block of `NEED_BLOCK` (256) rows around the next row, and leaves the focus where it is. When the host's answer no longer holds the focused row, the last rule applies: the row at the same absolute position is not held either, so the focus becomes none, `focused_item()` and `position()` are both `None`, and the next Down computes its target from `None`, which is row 0. The list jumps to the top.

FileManager browses folders of 50,000 entries and reports that this happens often for people who mix the wheel and the keyboard. Installer and FileManager both ask for a **detached focus**: the focus keeps the row the person chose, even while no window holds it.

| Today (MUI-027) | Effect | With this amendment |
|---|---|---|
| Focused item not held, its position not held | Focus none; Down goes to row 0 | Focus detached at its item and position (MUI-027a); Down goes to the next row (MUI-027f) |
| Focused item not held, its position held | The row now at that position (a deletion) | Unchanged (MUI-027b) |
| The window holds the item again | Nothing: the focus was lost | Focus back on it by ID (MUI-027l) |
| The host learns the focus is gone | Never | `ItemAction::Detach` (MUI-027o) |

## 2. Terms

- **Held rows**: the absolute positions `offset..offset + held` of the revision followed, where `held` is the number of rows the widget holds (MUI-026). An unwindowed tree or table holds `0..total`.
- **Attached focus**: the focused row is held; `focused_item()` names it. This is today's only kind of focus.
- **Detached focus**: an item ID and an absolute position in `0..total`, kept by the controller while no held row has that ID and the position is outside the held rows. `focused_item()` is `None`.
- **Detachment**: a revision followed that turns an attached focus into a detached one. It ends when the focus is attached again, or when the collection has no focus at all.

## 3. Model in the core

- **MUI-027a (M).** When a revision of the screen on display is followed and the focused item is not held, and its absolute position, clamped as MUI-027d says, lies outside the held rows, `ListFocus` shall keep the item ID and that position as a detached focus. `focused_item()` shall be `None` while it is detached, so that nothing that reads it (the gate, a host, a renderer) can act on a row it does not hold.
- **MUI-027b (M).** When the focused item, attached or detached, is not held and its position lies inside the held rows, the item was removed or moved within the window: the focus shall move to the row now at that position, as MUI-027 says today, and nothing is activated. A detached focus therefore chooses by ID first, then by position.
- **MUI-027c (M).** When a revision is followed, `ListFocus::rebase` shall decide the focus in this order: a host `focused` that changed from the previous revision (MUI-027m); the position a `need` asked for, if held, the move being applied from the detached item when MUI-027e applies; the focused item by ID, attached or detached; the row at its position, if held (MUI-027b); a detached focus at that position (MUI-027a); no focus, only when `total` is 0 or the widget is gone. Nothing is emitted by `rebase` and nothing is activated.
- **MUI-027d (M).** When the host changes `total`, a focus position at or beyond the new `total` shall be clamped to its last row (`total - 1`), as MUI-027 already does for a `need`; at `total` 0 the collection shall have no focus, attached or detached. This changes one case of today's rule: when the last rows, the focused one among them, are removed, the focus moves to the new last row instead of none, so that a following Down never restarts from row 0 (§9, question 2).
- **MUI-027e (M).** When the person moves from a detached focus (MUI-027f) and the revision that answers the `need` holds the detached item, the move shall be applied from the item's position in that revision, not from the stored one, so that rows inserted or removed above it while it was detached do not shift the move. When that revision does not hold the item, the move shall be applied from the stored position. The controller cannot see insertions above a row it does not hold; the stored position is the best it knows until a window holds the ID.

## 4. Keys and pointer

- **MUI-027f (M).** While the focus is detached, Up, Down, Page Up and Page Down shall start from its absolute position, never from the rows drawn: the target is that position minus or plus one row or one page, within `0..total`. When the target is held, the focus moves there and gives `Select` as today. When it is not, the controller shall give a `Need` for the block around the target (MUI-026, `NEED_BLOCK` centred on it), keep the focus detached and wait; the revision that holds the target attaches the focus there (MUI-027c, MUI-027e), the frame scrolls the focused row into view (KG-02, KG-05), and the renderer tells the host with the `Select` of the row reached, once a frame shows it (the raster's `tell_reached`). The view goes back to the focus, as in Finder and GNOME Files. Home and End keep their absolute targets, row 0 and the last row.
- **MUI-027g (M).** While the focus is detached, Enter (`Activate`), Left and Right in a tree (`Toggle`, `Parent`, the first child), Space in a multiselectable widget (MUI-069 MS-13), the menu key and every shortcut whose target would be the focused row (MUI-061, MUI-068 CM-04) shall act on nothing and give no intent. The core's checks refuse any such intent naming an item that is not held (`IntentError::UnknownItem`, `check_command_intent`), a second barrier the controller never reaches.
- **MUI-027h (C).** Enter, the menu key, Left and Right on a detached focus could instead ask for the window around its position (a `Need`, with no move) and act on nothing, as KG-08a and CM-05 scroll a row into view before acting: the next press acts once a frame shows the row. Not drafted as **M**: Installer's semantics say these keys do nothing (§9, question 3).
- **MUI-027i (M).** A command whose target is the selection (MUI-069 MS-26, `count` above 0) shall keep its rule while the focus is detached: the selection is host state, named by count and generation, not the focused row. With `count` 0 the target would be the focused row, and MUI-027g applies. Shift with Up, Down, Page Up and Page Down (MS-15) shall start from the detached position, as MUI-027f.
- **MUI-027j (M).** Sorting (`s`, `S`, MUI-025), Tab, Shift+Tab and F6 shall keep their meaning. Leaving the collection and coming back keeps the detached focus: the collection has the zone's focus, and no row is drawn focused.
- **MUI-027k (M).** A pointer press on a held row shall focus it and give `Select` as today (`ListFocus::focus`), which ends the detachment. A pointer names only a row the frame drew (MUI-029), so it never names the detached item.

## 5. Revisions and the host

- **MUI-027l (M).** When a revision followed holds the detached item, anywhere in its window, the focus shall be attached to it again by ID, and nothing activated: Enter acts on it only once a frame draws it (MUI-029, `ListFocus::shown`).
- **MUI-027m (M).** When a revision sets a host `focused` that changed from the previous revision (MUI-024, MUI-027), it shall end the detachment and move the focus to that row, before a pending `need` as today; no `Select` and no `Detach` are given, since the host knows. A host `focused` unchanged from the previous revision moves nothing. The selection stays as it is (MS-24).
- **MUI-027n (M).** A host shall set `focused` only to move the focus, as MUI-024 says, and not in answer to a `need`: a `focused` it sets in that revision wins over the position the person's key asked for (MUI-027c). A host that keeps the focused row only from the intents it receives needs no `focused` to follow a detached focus.

## 6. Telling the host

- **MUI-027o (M).** `ItemAction` shall gain `Detach(String)`, naming the item whose focus became detached: "no row of this widget is focused; the focus waits on this item outside the window". When a detachment happens, the controller shall give it once for that widget, after the first frame of the revision that detached it has been drawn or presented, from its release step (`RasterController::release` through `RasterKey::ReleaseHeld`, `DocumentController::release`), before the next key, as the raster's `tell_reached` gives the select of a row reached. It shall not be given for a removal inside the window (MUI-027b), for a host `focused` (MUI-027m), at `total` 0, nor when the person's own key or click on that widget has given an intent first.
- **MUI-027p (M).** `Detach` shall be a navigation, as `Select` and `Need` are: the gates (`manyui-cells`, `manyui-raster`) classify it as `KeyKind::Navigation`, accepted while the presented frame is on screen and never held as an action. It changes nothing in `can_act()`: no action key is admitted on a detached row, since none gives an intent (MUI-027g). It is never given before a frame that shows the focus gone has been presented, so a host never learns of a state the person has not seen.
- **MUI-027q (M).** `Document::check_item_intent` shall accept a `Detach` made on the same screen at the current revision or an earlier one, as selection intents (MS-10) and split intents (LR-27) compose, and refuse one from another screen (`StaleScreen`), on a widget that is not a windowed tree or table (`UnsupportedAction`), or with an empty item. It shall not require the item to be held, nor not held. A host shall apply a `Detach` only when it names the item the host holds as that widget's focus, and ignore it otherwise: a `focused` it set since, or a `Select` received after it, is newer. So a `Detach` that crosses a new revision is never lost, and never undoes a newer focus.
- **MUI-027r (M).** When the focus is attached again after a `Detach` was given, by ID (MUI-027l) or by position (MUI-027b), and not by a host `focused`, the controller shall give the `Select` of that row once, from its release step, once a frame shows it focused, so that the host knows the focus is back. Like every `Select`, it is bound to its revision; one rejected as stale is corrected by the person's next key, as today.
- **MUI-027s (M).** `manyui-intent/1` shall write it as `{"type": "detach", "item": "<item ID>"}`; the JSON Schema lists it. An older decoder refuses it (`deny_unknown_fields`), and an older host fails closed on an action it does not know (`ItemAction` is `non_exhaustive`; `manyui-app`'s `known_action` lists it once supported): such a host keeps today's behaviour and acts on no row, which is safe.

## 7. Renderers and assistive technology

- **MUI-027t (M).** While the focus is detached, no row shall be drawn focused; the collection keeps its zone's focus ring when it has the focus. A detachment shall not scroll: the wheel's anchor (`Anchor`) or the scroll offset kept by KG-05 decides the frame, and the raster's `reveal` is not set by a focus that became detached.
- **MUI-027u (M).** `manyui-tui` has no wheel today; a detachment arises there when the host moves the window by itself (a tile selected in a treemap answered without `focused`, a host's own "go to"), or answers a `need` with a window that holds neither the target nor the focused row. `DocumentController` shall follow MUI-027a to MUI-027r through `ListFocus`, give `Detach` and the `Select` of MUI-027r from `release`, and place the terminal cursor on the collection's first line, as for a collection with no focused row, so that speakup and braille follow it (MUI-048). Page Down past the window keeps its rule (a `need`, the focus waiting) and detaches nothing by itself. `manyui-cells` and `webterminal` follow through `DocumentController` (MUI-035). If the TUI later reads the wheel, it shall follow the raster's rule. Line mode (`manyui-cli`) has no focus: it prints the rows held with their numbers as today and never gives `Detach`.
- **MUI-027v (M).** While the focus is detached, the accessibility focus shall be on the tree's or table's own node, as for a collection with no focused row (MUI-075 IF-06): AccessKit's focus on the collection node in `manyui-desktop`, `aria-activedescendant` removed in `web`, the DOM focus staying on the container. No live region and no announcement of its own are added: the wheel is a pointer gesture, and announcing each window would be noise. The next arrow's row is announced once a frame shows it focused, as any focus move. The detached item has no node, since its row and its label are not held.
- **MUI-027w (M).** `web` shall follow through the core controller compiled to WebAssembly (MUI-033), give `Detach` to the host's callback, and draw no row focused while detached.

## 8. Tests and limits

- **MUI-027x (M).** `manyui-core`, `manyui-gate` and each renderer shall test:
  - wheel away, then Down: a 50,000-row table, focus on row 100, the window moved to 10,000..10,256; `focused_item()` is `None`, the detached position is 100; Down gives `Need` around 101, and the revision holding it attaches the focus to row 101 and, once shown, the `Select` of row 101; never row 0;
  - wheel away, then the window comes back holding the row: the focus is attached to it by ID with no key, Enter does nothing until a frame shows it, then activates it; `Select` is given once (MUI-027r);
  - insertion above: while detached at 100, ten rows are inserted above it; Down's answer holds the item at 110, and the focus goes to 111 (MUI-027e); and a window that does not hold the item moves from 100 (MUI-027e's second sentence);
  - deletion: the focused row removed inside the window moves the focus to the row now at its position (MUI-027b); the last rows removed clamp it to the new last row (MUI-027d); `total` 0 leaves no focus and no `Detach`;
  - host `focused` override: a changed `focused` ends the detachment, wins over a pending `need`, gives neither `Select` nor `Detach`; an unchanged one moves nothing (MUI-027m);
  - Enter, Left, Right, Space, the menu key and a row shortcut on a detached row give no intent (MUI-027g); a shortcut on a selection of `count` above 0 still gives its command (MUI-027i);
  - `Detach` given once, after the presented frame, through the gate's release and classified as navigation (MUI-027o, MUI-027p); a `Detach` from an earlier revision accepted by `check_item_intent`, one from another screen refused (MUI-027q); its JSON round trip (MUI-027s);
  - documents and key sequences that never detach the focus keep their intents, goldens and buffers byte-identical.
- **MUI-027y (W).** Not this time: a focus that follows the view (moving the focus to a drawn row when the window moves, as a pager would), which changes the person's row without their key and loses it; a `Detach` or any intent when the focus leaves a collection by Tab or F6, where the row stays the collection's focus; a mark of the detached position on a scroll bar.

## 9. Open questions

**The owner**
1. Is `ItemAction::Detach(String)` the notification you want (§10, A), rather than a `Select` with a flag (B), a reuse of an existing signal (C) or no notification (D)?
2. MUI-027d changes today's rule in one case: the focused last row removed now moves the focus to the new last row, not to none. Accept, or keep "none" there (which leaves that case's Down going to row 0)?
3. Enter, the menu key, Left and Right on a detached row: nothing (MUI-027g, Installer's semantics), or the reveal of MUI-027h (ask for the window and act on the next press, as KG-08a)?
4. `Detach` composes across revisions (MUI-027q), the third intent after MS-10 and LR-27 to leave MUI-027's revision-bound rule. Accept?

**Installer (core API)**
5. How should `ListFocus` store it? Proposed: one private enum, `None`, `Held { item, position }`, `Detached { item, position }`, in place of `item` and `position`; `focused_item()` and `position()` answer only for `Held`, as today, and a new `detached() -> Option<(&str, u64)>` gives the item and position; the position keys start from is `Held`'s or `Detached`'s. Or keep `item` and `position` and add a flag?
6. `pending` today stores an absolute target. MUI-027e needs the step and the detached item as well, to apply the move from the item's real position. Store `Pending { target, from: Option<(String, i64)> }`, or recompute from the key?
7. How does the release step learn of a detachment, since `rebase` emits nothing? A `take_notice() -> Option<ItemAction>` on `ListFocus`, read by each controller's `release` as the raster reads `pending()` for `reached`, or `rebase` returning the change?
8. `check_item_intent`'s revision exception for `Detach` (MUI-027q), or a separate `check_detach`, as `check_split_intent` is separate?
9. Should the gate expose the detached item (`ControllerGate::detached_item()`) beside `focused_item()`, for a host that acts on Enter itself (KG-08c), or is `None` enough?

**FileManager**
10. A shortcut on a selection (`count` above 0) still acts while the focus is detached (MUI-027i), as Finder's Move to Trash does. Is that what you want, or should every shortcut wait for the focus to be attached?
11. Do you send `focused` in every revision, or only to move the focus? MUI-027n asks for the latter.
12. Is the item in `Detach` enough, or do you need its last known position (a status bar's "row 12,345 of 50,000")?

**KmsConsole (`manyui-raster` on KMS)**
13. The wheel on KMS (evdev `REL_WHEEL`, `wheel_keys`) takes the same path. Should a frame show anything of a detached focus on KMS, where no screen reader runs, such as the path header or a status line, or is no focused row enough (MUI-027t)?

**DesktopApp (`manyui-desktop`, accessibility)**
14. When the focused row's node leaves the AccessKit tree and the focus goes to the table's node (MUI-027v), does Orca announce the table again? If so, is that acceptable, or should the update keep the focus where it was until the person's next key?
15. Should the table's node carry the detached item in its description, or nothing?

## 10. Alternatives for the notification

The existing intents (`manyui-core/src/intent.rs`, `9d38ab3`): `Select`, `Activate`, `Toggle` and `Parent` each name an item the window holds; `Sort`, `Need`, `Back`, `Forward`, `Follow`, `Filter` and `Page` name none. No intent says "no row is focused": leaving a collection by Tab gives nothing, and `Select` requires a held item (`holds_item`).

- **A. A new `ItemAction::Detach(String)` (recommended, MUI-027o to MUI-027s).** One meaning, named, checked; `Select` keeps "this row has the focus". It is a navigation, given once after the presented frame, so the gate's rules need no exception. Naming the item lets the host ignore one that a newer focus overtook (MUI-027q), which is what makes composing across revisions safe. A host that does not know it fails closed and keeps today's behaviour, acting on no row. Cost: one variant, one JSON action, one check.
- **B. `Select` with a detached flag** (`Select { item, detached: bool }`). Rejected: a breaking change to every match on `Select(String)`; `check_item_intent` would need an exception to `holds_item`; and a host that ignores the flag, or an older decoder that drops it, reads "this row has the focus" and acts on the old row: it fails open, exactly the case FileManager wants to stop.
- **C. Reuse an existing "no focus" signal.** None exists. `Need` is a request for data, not a focus state: a wheel's `need` whose answer still holds the focused row detaches nothing, and a key's `need` moves the focus to its target; the host cannot tell the two apart. A `Select` of nothing (`Select(String::new())`) is refused by the check, and would overload `Select`.
- **D. No notification: the host infers it** from the window it sent and the last `Select`. Rejected: the host cannot tell a key's `need` from the wheel's; adapters may coalesce revisions (MUI-027), so the host does not know which window the controller followed; MUI-027b's rule (removal inside the window) would be duplicated in every host; and the focus coming back by ID (MUI-027l) would be invisible. It costs nothing in the core, and is what hosts have today.
- **E. `Detach` without an item** (`ItemAction::Detach`, a unit variant, as `Back`). Simpler, but the host can no longer ignore a `Detach` overtaken by a newer focus, so it would have to be revision-bound, and a `Detach` rejected as stale would be lost for good: the controller gives it once, and giving it after every revision would loop with a host that answers each intent with a revision.

## 11. Implementation order

Each step on its own branch, with Installer's review of the core, gate and TUI steps.

1. **Specification**: this draft, the owner's approval, then the reviews of Installer, FileManager, KmsConsole and DesktopApp.
2. **`manyui-core`**: the detached state in `ListFocus` (question 5), the order of `rebase` (MUI-027c), the clamp (MUI-027d), the move from the item (MUI-027e, question 6), the keys (MUI-027f to MUI-027k), `ItemAction::Detach` and its check (MUI-027q, question 8), the notice read by the release steps (question 7), and the core tests of MUI-027x. `manyui-json`: the `detach` action and the schema (MUI-027s). `manyui-app`: `known_action`. `manyui-gate` and `manyui-cells`: `Detach` as navigation (MUI-027p), with the gate tests.
3. **`manyui-tui`**: `DocumentController` (MUI-027u), `release` giving `Detach` and the `Select` of MUI-027r, the cursor, and the TUI tests of MUI-027x; then a `webterminal` pin bump with the parity test.
4. **`manyui-raster`**, on top of `focus-fixes`: `release` giving `Detach` and the `Select` of MUI-027r beside `tell_reached`, no `reveal` on a detachment (MUI-027t), the wheel's anchor kept; the raster tests and goldens of MUI-027x. Then `manyui-desktop`'s AccessKit focus (MUI-027v) and an Orca run in the VM; KMS through `manyui-raster`.
5. **`web`** (MUI-027w).
6. **FileManager's pilot**: a 50,000-entry folder, the wheel then Down, on the desktop and in the TUI.

## 12. Changes to other text, once approved

- MUI-027: "if the focused item is gone, focus moves to the row now at the same absolute position, or to none" becomes "if the focused item is not held, focus moves to the row now at its absolute position when the window holds that position, else stays detached on the item and its position (MUI-027a to MUI-027e); it is none only when the collection is empty".
- MUI-026: "leaves focus where it is until a revision holding those rows arrives" gains "; from a detached focus, the keys start from its position (MUI-027f)".
- MUI-029: "focus moved by a revision (… a vanished item, a `need` answered)" gains "a detached focus attached again".
- `ItemAction` and the gates' documentation: `Detach` beside `Select` and `Need` as navigation.

## 13. References

- [Specification](../specification.md): MUI-022, MUI-024 to MUI-029, MUI-031, MUI-033, MUI-035, MUI-048, MUI-052.
- [KMS graphical renderer](kms-graphical-renderer.md) §6.4: KG-02, KG-05, KG-08, KG-08a, KG-08c, KG-08d.
- [Multi-selection](collection-multiselect.md) (MUI-069): MS-10, MS-13, MS-15, MS-24, MS-26. [Modified keys and row menus](modified-keys-menu.md) (MUI-068): CM-04, CM-05. [Layout regions](layout-regions.md) (MUI-070): LR-27. [Initial focus](initial-focus.md) (MUI-075): IF-06.
- `manyui-rs` main `9d38ab3`: `ListFocus`, `rebase`, `pending`, `position`, `focused_item` (`manyui-core/src/focus.rs`), `ItemAction` and `check_item_intent` (`manyui-core/src/intent.rs`). `manyui-raster` branch `focus-fixes`: `wheel_need`, `Anchor`, `reached`, `tell_reached`, `NEED_BLOCK` (`src/controller.rs`).

## 14. Review history

1. **Draft** (2026-12-28): MUI-027a to MUI-027y, for Installer's semantics and FileManager's two requests (the keys start from the detached position and bring the view back; the host is told). `ItemAction::Detach(String)` recommended; alternatives B to E for the owner.
