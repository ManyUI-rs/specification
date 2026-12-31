<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Pasted text never acts (MUI-079, draft)

Status: **draft for review, reviewed by Installer** (2026-12-31), who agrees with the design and whose review is folded in (§13). Written with the owner's approval (2026-12-31) after a comparison with TUI-SDK (vercel-labs/tui, Apache-2.0), cited only as prior art. Priority high. Not approved, not implemented. Requirements BP-01 to BP-26, with BP-05a, BP-05b, BP-14a and BP-23a. Reviewers still to consult: ClusterConsole (`web`, `webterminal`), DesktopApp (`manyui-desktop`, accessibility), KmsConsole (`manyui-raster`, KMS) and FileManager (the standard command Paste).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

A paste is text the person brings from elsewhere. It is not a decision about the screen shown. Today the TUI cannot tell the two apart (`manyui-rs` main `3a34943`):

- `manyui-tui` never enables bracketed paste (`CSI ? 2004 h`), and no crate handles crossterm's `Event::Paste`. A test in `input.rs` says "no paste in this stage".
- Without bracketed paste, a terminal sends pasted bytes as if they were typed. crossterm 0.28 decodes CR as Enter, a tab as Tab, DEL as Backspace and an escape sequence as an arrow, a function key or Escape. `decode_key` then gives `Activate`, `NextZone`, `Back` and `Cancel`. The letters `b`, `j`, `k`, `g`, `G`, `s`, `S` and Space scroll or sort, and a bare letter bound to a non-destructive command gives a `Shortcut` (MK-12a allows one per revision).
- On a focused list, pasting `abc\r` pages up on `b`, then Enter activates the focused row. The gate in `manyui-cells` and `manyui-raster` refuses that Enter (`UnseenFocus`) only until the next presented frame. A host that draws between two events presents a frame between two pasted keys, so the Enter acts. A paste of `\r` alone, or of letters that decode to nothing followed by `\r`, acts at once. A pasted Escape cancels, since an exit passes in any state.
- In a focused text entry, `abc\r` inserts `a`, `b` and `c`. Enter is held while the edits are in flight (MUI-048), then sent once the host answers, so the paste submits the form (OK, MUI-052).
- Installer confirmed both cases on a pseudo-terminal (2026-12-31). Without bracketing, `abc\r` arrives as four keys. In a focused entry, Enter is held and then sent as `Select("ok")`, so a paste submits the form.
- SI-21 already expects a bracketed paste "that the host reads itself" for a secret, and SI-29 records that the TUI cannot tell a paste that the terminal does not bracket.

The other renderers are in better shape. `web` (main `6d9ee57`) turns a `paste` event on a field into one `paste` request. Line breaks become spaces, controls are removed, a paste that is too long is refused whole, and no other element listens for `paste`. `webterminal` (main `56de7b6`) listens only for `keydown`, so a paste does nothing, even in an entry. `manyui-desktop` (`gui-desktop` main `2066994`) copies but does not paste yet. KMS has no clipboard (SI-21a).

Bracketing has a failure of its own. With `?2004h` on, Installer sent `ESC[200~abc\r` with no `ESC[201~`. crossterm 0.28.1 then gave no event, and `poll(100 ms)` never returned: once `try_read` has read part of an event, it falls back to a blocking `read` and forgets the timeout. When the end marker came later, everything typed in between, Ctrl+C included, was inside the paste. So one byte sequence lost on a serial line stops the redraw, the timers and Interrupt, against MUI-022 (BP-05a).

## 2. Principles

