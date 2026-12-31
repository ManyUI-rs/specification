<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Pasted text never acts (MUI-079, draft)

Status: **draft for review**, written with the owner's approval (2026-12-31) after a comparison with TUI-SDK (vercel-labs/tui, Apache-2.0), cited only as prior art. Priority high. Not approved, not implemented. Requirements BP-01 to BP-26. Reviewers: Installer (core, gate, TUI), ClusterConsole (`web`, `webterminal`), DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster`, KMS) and FileManager (the standard command Paste).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

A paste is text the person brings from elsewhere. It is not a decision about the screen shown. Today the TUI cannot tell the two apart (`manyui-rs` main `3a34943`):

- `manyui-tui` never enables bracketed paste (`CSI ? 2004 h`), and no crate handles crossterm's `Event::Paste`. A test in `input.rs` says "no paste in this stage".
- Without bracketed paste, a terminal sends pasted bytes as if they were typed. crossterm 0.28 decodes CR as Enter, a tab as Tab, DEL as Backspace and an escape sequence as an arrow, a function key or Escape. `decode_key` then gives `Activate`, `NextZone`, `Back` and `Cancel`. The letters `b`, `j`, `k`, `g`, `G`, `s`, `S` and Space scroll or sort, and a bare letter bound to a non-destructive command gives a `Shortcut` (MK-12a allows one per revision).
- On a focused list, pasting `abc\r` pages up on `b`, then Enter activates the focused row. The gate in `manyui-cells` and `manyui-raster` refuses that Enter (`UnseenFocus`) only until the next presented frame. A host that draws between two events presents a frame between two pasted keys, so the Enter acts. A paste of `\r` alone, or of letters that decode to nothing followed by `\r`, acts at once. A pasted Escape cancels, since an exit passes in any state.
- In a focused text entry, `abc\r` inserts `a`, `b` and `c`. Enter is held while the edits are in flight (MUI-048), then sent once the host answers, so the paste submits the form (OK, MUI-052).
- SI-21 already expects a bracketed paste "that the host reads itself" for a secret, and SI-29 records that the TUI cannot tell a paste that the terminal does not bracket.

The other renderers are in better shape. `web` (main `6d9ee57`) turns a `paste` event on a field into one `paste` request. Line breaks become spaces, controls are removed, a paste that is too long is refused whole, and no other element listens for `paste`. `webterminal` (main `56de7b6`) listens only for `keydown`, so a paste does nothing, even in an entry. `manyui-desktop` (`gui-desktop` main `2066994`) copies but does not paste yet. KMS has no clipboard (SI-21a).

## 2. Principles

- **BP-01 (M).** A paste shall be text delivered through its own entry point, never a key. It shall never be a `DocumentKey` and never pass through `decode_key`, and no renderer shall split it into key events.
- **BP-02 (M).** A paste shall never activate, confirm, select, cancel, go back, scroll, sort, move the focus, open a menu, choose a menu entry or give a shortcut, a standard command or an action (MUI-007, MUI-022, MUI-029). Its only possible outcome is an edit of a focused entry.
- **BP-03 (M).** When a paste arrives, the renderer shall deliver it only to a focused, enabled text entry or text area (MUI-048, MUI-059) as an edit, or to a focused secret entry (MUI-073, SI-21). Anywhere else it shall drop the paste whole, with no outcome.
- **BP-04 (M).** Nothing in `manyui-document/1` or `manyui-intent/1` shall change. A paste into an entry is the existing `Insert`. Documents, line output, TUI output and raster goldens stay byte-identical.

## 3. The TUI

- **BP-05 (M).** `manyui-tui` shall provide a guard, in the manner of `KeyboardProtocol` (MK-15), that enables bracketed paste when entered (crossterm's `EnableBracketedPaste`). It shall always disable it (`CSI ? 2004 l`) on drop, on panic (through a hook installed once), on suspend, and on every exit path that restores the terminal (MUI-018 amendment), and enable it again on resume.
- **BP-06 (M).** While the guard is entered, `KeyboardProtocol::read_event` shall return `Event::Paste` unchanged. A host shall pass each paste to the controller's paste entry point (BP-07), never to `decode_key`.
- **BP-07 (M).** `DocumentController` shall answer `route_paste() -> PasteRoute`, which carries no text: `Entry { screen_id, widget }`, `Secret { screen_id, widget }` (as SI-09's `KeyRoute`) or `Dropped`. For an entry, `paste_into_entry(&mut self, document, text)` shall give `Outcome::Entry` with one `Insert`, or nothing.
- **BP-08 (M).** When a paste goes to a text entry, the renderer shall make it one `Insert` by MUI-048's rule, as `web` does: CR LF counts as one line break, each line break becomes a space, and other controls are removed. A paste that is empty after this, or longer than 1024 bytes, shall be refused whole, never cut. `check_entry_intent` checks the insert as it checks any other. In a text area, the paste follows TA-13 and the area's own line-break rules.
- **BP-09 (M).** A paste into an entry shall count as one edit in flight (MUI-048). It shall never give, hold or release an Enter: its line breaks are text. Like a typed edit, it drops a key that was held before it.
- **BP-10 (M).** When a paste goes to a secret, SI-21 shall apply unchanged. The route names the secret, and the host reads the text from its own `Event::Paste`. The host refuses the paste whole if it is empty, longer than 1024 bytes, or holds a control character or a line break. Nothing is echoed or spoken.
- **BP-11 (M).** A paste shall be routed only once a frame that shows its entry or secret with the focus has been drawn (in the TUI) or presented (through the gate). Before that it is dropped, never queued (SI-10). In `manyui-cells`' gate, a paste into an entry is navigation, as a typed edit is.
- **BP-12 (M).** A paste shall be dropped while a row menu is open, while a private view is shown (`PrivateTerminal`, SI-24), and while the focus is on a list, tiles or a choice.
- **BP-13 (M).** A bracketed paste shall never give the standard command Paste (MUI-068 §7a) or any other `CommandIntent`. The standard command keeps its own key (Ctrl+V, as the renderer decodes it, SC-05) and its menu entry. A terminal turns Shift+Insert into a bracketed paste (MK-10a), so `manyui-tui` never receives Shift+Insert as Paste's key and hides that hint (MK-12).

## 4. Terminals that do not bracket

- **BP-14 (M).** The documentation shall state the limit, extending SI-29. Where the terminal ignores `CSI ? 2004 h` (some serial links and older terminals), or where the pasted text holds the end marker `ESC [ 201 ~` and the terminal does not filter it, the pasted bytes or their rest arrive as keys, and no rule of this draft can apply to them. Those keys remain under MUI-022, MUI-029, the gate and MK-12a, and a host never starts a screen with the focus on a destructive choice (IF-20, LR-17), so that Enter alone on arrival confirms nothing.
- **BP-15 (C).** A renderer could treat a burst of keys that are already waiting in the input when it reads the first one as a likely paste, and then not act on an Enter in that burst. This is question 1, off by default.

## 5. Browsers, desktop and KMS

- **BP-16 (M).** In `web`, a `paste` event shall never map to keys. It shall reach only a focused text entry, as the `paste` request, and the component shall do nothing with it anywhere else. A secret entry takes none (SI-30). This is what `web` does today, and BP-22 keeps it.
- **BP-17 (S).** `webterminal` should take the `paste` event of its screen (`text/plain` only) and route it through BP-07 in the TUI compiled to WebAssembly: one insert into a focused entry, dropped elsewhere, dropped for a secret (SI-30), and never fed to its `keydown` path.
- **BP-18 (M).** On the desktop, a paste shall come only from the platform clipboard, read on the person's paste key: Primary+V, or Shift+Insert as Paste's own key (MK-10a). It shall be read while a text entry, a text area (TA-30) or a secret (SI-17, SI-21) has the focus, as plain text, and never as synthesised key events. With any other focus, the key gives the standard command Paste where the widget declares it (SC-11), and nothing otherwise.
- **BP-19 (M).** `manyui-kms` shall produce no paste, for entries as for secrets (SI-21a).
- **BP-20 (M).** A paste into a text entry shall be spoken as an insert when the host's document arrives (MUI-048, speech). A paste into a secret is never spoken (SI-25), and a dropped paste speaks nothing. Text that assistive technology commits, such as dictation or a braille keyboard, stays typed or committed text and is not a paste.

## 6. Tests

- **BP-21 (M).** `manyui-tui` (and `manyui-cells` through the gate) shall have hostile tests. With the guard entered, `Event::Paste("abc\r")` shall give no outcome, change no focus and move no scroll on each of these: a focused list, a focused choice, tiles, a screen marked OK, an open row menu, a screen binding the bare letter `a`, and a private view. On a focused entry it shall give exactly one `Insert("abc ")`, with no Enter given, held or sent, even after the host's answer. On a focused secret it shall give `Secret`, and the host's check refuses it for its line break. A paste that arrives before the frame is drawn is dropped.
- **BP-22 (M).** `web` shall test that a paste on a list or a choice gives no request, and that a paste on an entry gives one `paste` request and no Enter. `webterminal` shall have the same test once BP-17 is done.
- **BP-23 (M).** The guard shall be tested to write `?2004h` when entered and `?2004l` on drop, from the panic hook and on suspend, and to write `?2004h` again on resume. A pty test under `tmux-256color` shall show the mode off after exit, as MK-15a's tests do.

## 7. Won't, this time

- **BP-24 (W).** The primary selection (a middle click on X11 and Wayland), dragging text into an entry, rich paste (§2.9.1 of the desktop adopter), and a paste used as type-ahead or a search in a list.
- **BP-25 (W).** Line mode. It reads lines and cannot tell a paste from typing. The Installer line frontend's rule still applies: a line received before its screen was printed is dropped, so a pasted block answers at most the screen already shown.
- **BP-26 (W).** A paste into a secret in `web` and `webterminal` (SI-30).

## 8. Alternatives considered

- **A. Bracketed paste with its own entry point (this draft).** The terminal marks the paste, so nothing depends on timing.
- **B. Keep pasted keys and rely on the gate.** Not chosen. A host that draws between events presents a frame between two pasted keys, so a pasted Enter acts.
- **C. Decode the paste as keys but drop Enter and Escape.** Not chosen. Pasted letters still scroll and fire shortcuts, an injected escape sequence still moves the focus, and the rule would filter keys instead of keeping text apart.
- **D. A timing heuristic as the main mechanism.** Not chosen. Timing is unreliable over ssh and serial links, and it penalises fast typists. It is kept as a could for terminals that do not bracket (BP-15).

## 9. Order

1. This draft, reviewed by Installer (core, gate, TUI) first, then the owner.
2. `manyui-tui`: the guard, `route_paste` and `paste_into_entry`, and the tests of BP-21 and BP-23. `manyui-cells` classifies a paste as the gate requires. The Installer TUI enters the guard (Installer's review).
3. `webterminal` (BP-17, a pin bump with the parity test), and `web`'s regression tests (BP-22).
4. `manyui-desktop`, in MUI-048's desktop stage (BP-18, DesktopApp). Nothing changes on KMS (BP-19).

## 10. Open questions

1. **Installer, DesktopApp.** Should a renderer guess a paste from a burst of keys when the terminal does not bracket (BP-15)? Fast typists, ssh and serial links that batch bytes, and screen readers or braille keyboards that send keys quickly all look like bursts. *Recommendation:* keep it a could, off by default, limited to not acting on an Enter inside a burst. Do not adopt it before a measurement on the serial console and with Orca and speakup users. Rely on BP-14's safe focus meanwhile.
2. **FileManager.** On a widget that declares the standard command Paste, should a bracketed paste give that command, discarding the text? *Recommendation:* no (BP-13). The person brought text, not a file operation. Paste stays on Ctrl+V and the row menu.
3. **Installer.** Should every host that reads crossterm events enter the guard, or only hosts with entries? *Recommendation:* every host. Without entries, the guard simply turns pasted keys into one dropped paste.
4. **ClusterConsole.** Should BP-17 (`webterminal`) be a must? *Recommendation:* keep it a should, after the TUI. Today `webterminal` drops every paste, which is safe.

## 11. References

- [Specification](../specification.md): MUI-007, MUI-022, MUI-027, MUI-029, MUI-048, MUI-052, MUI-059, MUI-072.
- [Secret input](secret-input.md) (MUI-073): SI-09, SI-10, SI-17, SI-21, SI-21a, SI-24, SI-25, SI-29, SI-30. [Secret entry](secret-entry.md) (MUI-047). [Text entry](text-entry.md) (MUI-048), sections 4 and 5.
- [Modified keys and row menus](modified-keys-menu.md) (MUI-068): MK-10a, MK-12, MK-12a, MK-15, MK-15a, MK-15b, SC-05, SC-11. [Desktop adopter](desktop-adopter.md): TA-13, TA-30. [Initial focus](initial-focus.md): IF-20.
- Code: `manyui-rs` main `3a34943`, `manyui-tui` `input.rs` (`decode_key`, `DocumentController::decode_key`, `edits_in_flight`, `held`), `kitty.rs` (`KeyboardProtocol`), `manyui-cells` `gate.rs` (`kind`), `manyui-gate` (`ControllerGate::handle`, `presented`); `web` main `6d9ee57`, `ts/component.ts` and `src/lib.rs` (`pasted`); `webterminal` main `56de7b6`, `js/terminal.js`.
- Prior art: TUI-SDK (vercel-labs/tui, Apache-2.0), compared on 2026-12-31. Nothing is taken from it.

## 12. Review history

1. **Draft** (2026-12-31): BP-01 to BP-26, written with the owner's approval.