- **BP-01 (M).** A paste shall be text delivered through its own entry point, never a key. It shall never be a `DocumentKey` and never pass through `decode_key`, and no renderer shall split it into key events.
- **BP-02 (M).** A paste shall never activate, confirm, select, cancel, go back, scroll, sort, move the focus, open a menu, choose a menu entry or give a shortcut, a standard command or an action (MUI-007, MUI-022, MUI-029). Its only possible outcomes are an edit of a focused entry and the refusal of BP-07.
- **BP-03 (M).** When a paste arrives, the renderer shall deliver it only to a focused, enabled text entry or text area (MUI-048, MUI-059) as an edit, or to a focused secret entry (MUI-073, SI-21). Anywhere else it shall drop the paste whole, with no outcome.
- **BP-04 (M).** Nothing in `manyui-document/1` or `manyui-intent/1` shall change. A paste into an entry is the existing `Insert`. Documents, line output, TUI output and raster goldens stay byte-identical.

## 3. The TUI

- **BP-05 (M).** `manyui-tui` shall provide a bracketed-paste guard that enables bracketed paste when entered (`CSI ? 2004 h`). It shall always disable it (`CSI ? 2004 l`) on drop, on panic (through a hook installed once), on suspend, and on every exit path that restores the terminal (MUI-018 amendment), and enable it again on resume. The guard shall be usable on its own, without `KeyboardProtocol` and without `DocumentController`, by a host that reads terminal events itself.
- **BP-05a (M).** While the guard is entered, an unfinished paste shall never block the host.
  - The guard shall abandon a paste after 1 second with no byte, or beyond 64 KiB (Installer's figures). It shall drop and wipe the paste's text, and none of it shall become keys.
  - After the size limit, the guard shall keep discarding bytes up to the end marker or 1 second of silence, so that the rest of the paste does not act.
  - It shall drop a later end marker that has no start, never decoding it as Escape and keys.
  - A read with a timeout shall return within that timeout, whatever state the paste is in, so that redraws, timers and Interrupt keep working (MUI-022). A Ctrl+C inside an unfinished paste cannot be told at once from pasted text, so Interrupt shall work again once the paste is abandoned.

  crossterm 0.28.1 cannot do this (§1), so it needs an upstream fix or a reader of ManyUI's own, chosen before step 3 of §9 (question 5).
- **BP-05b (M).** A private view shall not suspend the guard. `PrivateTerminal::pause_for_private` pops the kitty mode (MK-15), but bracketed paste shall stay on, since otherwise a paste on the recovery-key screen would become keys again and its Enter would act. BP-12 then drops the paste.
- **BP-06 (M).** While the guard is entered, its reader, and `KeyboardProtocol::read_event` where the host uses it, shall return each paste unchanged as one event. A host shall pass each paste to the controller's paste entry point (BP-07), or route it itself by the same rules, and never to `decode_key`.
- **BP-07 (M).** `DocumentController` shall answer `route_paste() -> PasteRoute`, which carries no text: `Entry { screen_id, widget }`, `Secret { screen_id, widget }` (as SI-09's `KeyRoute`) or `Dropped`. For an entry, `paste_into_entry(&mut self, document, text)` shall give either `Outcome::Entry` with one `Insert`, or `Outcome::PasteRefused { screen_id, widget, problem }`, where `problem` is `Empty` or `TooLong` and the text is never included, so that the host can tell the person.
- **BP-08 (M).** When a paste goes to a text entry, the renderer shall make it one `Insert`. CR LF counts as one line break. Line breaks at the end of the paste are dropped, each remaining line break becomes a space, and other controls are removed. Text copied from a terminal often ends with a newline, which would otherwise leave an invisible trailing space in a path or a host name. A paste that is empty after this, or longer than 1024 bytes, shall be refused whole (BP-07), never cut. `check_entry_intent` checks the insert as it checks any other. `web` follows the same rule (§11). In a text area, the paste follows TA-13 and the area's own line-break rules.
- **BP-09 (M).** A paste into an entry shall count as one edit in flight (MUI-048). It shall never give, hold or release an Enter: its line breaks are text. Like a typed edit, it drops a key that was held before it.
- **BP-10 (M).** When a paste goes to a secret, SI-21 shall apply unchanged. The route names the secret, and the host reads the text from its own paste event. The host refuses the paste whole if it is empty, longer than 1024 bytes, or holds a control character or a line break. Nothing is echoed or spoken. Limit, stated next to SI-21 and SI-29: crossterm clears its parse buffer without wiping it, so a pasted secret stays in memory until later input overwrites it. A reader of ManyUI's own (question 5) holds the bytes itself and shall wipe them, which removes this limit wherever it is used.
- **BP-11 (M).** A paste shall be routed only once a frame that shows its entry or secret with the focus has been drawn (in the TUI) or presented (through the gate). Before that it is dropped, never queued (SI-10). In `manyui-cells`' gate, a paste into an entry is navigation, as a typed edit is.
- **BP-12 (M).** A paste shall be dropped while a row menu is open, while a private view is shown (`PrivateTerminal`, SI-24, BP-05b), and while the focus is on a list, tiles or a choice.
- **BP-13 (M).** A bracketed paste shall never give the standard command Paste (MUI-068 §7a) or any other `CommandIntent`. The standard command keeps its own key (Ctrl+V, as the renderer decodes it, SC-05) and its menu entry. A terminal turns Shift+Insert into a bracketed paste (MK-10a), so `manyui-tui` never receives Shift+Insert as Paste's key and hides that hint (MK-12).

## 4. Terminals that do not bracket

- **BP-14 (M).** The documentation shall state the limit, extending SI-29. In two cases the pasted bytes, or their rest, arrive as keys, and no rule of this draft can apply to them:
  - the terminal ignores `CSI ? 2004 h`, as some serial links and older terminals do. The Linux console is probably such a terminal before recent kernels: the 6.18 kernel headers define `TIOCL_GETBRACKETEDPASTE`, which suggests that recent kernels bracket and older ones do not. This is untested;
  - the pasted text holds the end marker `ESC [ 201 ~` and the terminal does not filter it. Installer confirmed that `ab ESC[201~ \r` gives `Paste("ab")` and then a real Enter.

  Those keys remain under MUI-022, MUI-029, the gate and MK-12a. A host never starts a screen with the focus on a destructive choice (IF-20, LR-17), so that Enter alone on arrival confirms nothing.
- **BP-14a (S).** A host should drop the keys already queued when a new screen is first drawn, except Interrupt, so that an unbracketed paste answers at most one screen.
- **BP-15 (C).** A renderer could treat a burst of keys that are already waiting in the input when it reads the first one as a likely paste, and then not act on an Enter in that burst. This is question 1, off by default.

## 5. Browsers, desktop and KMS

- **BP-16 (M).** In `web`, a `paste` event shall never map to keys. It shall reach only a focused text entry, as the `paste` request, and the component shall do nothing with it anywhere else. A secret entry takes none (SI-30). This is what `web` does today, and BP-22 keeps it.
- **BP-17 (S).** `webterminal` should take the `paste` event of its screen (`text/plain` only) and route it through BP-07 in the TUI compiled to WebAssembly: one insert into a focused entry, dropped elsewhere, dropped for a secret (SI-30), and never fed to its `keydown` path.
- **BP-18 (M).** On the desktop, a paste shall come only from the platform clipboard, read on the person's paste key: Primary+V, or Shift+Insert as Paste's own key (MK-10a). It shall be read while a text entry, a text area (TA-30) or a secret (SI-17, SI-21) has the focus, as plain text, and never as synthesised key events. With any other focus, the key gives the standard command Paste where the widget declares it (SC-11), and nothing otherwise.
- **BP-19 (M).** `manyui-kms` shall produce no paste, for entries as for secrets (SI-21a).
- **BP-20 (M).** A paste into a text entry shall be spoken as an insert when the host's document arrives (MUI-048, speech). A paste into a secret is never spoken (SI-25), and a dropped paste speaks nothing. Text that assistive technology commits, such as dictation or a braille keyboard, stays typed or committed text and is not a paste.

## 6. Tests

- **BP-21 (M).** `manyui-tui` (and `manyui-cells` through the gate) shall have hostile tests. With the guard entered, a paste of `abc\r` shall give no outcome, change no focus and move no scroll on each of these: a focused list, a focused choice, tiles, a screen marked OK, an open row menu, a screen binding the bare letter `a`, and a private view. On a focused entry it shall give exactly one `Insert("abc")`, with no Enter given, held or sent, even after the host's answer, and `a\nb\r\n` shall give `Insert("a b")`. A paste that is empty after cleaning, or too long, shall give `PasteRefused` without its text. On a focused secret, the paste shall give `Secret`, and the host's check refuses it for its line break. A paste that arrives before the frame is drawn is dropped.
- **BP-22 (M).** `web` shall test that a paste on a list or a choice gives no request, that a paste on an entry gives one `paste` request and no Enter, and that trailing line breaks are dropped. `webterminal` shall have the same tests once BP-17 is done.
- **BP-23 (M).** The guard shall be tested to write `?2004h` when entered and `?2004l` on drop, from the panic hook and on suspend, and to write `?2004h` again on resume. It shall also be tested to keep the mode through a private view (BP-05b). A pty test under `tmux-256color` shall show the mode off after exit, as MK-15a's tests do.
- **BP-23a (M).** A pty test shall send `ESC[200~abc\r` with no end marker. A read with a 100 ms timeout shall return within it, the paste shall be dropped and wiped after 1 second without a byte, a Ctrl+C typed after that shall give Interrupt, and a stray `ESC[201~` sent later shall give nothing. A test shall also cover a paste over 64 KiB, whose rest is discarded up to its end marker or 1 second of silence (BP-05a).

## 7. Won't, this time

- **BP-24 (W).** The primary selection (a middle click on X11 and Wayland), dragging text into an entry, rich paste (§2.9.1 of the desktop adopter), and a paste used as type-ahead or a search in a list.
- **BP-25 (W).** Line mode. It reads lines and cannot tell a paste from typing. The Installer line frontend's rule still applies: a line received before its screen was printed is dropped, so a pasted block answers at most the screen already shown.
- **BP-26 (W).** A paste into a secret in `web` and `webterminal` (SI-30).

## 8. Alternatives considered

- **A. Bracketed paste with its own entry point (this draft).** The terminal marks the paste, so nothing depends on timing, except when a paste is left unfinished (BP-05a).
- **B. Keep pasted keys and rely on the gate.** Not chosen. A host that draws between events presents a frame between two pasted keys, so a pasted Enter acts.
- **C. Decode the paste as keys but drop Enter and Escape.** Not chosen. Pasted letters still scroll and fire shortcuts, an injected escape sequence still moves the focus, and the rule would filter keys instead of keeping text apart.
- **D. A timing heuristic as the main mechanism.** Not chosen. Timing is unreliable over ssh and serial links, and it penalises fast typists. It is kept as a could for terminals that do not bracket (BP-15).

## 9. Order

1. This draft, reviewed by Installer (core, gate, TUI, 2026-12-31), then the owner.
2. Before any code: settle BP-05a's reader (question 5).
3. `manyui-tui`: the guard and its reader, `route_paste` and `paste_into_entry`, and the tests of BP-21, BP-23 and BP-23a. `manyui-cells` classifies a paste as the gate requires. The Installer TUI enters the guard (Installer's review).
4. `webterminal` (BP-17, a pin bump with the parity test), and `web`'s trailing line breaks and regression tests (BP-08, BP-22).
5. `manyui-desktop`, in MUI-048's desktop stage (BP-18, DesktopApp). Nothing changes on KMS (BP-19).

## 10. Open questions

1. **Installer, DesktopApp.** Should a renderer guess a paste from a burst of keys when the terminal does not bracket (BP-15)? Fast typists, ssh and serial links that batch bytes, and screen readers or braille keyboards that send keys quickly all look like bursts. *Recommendation:* keep it a could, off by default, limited to not acting on an Enter inside a burst. Do not adopt it before a measurement on the serial console and with Orca and speakup users. Rely on BP-14's safe focus and BP-14a meanwhile. Installer agrees (2026-12-31); DesktopApp still to answer.
2. **FileManager.** On a widget that declares the standard command Paste, should a bracketed paste give that command, discarding the text? *Recommendation:* no (BP-13). The person brought text, not a file operation. Paste stays on Ctrl+V and the row menu. FileManager still to answer.
3. ~~**Installer.** Should every host that reads crossterm events enter the guard, or only hosts with entries?~~ Answered by Installer (2026-12-31): every host, once BP-05a is settled. A host that reads crossterm itself must route its paste events too (BP-06). Dropping every paste is not enough where people paste a join string into a secret field.
4. **ClusterConsole.** Should BP-17 (`webterminal`) be a must? *Recommendation:* keep it a should, after the TUI. Today `webterminal` drops every paste, which is safe. Installer has no objection; ClusterConsole still to answer.
5. **The owner.** For BP-05a, should ManyUI rely on an upstream fix to crossterm, or use a terminal reader of its own? *Recommendation (Installer's, 2026-12-31):* a reader of ManyUI's own in `manyui-tui`, behind the guard.
   - *Why not upstream.* ratatui 0.29 brings crossterm 0.28.1, so a fix would need a crossterm release and then a ratatui release. A `[patch]` in `manyui-rs` does not reach the hosts, because Cargo reads `[patch]` only in the final workspace. crossterm 0.29.0 behaves the same (checked 2026-12-31).
   - *What else the reader brings.* It holds the bytes itself, so it can wipe a pasted secret (BP-10). It can recognise late terminal answers from their bytes rather than from decoded keys (MK-15b). `negotiate` in `kitty.rs` already polls and reads the terminal with a deadline, so the pattern exists.
   - *Limits.* It returns crossterm's own `Event`, so hosts and `decode_key` do not change. It is Unix only, behind the `crossterm` feature; elsewhere crossterm works as today, without the guard. It is the only reader of the terminal, so a host must not mix it with crossterm's `poll` and `read`, and resizes must still arrive. Its limits are those of BP-05a.
   - *Main risk.* Decoding keys differently from crossterm. A differential test feeds the same byte sequences to both, including split reads and the kitty forms, and compares the events.
   - *Smaller first step, the fallback.* Ship the guard with crossterm's reader, but leave it off when the terminal device is a serial line (`ttyS*`, `ttyUSB*`, `ttyAMA*`, `hvc*`), where bytes are mainly lost. This covers most of the benefit, but serial consoles keep today's behaviour until the reader exists, and BP-05a stays open.
   - *The owner's orientation (2026-12-31):* avoid writing much code; to be settled later. Until then, the smaller first step is the working assumption, no reader of ManyUI's own is started, and the upstream work is followed. That work is crossterm issue #1060 and its pull request #1061, "Bracketed paste limits".
   - *Reported upstream (2026-12-31, with the owner's go):* a comment on crossterm #1060 adds that `poll(timeout)` itself stops returning once the opening marker is read. It was reproduced through a pty on crossterm 0.28.1 and 0.29.0. A 100 ms poll loop stopped at the paste, and the process had to be killed even after Ctrl+C. So any upstream bound also needs `poll` to keep returning while a paste is in flight.
6. **ClusterConsole.** BP-08 now drops trailing line breaks, which changes `web`'s `pasted` and its test. Do you agree? *Recommendation:* yes, the same rule in every renderer.

## 11. Changes to other text, once approved

- MUI-048 ([text entry](text-entry.md)), section 4. Replace "turns a pasted line break into a space" and "line breaks turned into spaces" with "drops the line breaks at the end of a paste and turns the others into spaces" (BP-08).
- `web`: `pasted` in `src/lib.rs` and the test `a_paste_is_one_insert_without_line_breaks_or_controls` follow BP-08.
- MUI-073 SI-29: add the unfinished paste (BP-05a) and crossterm's unwiped buffer (BP-10) to the stated limits.

## 12. References

- [Specification](../specification.md): MUI-007, MUI-022, MUI-027, MUI-029, MUI-048, MUI-052, MUI-059, MUI-072.
- [Secret input](secret-input.md) (MUI-073): SI-09, SI-10, SI-17, SI-21, SI-21a, SI-24, SI-25, SI-29, SI-30. [Secret entry](secret-entry.md) (MUI-047). [Text entry](text-entry.md) (MUI-048), sections 4 and 5.
- [Modified keys and row menus](modified-keys-menu.md) (MUI-068): MK-10a, MK-12, MK-12a, MK-13, MK-15, MK-15a, MK-15b, SC-05, SC-11. [Desktop adopter](desktop-adopter.md): TA-13, TA-30. [Initial focus](initial-focus.md): IF-20.
- Code: `manyui-rs` main `3a34943`, `manyui-tui` `input.rs` (`decode_key`, `DocumentController::decode_key`, `edits_in_flight`, `held`, `follow`), `kitty.rs` (`KeyboardProtocol`), `private.rs` (`PrivateTerminal`), `manyui-cells` `gate.rs` (`kind`), `manyui-gate` (`ControllerGate::handle`, `presented`); crossterm 0.28.1 `event/read.rs` (`try_read`); `web` main `6d9ee57`, `ts/component.ts` and `src/lib.rs` (`pasted`); `webterminal` main `56de7b6`, `js/terminal.js`.
- Related, with its own ticket: Installer found that `follow` counts every new revision as the answer to an edit in flight, so an unrelated revision, such as a clock, releases a held Enter early. MUI-048 ([text entry](text-entry.md) §4, "Other revisions while edits are unanswered") describes this case. A host that applies edits in order and checks revisions refuses that Enter as stale, and the person's key press is lost. Only a host that does not check revisions could act on a value the person has not seen. An explicit count of answered edits is still worth doing, as a comfort fix rather than a safety fix.
- Prior art: TUI-SDK (vercel-labs/tui, Apache-2.0), compared on 2026-12-31. Nothing is taken from it.

## 13. Review history

1. **Draft** (2026-12-31): BP-01 to BP-26, written with the owner's approval.
2. **Installer's review** (2026-12-31): Installer agrees with the design and confirmed both findings on a pseudo-terminal (§1).
   - BP-05a added: an unfinished paste never blocks the host, after Installer showed crossterm 0.28.1 blocking on a paste with no end marker. It is abandoned after 1 second without a byte or beyond 64 KiB, its text dropped and wiped, and Interrupt works again afterwards. It is tested on a pty (BP-23a).
   - Question 5: Installer recommends a terminal reader of ManyUI's own, with a differential test against crossterm. The fallback is the guard left off on serial lines. The choice stays the owner's, and an upstream report needs the owner's go.
   - BP-05b added: a private view keeps the guard on.
   - BP-05 and BP-06: the guard is usable on its own.
   - BP-07 and BP-08: a refused paste gives `PasteRefused` without its text, and trailing line breaks are dropped (§11, question 6).
   - BP-10: crossterm's unwiped buffer is stated as a limit.
   - BP-14: the end marker inside a paste confirmed, and the Linux console named, untested.
   - BP-14a added: queued keys are dropped when a new screen is first drawn.
   - Question 1 agreed, question 3 answered, no objection to question 4.
   - The held-Enter bug in `follow` is cited as related (§12).
4. **The owner's orientation on question 5** (2026-12-31): avoid much code; the smaller first step stays the working assumption and the upstream fix is followed. The hang, with `poll` blocking, was reproduced on crossterm 0.28.1 and 0.29.0 and reported on crossterm #1060.
5. **Installer's correction** (2026-12-31): Installer withdrew two claims about the held-Enter bug in `follow`: that it submits the form without the typed value, and that the contract does not cover the case. The reference in §12 now matches: MUI-048 §4 covers it, a host that checks revisions refuses the early Enter as stale and only the key press is lost, and the fix is a comfort fix.
