<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Modified keys and row context menus (MUI-068, draft)

Status: **approved draft (the owner, 2026-12-26)**, reviewed by Installer and FileManager; the owner decided its open questions. Not implemented. Requirements MK-01 to MK-24 (with MK-05a, MK-07a, MK-07b and MK-15a), CM-01 to CM-20 (with CM-13a), SC-01 to SC-14, and TC-01 to TC-10 (§7b, FileManager's request of 2026-12-27, reviewed by Installer). Drafted at the owner's request (2026-12-26) for FileManager, relayed by Installer. DesktopApp's look at `manyui-desktop` and AccessKit is welcome but not required.

This draft builds on MUI-061 ([desktop adopter §2.4](desktop-adopter.md), approved draft, not implemented): it keeps MUI-061's model (`ItemCommand`, `Shortcut`, `CommandIntent`) and its requirements IA-01 to IA-29, and adds what FileManager needs and MUI-061 left open. Where it changes an IA requirement, §8 says so.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager is a file manager built on `manyui-core`, `manyui-tui` and `gui-desktop` (`manyui-desktop`). It asks for:

1. Ctrl, Alt and Shift with a key, F2 (rename) and Delete (move to the trash), delivered to the application, in the TUI and on the desktop;
2. a context menu on a row: right click, the Menu key, Shift+F10, a long press on touch.

What exists today:

- `manyui-tui`'s `decode_key` maps Ctrl+C to Interrupt and drops every other key that has Control or Alt. Function keys, Insert, the Menu key, and Delete outside a text entry are unmapped.
- `manyui-desktop`'s `decode` drops every key with Alt or Super. It maps Control+C and Control+Q to Interrupt, drops every other Control key, and passes only ASCII letters, as `Key::Letter`. Function keys, Delete, digits and punctuation mean nothing.
- MUI-061 describes item commands, host shortcuts and a menu, but not how each renderer receives a modified key, what a terminal can encode, the safety constraints below, a menu naming several rows, disabled entries, focus return, revisions while a menu is open, or the TUI drawing.

Installer relayed two constraints with the request. Both are **M** here:

- modified keys stay out of private views (MUI-018 amendment, MUI-050) and secret entries (MUI-047) (MK-04 to MK-06), and so do item commands and menus with a secret entry (MK-05a);
- a context menu's entries are document actions, checked like any intent (MUI-004, MUI-051, MUI-061), never operations of the renderer (CM-01, CM-02).

## 2. Two models compared

**Raw key events.** A renderer reports each key to the host (`KeyEvent { key, modifiers }`), and the host decides what it means.

**Declared bindings** (MUI-061's model). The document declares which key gives which of its commands or actions. The renderer matches a pressed key against those declarations and reports only the bound command or action, as the same intent the menu or a click would give.

| Criterion | Raw key events | Declared bindings |
|---|---|---|
| Safety | Every key reaches the host. A key typed while a secret entry or a private view is shown would cross the intent channel, and could be logged. A key acts on whatever the host believes is shown. | Nothing reaches the host but a checked intent. The core refuses bindings where they must not exist (MK-04, MK-05), and the gate holds them until the frame is presented (IA-15). |
| Gate and revisions | Outside the gate: a raw key has no screen, revision or item, so MUI-002 and MUI-027 cannot check it. | A `CommandIntent` names the screen, the revision and its target, and `check_command_intent` checks it. |
| Portability | The host must know each terminal's encoding, each browser's reserved keys and each platform's modifiers. TUI, web, desktop and KMS would each need host code. | Each renderer translates its own input. The host writes one document. |
| Terminal limits | The host cannot tell Ctrl+H from Backspace, or Ctrl+Shift+Z from Ctrl+Z, on a terminal without a keyboard protocol. | The renderer knows which declared shortcuts it can receive, and hides the hint of the others (IA-16, MK-12). |
| Reserved keys | Nothing stops a host from binding Ctrl+C, Tab or Escape. | The core refuses them when the document is built (IA-11, MK-10). |
| Text entry | The host has to know when an entry has the focus and which keys edit it. | The renderer applies IA-14 and MK-17, and the editing keys are reserved. |
| Accessibility | A key known only to the host cannot be shown to assistive technology. | Each shortcut is on its menu item and its action, as AccessKit's `keyboard_shortcut` and the web's `aria-keyshortcuts` (MK-21). |
| Discoverability | A key has no visible label. | The hint is shown beside its command (IA-17), and every command stays reachable from the menu (IA-16). |
| Flexibility | Chords, key sequences and modal keymaps (vi-style) are possible. | One key with modifiers per command. Sequences are **W** (MK-24). |

**Recommendation: declared bindings.** Raw key events are **W** (MK-01). Safety decides: declared bindings are the only model in which Installer's first constraint holds by construction, since nothing typed ever reaches the host as a key. They also keep the gate's rules (presented frame, revisions, repeats), work on every renderer from one document, and give assistive technology the shortcut. The only loss is key sequences, which FileManager did not ask for.

## 3. Principles

- **MK-01 (M).** Renderers shall never report a key event to a host. A key shall become one of three things: a key of the gate (MUI-022), an edit of the focused text entry or text area (MUI-048, MUI-059), or a shortcut declared by the document (MUI-061 IA-10). Any other key shall be dropped. A raw key channel is **W**.
- **MK-02 (M).** When a pressed key matches a declared shortcut, the renderer shall give the intent of what it is bound to, and nothing else: a `CommandIntent` for an item command (IA-03, CM-04), or the choice's selection event for an action (MUI-051). It is checked like a click on that command or action. A shortcut never gives an intent that the menu or a click could not give.
- **MK-03 (M).** IA-15 shall apply to every shortcut of this draft: an intent only on the presented frame, for a focus that has been drawn (MUI-029), never on auto-repeat or composition keys, and held while edits are in flight (MUI-048). An Interrupt (Ctrl+C) is never held.

**Private views and secret entries** (Installer's constraint).

- **MK-04 (M).** `manyui-core` shall refuse a `PrivateView` whose document declares any shortcut or item command (`OnScreenError::ShortcutInPrivateView`). A private view has no menu.
- **MK-05 (M).** `manyui-core` shall refuse a document that holds a `SecretEntry` and declares any shortcut (`DocumentError::ShortcutWithSecretEntry`, `shortcut.secret-entry`).
- **MK-05a (M).** `manyui-core` shall refuse a document that holds a `SecretEntry` and declares any item command or standard command (§7a) (`DocumentError::CommandWithSecretEntry`, `command.secret-entry`), so that such a document has no menu either. A pointer could otherwise still open a menu there, and a secret screen does one thing only, which is what makes it auditable. It costs FileManager nothing, since a rename is not a secret (Installer's review, 2026-12-26).
- **MK-06 (M).** While a private view or a document holding a `SecretEntry` is on screen, every renderer's decoder shall decode only the keys of the gate and of text editing, as before this draft, and no shortcut, standard command or menu key: no modified key besides Interrupt, and a secondary click or long press opens nothing. This is defence in depth for MK-04 and MK-05, and each renderer has a test for it. The keys of a secret go to the product's own input path (MUI-047), never to a decoder of this draft.

## 4. Keys

- **MK-07 (M).** The vocabulary shall stay MUI-061's `ShortcutKey`: `Letter` (ASCII `a` to `z`), `Digit` (0 to 9), `F(n)`, `Delete` and `Insert`, with the modifiers `primary`, `shift` and `alt`. FileManager's F2 is `F(2)`, and its Delete is `Delete`. `F(n)` shall be limited to 1 to 12 (`shortcut.key`).
- **MK-07a (S).** `ShortcutKey` should gain `Period`, matched by the character `.` (MK-09), so that a host can bind Primary+Shift+. and Alt+. (show hidden files, FileManager's request). Terminal caveat: without a keyboard protocol a terminal sends Ctrl+. as a plain `.` or nothing, and Alt+. as Escape then `.` (MK-14), so `manyui-tui` receives neither there and hides their hints (MK-12); with the kitty protocol (MK-15) it receives them.
- **MK-07b (C).** `ShortcutKey` could gain `Plus` and `Minus`, matched by the characters `+` and `-` whether typed on the main keys or the keypad, so that Primary+plus and Primary+minus can zoom. On a US layout `+` needs Shift: the renderer matches the character typed, and also the `=` key with Primary alone, as browsers do for zoom. The terminal caveat of MK-07a applies: Ctrl with `+`, `-` or `=` is not received without a keyboard protocol.
  *Amended by [desktop adopter](desktop-adopter.md) §5.4 (MK-07c, M for the desktop; approved draft (the owner, 2026-12-31), reviewed and approved by Installer): `ShortcutKey` gains `Enter`, accepted only with Primary and no other modifier and only on an action, and refused on a screen marked OK; IA-11 is amended to free Primary+Enter for it.*
- **MK-08 (M).** A letter shall be written in lower case, with `shift: true` for Shift. The core refuses an upper-case `Letter` (`shortcut.case`), so that each shortcut has one spelling and one comparison.
- **MK-09 (S).** A letter should be matched by the character its key types without modifiers in the active layout, so that Ctrl+Z is the key marked Z on AZERTY as on QWERTY (`winit`'s key without modifiers on the desktop, xkb's on KMS). Where that character is not an ASCII letter (a Cyrillic or Greek layout), the renderer should match the letter of the key at the same place on the US layout, as most toolkits do (§10, question 8).
- **MK-10 (M).** In addition to IA-11, the core shall refuse these shortcuts (`shortcut.reserved`), since they are reserved on at least one renderer whatever the terminal or platform. A reserved key is never bound by a document; the standard commands of §7a are the only way a screen gets copy, paste, undo or back on these keys, through the renderer's own mapping (SC-05). Primary with I, M, H and J are not reserved: MK-12 hides them where they cannot be received (the owner's decision, 2026-12-26).
- **MK-10a (M).** Two CUA clipboard keys shall be reserved for item commands and actions (`shortcut.reserved`): Shift+Insert (paste in X11 and VTE terminals and in GTK, Qt and Windows text fields), which a terminal takes before any focus rule applies, and Primary+Insert (copy). Each is accepted only as a `StandardDecl` shortcut of its own standard command: Shift+Insert for Paste, Primary+Insert for Copy (SC-07). Otherwise one document would act differently by renderer: the TUI's terminal turns Shift+Insert into a bracketed paste, and a command bound to it would never fire there. Shift+Delete is not reserved: on a list it is a file manager's "delete permanently", and it cuts only in a focused text field, where MK-17 gives the entry its own keys; it may also be Cut's shortcut, and IA-12 refuses it twice on one screen (Installer's review of stage 2, and FileManager's binding).
  - Primary+Q, which is Interrupt on the desktop;
  - Alt with F1 to F12, and every shortcut with both Primary and Alt: they switch consoles on a Linux virtual console and on KMS, and a terminal or platform may report AltGr as Ctrl+Alt (MUI-060 PF-06);
  - Primary+Y and Primary+Shift+Z (redo, MUI-059), and Primary with Delete or Backspace (delete a word);
  - F10 alone, which `manyui-tui` may use to open the menu where Shift+F10 does not arrive (CM-03).
- **MK-11 (M).** A key that produces text (AltGr, Option on macOS) shall be text and never a shortcut, as MUI-060 PF-06 says.

**Receivable keys.** A shortcut the core accepts may still not arrive on a given renderer.

- **MK-12 (M).** Each renderer shall decide, from its own input, which of a screen's shortcuts it can receive. For one it cannot receive, it shall show no hint (IA-16) and never decode it from an ambiguous input: on a terminal without a keyboard protocol, byte 0x08 is always Backspace, never Ctrl+H. Primary with I, M, H and J are accepted by the core (the owner's decision, 2026-12-26) and are such shortcuts: without a keyboard protocol they send the same bytes as Tab, Enter, Backspace and line feed, so `manyui-tui` does not receive them and hides their hints, and receives them only with the kitty protocol (MK-15). `manyui-desktop`, `manyui-kms` and `web` receive them, except Cmd+H and Cmd+M on macOS, which the system keeps (hide and minimise). In `manyui-tui`, two more kinds are such shortcuts. Alt with a letter arrives as Escape followed by the letter without a keyboard protocol, and only timing tells it from Back then the letter, which a slow serial link breaks; so it is received only with the kitty protocol (MK-15) and hidden otherwise. Shift+Delete is received only where the terminal encodes the modifier (`ESC [ 3 ; 2 ~`, MK-13); the Linux virtual console and many serial terminals send `ESC [ 3 ~` for Delete with or without Shift, which is always decoded as Delete and never guessed as Shift+Delete, so its hint is hidden there and a host keeps the more destructive command on Shift+Delete, the convention, with its own confirmation (IA-04). Primary+S is XOFF to a serial link with flow control upstream, which freezes the output before the TUI sees anything; so it is never received by `manyui-tui` and its hint is hidden there, while the other renderers receive it. A terminal emulator's own keys, such as Primary+Shift with T, N, W or F, never reach a TUI either (MK-13: no Ctrl with Shift) (Installer's review of stage 2). Without a keyboard protocol, `manyui-tui` takes Shift on a letter from the character's case, so Caps Lock swaps a letter and its Shift form: on a screen that binds both a bare letter and Shift with it, neither is received in a legacy mode and their hints are hidden, so both stay reachable from the row menu, while a screen that binds only one of them keeps it (Installer's review of stage 3a). The same holds between Shift with a letter and the TUI's own printable scroll key on that letter (`b`, `j`, `k` of `SCROLL_KEYS`; `g` and `s` are already reserved with Shift): with Caps Lock on, `b` arrives as `B`, so in a legacy mode Shift+B, Shift+J and Shift+K are not received and their hints are hidden, and the menu reaches them; renderers that see the real modifiers receive them (FileManager's question, relayed by Installer). `manyui-tui` shall expose the decision as `DocumentController::receivable(&Shortcut) -> bool`, so that a host can test it and choose another key.
- **MK-12a (M).** Without a keyboard protocol, a terminal reports a held key as repeated presses, so `manyui-tui` cannot tell a repeat from a new press (IA-15). It shall therefore give at most one shortcut outcome (a command, an action's choice, or Back and Forward from a standard command's key) per revision: once it has given one, further shortcuts act on nothing until a new revision is followed, or, for a document without revisions, until a new document is shown. A person who wants the command again presses its key after the host's answer (Installer's review of stage 3a).
- **MK-13 (M).** Without a keyboard protocol, `manyui-tui` shall receive: Primary (Ctrl) with a letter other than I, M, H and J (MK-12) and those of MK-10 and IA-11; F1 to F12, Delete and Insert alone; and a letter with Shift as an upper-case character. It shall not receive Ctrl with Shift or with a digit, nor the Menu key. It shall receive Shift or Ctrl with F-keys, Delete or Insert only where the terminal reports them with xterm's modifier parameters, and so not on a Linux virtual console, whose keymap decides what these keys send. Ctrl+S arrives in raw mode, which turns flow control off, but may not arrive over a serial line with flow control upstream, so it is not received (MK-12). The tests pin this table for `TERM=linux`, `xterm-256color` and `vt100`, and for `tmux-256color` and `screen-256color`, which FileManager tests in (§10, question 10). Terminal.app, iTerm2 and the VTE, Konsole, kitty, Alacritty, WezTerm and foot terminals report `xterm-256color` and use its row, over SSH as locally.
- **MK-14 (M).** Without a keyboard protocol, `manyui-tui` shall not receive Alt shortcuts. A terminal sends Alt+X as Escape followed by X, which cannot be told from Escape pressed just before X, and Escape is Cancel or Back on every screen (MUI-022, MUI-052). A lost Escape, or an Escape read as a shortcut, is worse than a hidden hint (§10, question 3).
- **MK-15 (S).** Where the terminal supports the kitty keyboard protocol, `manyui-tui` should ask for its disambiguation mode (crossterm's `PushKeyboardEnhancementFlags` with `DISAMBIGUATE_ESCAPE_CODES`) after querying for it, and then receive every shortcut of the vocabulary but the reserved ones. It shall pop the mode on exit, on panic, on suspend and before a private view, as it restores the rest of the terminal (MUI-018 amendment). A terminal that does not answer the query stays in legacy mode.
- **MK-15a (M).** The query of MK-15 shall fail cleanly. `manyui-tui` shall send the kitty query followed by a primary device attributes request (`CSI c`), wait for the answers at most 200 ms (proposed), and push the flags only if the kitty answer came before the device attributes answer. With no answer, a partial or malformed one, or the device attributes answer alone, it shall stay in legacy mode with MK-13's table, push nothing, and leave no byte of the answers in the input. tmux and screen pass the protocol through only in part, so the tests cover `tmux-256color`, `screen-256color` and a terminal that never answers (FileManager's review, 2026-12-26).
- **MK-15b (M).** Under the kitty protocol, `manyui-tui` shall receive Ctrl with Shift only with a function key, Delete or Insert, and hide the hints of the others: terminal emulators keep, or let the person configure, more Ctrl+Shift keys than those MK-12 names, and the renderer cannot know which, so an unknowable set counts as not receivable. The Caps Lock rules of MK-12 stay, since in the disambiguation mode a letter alone or with Shift still arrives as text, and so does MK-12a, since the flag that reports repeats and releases is not pushed. An answer to either query that arrives after the wait shall be recognised and dropped, never read as Escape followed by printable keys typed into an entry or acting as a shortcut. A terminal that answers neither query is not asked again on resume or after a private view (Installer's review of stage 3c).
- **MK-16 (M).** `manyui-desktop` shall decode F1 to F12, Delete, Insert, digits and letters with any of Control, Alt and Shift, and match them against the screen's shortcuts and standard commands (SC-05), before letters reach the application as `Key::Letter`. Control+Q shall stay Interrupt, checked first. Control+C shall stay Interrupt, checked first, except on a screen that declares Copy (SC-06). A key with Super, or one matching no shortcut of the screen, shall still be dropped. While a text entry has the focus, an item command's or a standard command's key with Control or Alt shall fall to the entry, as in `manyui-tui`, since the entry's keys win there (SC-09, MK-17): only an action's shortcut that acts in an entry is matched. Keys the compositor keeps (Alt+Tab, Alt+F4, Super) never arrive and need no rule. `manyui-kms` shall decode the same keys from xkb, and Ctrl+Alt+F1 to F12 stay the console's. `webterminal` and `web` shall call `preventDefault` only on a key that matches a declared shortcut of the screen shown, and treat as not receivable the keys a browser keeps (in Chromium, Ctrl+W, Ctrl+T and Ctrl+N).
- **MK-16a (M).** Which keys a screen binds, and so which keys a renderer takes as shortcuts rather than giving them their own meaning, shall be one rule of `manyui-core` (`ShortcutBindings`, `binds_shortcut`), shared by `manyui-tui`, `manyui-raster` and `manyui-desktop`, with the renderer's own keys of the standard commands given by platform (SC-05): the actions' shortcuts, the item commands', and the host's and the renderer's keys of each declared standard command, disabled ones included; those of the whole screen, not only of the focused widget, so that a key another widget binds gives nothing rather than another meaning; never a letter or digit alone, or with Shift, of a standard command the row menu does not list, which never acts (IA-13, condition 4); in a text entry, only an action's key that acts there (MK-17); and none on a screen where no command acts (MK-06). The renderer's own keys of Back and Forward outside the shortcut vocabulary (SC-05: Alt+Left and Alt+Right, Cmd+[ and Cmd+]) shall follow the same whole-screen rule, with the core's `ShortcutBindings::binds_standard`: bound once a tree, table or tiles of the body declares the command, whichever widget has the focus, never in a text entry (SC-09); on a focused widget that does not declare it, the key gives nothing (`route_standard` routes it to no widget), and a tree never reads it as Left or Right (Installer's recommendation, 2026-12-27). Being bound is not acting: the core's routing still checks every key against the document shown (Installer's agreement, 2026-12-27).

## 5. Text entries

- **MK-17 (M).** While a text entry or text area has the focus, IA-14 applies: only shortcuts with Primary or Alt act. Delete, Insert, Backspace, letters and digits alone are the entry's. Function keys alone shall also act there, since no editing key uses them, with two limits: never while an input method composes (MUI-022), and never in a document holding a `SecretEntry`, which MK-05 already rules out (Installer's review, 2026-12-26).
- **MK-18 (M).** Primary with C, V, X, A or Z (IA-11), with Y, Shift+Z, Delete or Backspace (MK-10), and the arrows, Home and End with any modifier (IA-11) stay the entry's, so that a later stage can add word moves and a selection (MUI-059) without moving any shortcut.

## 6. Hints and assistive technology

- **MK-19 (M).** A renderer shall show the hint of a receivable shortcut beside its command in the menu and beside its action (IA-17), with modifier names from `Labels`. `manyui-tui` shall write them in ASCII: `Ctrl+R`, `Shift+F2`, `Del`.
- **MK-20 (S).** `manyui-tui` should show in its footer the hints of the focused row's enabled commands that have a receivable shortcut, within the footer's width and after the gate's own hints, cut with a marker rather than wrapped.
- **MK-21 (M).** `manyui-desktop` shall set AccessKit's `keyboard_shortcut` on each menu item and action that has one, in the platform's form, and `web` shall set `aria-keyshortcuts` on the same elements.
- **MK-22 (M).** `accesskit_atspi_common` 0.21.2 gives every AT-SPI action an empty key binding, so on Linux the shortcut set by MK-21 may not reach Orca. Until the atspi-probe of the accessibility VM test shows that it does, `manyui-desktop` shall also add the shortcut to the menu item's description ("Rename, F2"). The Orca run checks that it is spoken.
- **MK-23 (S).** On a row that has commands, `manyui-desktop` should give AccessKit `Action::ShowContextMenu`, handled as the Menu key on that row (CM-03), so that a screen reader can open the menu.
- **MK-24 (W).** Key sequences (`g g`), modal keymaps and a key shown only on hover.

## 7. Row context menu

The menu is MUI-061's (IA-20 to IA-29). These requirements say what it holds, what it names and how it behaves.

**What it holds**

- **CM-01 (M).** A menu's entries shall be the commands the document declares for the widget and the item (IA-01, IA-02), in the host's order, and the standard commands it declares for the widget (SC-11), and nothing else. No renderer adds an entry of its own (copy, open with, properties), a URL, or an entry built from untrusted text (IA-05, MUI-043).
- **CM-02 (M).** Choosing an entry shall give a `CommandIntent`, checked by `Document::check_command_intent` against the document drawn (IA-03), and executed by nothing (MUI-004). A destructive entry is confirmed by the host on its own screen (IA-04); the menu never confirms.

**Opening**

- **CM-03 (M).** The menu shall open on a secondary click, Ctrl+click on macOS, a long press on touch, Shift+F10 and the Menu key (IA-20, IA-21), and on AccessKit's `ShowContextMenu` (MK-23). In `manyui-tui`, F10 alone shall also open it, since a Linux virtual console may not report Shift+F10, and the Menu key arrives only through a keyboard protocol (§10, question 1). No printable key opens it (IA-21).
- **CM-04 (M).** The menu shall name its target, and the intent shall carry it. `CommandIntent`'s `item` becomes `target: CommandTarget`, either `Item(id)`, `Selection { count, generation }` once MUI-069 (multi-selection) exists (its MS-25, with the host's selection generation), or `Widget`, the widget as a whole, only for the standard commands that name no row (SC-03); until MUI-069, `Item` and `Widget`. The menu's title shall state the target in words: the row's label (its first column), or the host's count of selected rows from `Labels` ("3 selected"). A label cut in the title is shown whole below it, as a cut focused row is (MUI-031).
- **CM-05 (M).** When the menu key or a shortcut is pressed on a focused row that is not drawn whole in view, the renderer shall first scroll the row into view, open nothing, and act on the next press, as for Enter (MUI-029, KG-08a). A pointer names the row under it in the frame drawn (MUI-029), and also focuses it (IA-20).
- **CM-06 (M).** A widget with no command for the target, or a row with no applicable command, shall open no menu. The key does nothing, and on the web the browser's own menu stays (IA-26).

**Inside the menu**

- **CM-07 (M).** A disabled entry shall be shown, never activated, and skipped by Up and Down (MUI-012). It is marked by more than colour: dim and followed by `Labels::unavailable` in text renderers, and disabled for assistive technology. A click on it does nothing and leaves the menu open.
- **CM-08 (C).** A host could give a disabled command a public reason ("Read-only folder"), shown as the entry's description.
- **CM-09 (M).** In the menu, Up and Down shall move between enabled entries without wrapping, Home and End go to the first and the last, Enter chooses, and Escape closes. Tab closes the menu as Escape does. A printable key does nothing: there is no type-ahead and no access key (MUI-022).
- **CM-10 (M).** An entry shall act only once the frame showing the menu has been presented (IA-20). An auto-repeated Enter, and the release or repeat of the key that opened the menu, shall never choose an entry.
- **CM-11 (M).** Escape shall close the menu and give no intent. It shall never also cancel the screen or go back: one Escape leaves one level. A click outside the menu closes it and does nothing else. Ctrl+C stays Interrupt and closes the menu.
- **CM-12 (M).** When the menu closes, the focus shall return to the row it was opened on, if the current revision still holds it, or else follow MUI-027's rule. Keyboard focus and assistive technology's focus return together, and on the web the focus goes back to the row's element (IA-28).
- **CM-13 (M).** If a revision arrives while the menu is open, then the menu shall stay open only if the new revision still holds its target, and gives the same entries with the same IDs, labels, enabled states, destructive marks, applicability and target count. An entry chosen then is sent on the new revision. Otherwise the menu shall close, CM-12 applies, and the renderer says why in words (`Labels::menu_closed`), once, to assistive technology too. An entry is never relabelled or re-enabled under the pointer.
- **CM-13a (M).** After a revision, a menu kept open by CM-13 shall let an entry act only once a frame of the new revision showing the menu has been presented: CM-10 applied to revisions. A choice made on the previous revision's frame, before that frame, gives no intent and is not replayed. With this rule, CM-13 meets MUI-027 (Installer's review, 2026-12-26).
- **CM-14 (M).** There shall be one menu at a time, with no submenu, and at most 32 entries (IA-01). Submenus are **W**.

**Drawing**

- **CM-15 (M).** `manyui-tui` and `webterminal` shall draw the menu as an overlay box in the console profile (MUI-023), with the ASCII border where the presentation uses it. It is anchored below the focused row when it fits, else above it, else drawn as a full page. The title is the target (CM-04). There is one entry per line, the label on the left and the receivable shortcut's hint on the right (MK-12). The focused entry is marked `> ` and drawn in reverse video. Disabled entries follow CM-07, and destructive entries come last, after a separator line of `-` (IA-24).
- **CM-16 (M).** If the terminal cannot show the whole menu, then `manyui-tui` shall page it with MUI-021's rules, keeping the focused entry in view. It never cuts an entry silently, and a zero-sized area is safe (MUI-012).
- **CM-17 (M).** While the menu is open, the rows under it shall not be focusable, scrollable or clickable, and the footer shall show the menu's hints (`Labels::menu_hints`: "Enter choose, Esc close") in place of the screen's.
- **CM-18 (M).** `manyui-raster` (desktop and KMS) shall draw the menu in the frame with a border and no shadow or effect, keep it within the canvas, and give it to AccessKit as a `Menu` with `MenuItem` children (disabled, `keyboard_shortcut`), with the focus in it while it is open.
- **CM-19 (M).** Line mode keeps MUI-061's two steps (IA-22): the row's number, then its numbered commands, with 0 for back. Shortcuts are not shown there.
- **CM-20 (S).** On KMS, a pointer's secondary click should open the menu as on the desktop, only on a document that declares commands. Installer's screens declare none, so nothing changes for them.

## 7a. Standard commands

Adopted as the design by the owner (2026-12-26, §10, question 3). FileManager's blocker (relayed by Installer, who endorses this answer): IA-11 reserves Primary with C, V, X, A and Z everywhere, MK-16 keeps Ctrl+C as Interrupt on the desktop, and Alt+Left, Alt+Right, Cmd+[ and Cmd+] fall under "the arrows with any modifier" or outside the vocabulary. A file manager needs copy, cut, paste, select all, undo, back and forward on exactly those keys. Documents still never bind reserved keys: a document declares that a screen supports a ManyUI standard command, and the renderer owns its keys on each platform.

```rust
#[non_exhaustive]
enum StandardCommand { Copy, Cut, Paste, SelectAll, Undo, Back, Forward }

struct StandardDecl { command: StandardCommand, enabled: bool, shortcut: Option<Shortcut> }

// A document mark by widget ID (a Tree, Table or Tiles), absent when none:
Document::with_standard_commands(widget, Vec<StandardDecl>)
```

- **SC-01 (M).** A host shall be able to declare, as a document mark by widget ID, which standard commands a `Tree`, `Table` or `Tiles` widget supports, each once (`standard.duplicate`) and enabled or not, so that no existing struct gains a field and a document without the mark keeps its construction, equality, `Debug`, screen ID, JSON and every output byte-identical (CR-01, CR-07). `SelectAll` shall be declared only on a multiselectable widget (MUI-069, `standard.select-all`).
- **SC-02 (M).** Standard commands shall never be available in a private view or in a document holding a `SecretEntry`: the core refuses them as it refuses shortcuts and item commands (MK-04, MK-05a), and the decoders of MK-06 never map their keys there.
- **SC-03 (M).** A standard command shall be a checked intent like any other (MUI-004), checked by the core against the document drawn and refused when it is not declared (`StandardNotDeclared`) or declared disabled (`Disabled`, as a disabled host command; Installer's review of stage 2):
  - Copy and Cut give a `CommandIntent` with `command: CommandName::Standard(..)` and the target a menu key would name (CM-04, MUI-069 MS-26): the selection, or else the focused row;
  - Paste and Undo give a `CommandIntent` with the target `Widget`; the host knows where it pastes and what it undoes;
  - SelectAll gives MUI-069's `SelectionChange::All`, so Ctrl+A has one meaning in a multiselectable widget (MS-16);
  - Back reuses `ItemAction::Back`, which tiles already give for leaving a level: on a widget that declares Back, the renderer gives `ItemAction::Back` for that widget, and the core accepts it there. Forward is a new `ItemAction::Forward`, accepted only where Forward is declared.

  `CommandIntent.command` becomes `CommandName`, either `Host(id)` (MUI-061's command ID) or `Standard(StandardCommand)`.
- **SC-04 (M).** A renderer shall never perform a standard command: it never reads or writes a clipboard, selects text or keeps a history for it. Copying files, the system file clipboard (`text/uri-list`) and an undo history are the host's (SC-13).
- **SC-05 (M).** The renderer shall own the keys of a declared standard command, by platform:

  | Command | Linux, Windows | macOS | Also |
  |---|---|---|---|
  | Copy, Cut, Paste | Ctrl+C, Ctrl+X, Ctrl+V | Cmd+C, Cmd+X, Cmd+V | |
  | SelectAll, Undo | Ctrl+A, Ctrl+Z | Cmd+A, Cmd+Z | |
  | Back, Forward | Alt+Left, Alt+Right | Cmd+[, Cmd+] | the mouse's Back and Forward buttons |

  `manyui-desktop` and `web` follow the table; `web` calls `preventDefault` only for a declared standard command of the screen shown (MK-16). `manyui-kms` follows it except Ctrl+C (SC-07), and leaves Alt+Left and Alt+Right to the console, since the Linux keymap switches consoles on them (MK-10); Back and Forward come there from the mouse's buttons and the menu. `manyui-tui` follows it except Ctrl+C (SC-07), and receives Ctrl+X, Ctrl+V, Ctrl+A and Ctrl+Z without a keyboard protocol, Alt+Left and Alt+Right only where MK-13 and MK-15 say it receives a modified arrow. A key a renderer cannot receive has no hint there (MK-12).
- **SC-06 (M).** On a screen that declares Copy, `manyui-desktop` and `web` shall never treat Ctrl+C (Cmd+C) as Interrupt: it gives Copy while the focus is on the widget that declares it, the entry's own copy in a text entry (SC-09), and nothing elsewhere, so that a key meant as Copy never quits because the focus moved. Ctrl+Q and closing the window shall stay Interrupt on every screen.
- **SC-07 (M).** In `manyui-kms`, `manyui-tui` and `webterminal`, Ctrl+C shall stay Interrupt whatever the document declares, checked first and never held (MK-03, MUI-022). Installer's KMS gui depends on that stop key. There, Copy is reached from the menu (CM-15, CM-18) and from a shortcut the host may give it in `StandardDecl` from MK-07's vocabulary, outside IA-11 and MK-10 and receivable there (MK-12), such as Primary+Insert where the terminal reports it (MK-13).
- **SC-08 (M).** Each of `manyui-tui` and `manyui-kms` shall have a test that, on a screen declaring an enabled Copy with the focus on its widget, Ctrl+C gives Interrupt and no `CommandIntent`, on the presented frame as with edits in flight; `webterminal` is covered through `manyui-tui`. `manyui-desktop` shall have a test that Ctrl+Q and closing the window give Interrupt on such a screen.
- **SC-09 (M).** While a text entry or text area has the focus, the entry's own editing keys shall win (MK-18): Primary with C, X, V, A or Z, and Alt or Cmd with the arrows or brackets, edit the entry and give no standard command. The mouse's Back and Forward buttons edit nothing and act whatever has the focus, but never while an input method composes.
- **SC-09a (M).** When the mouse's Back or Forward button is pressed, the renderer shall send Back or Forward to the focused tree, table or tiles if it declares that command. Otherwise it shall send it to the one widget of the body that declares it, only if exactly one does: never when two or more do, and never to a widget of the footer. Otherwise it sends nothing. The intent goes through the presented-frame guard of SC-10 and is checked with `Document::check_item_intent` against the document shown. The rule shall be one function of `manyui-core`, `route_standard`, which routes the renderer's own keys of Back and Forward too (SC-05, never in a text entry, SC-09) and holds no frame state, the guards staying the renderer's; `manyui-raster` shall call it for every platform it serves (`RasterKey::StandardButton`), and `manyui-tui` for Alt+Left and Alt+Right, so that the desktop, KMS and the TUI cannot drift apart (Installer's review, 2026-12-27).
- **SC-10 (M).** A standard command's key shall follow MK-03 and IA-15: an intent only on the presented frame and the drawn focus, never on auto-repeat, held while edits are in flight, and on a focused row not drawn whole, first a reveal (CM-05). Copy or Cut on a selection follows MUI-069's MS-39.
- **SC-11 (M).** Declared Copy, Cut and Paste shall be entries of the widget's menu, before the host's commands with a separator between them, labelled from `Labels` (`Labels::standard(StandardCommand)`) with the platform's hint (MK-19, MK-21), and disabled where not enabled (CM-07). SelectAll, Undo, Back and Forward are not row entries: a host that declares them shall also offer them as actions or commands (MUI-069 MS-28), so that every renderer, line mode included, reaches them without their keys (IA-16).
- **SC-12 (M).** In line mode, the two steps of IA-22 shall list a row's Copy, Cut and Paste with its other commands, numbered the same way.
- **SC-13 (W).** This time: drag and drop of items, the system file clipboard (`text/uri-list`), and any clipboard held by a renderer. FileManager has not asked yet; they are future work, after this draft's stages (§9).
- **SC-14 (M).** A preview (FileManager's Quick Look) shall be an item command the host declares, never a standard command, and never on Space, which IA-11 reserves. This draft suggests F7 for it: F3 is FileManager's split view, F2, F4 and F5 are its rename, terminal and reload (below), F6 is reserved for regions (MUI-070 LR-24), F10 for the menu (MK-10), F1 is help by convention, and F11 and F12 are kept by browsers (full screen, developer tools); F7 alone is received everywhere, the Linux console included (MK-13). The owner's decision, 2026-12-26.

**FileManager's shortcuts** (informative, its answer to §10, question 7). All are within MK-07's vocabulary, with MK-07a and MK-07b for the last ones:

- F2 rename; Delete move to the trash; Shift+Delete delete permanently;
- F5 and Primary+R reload (two keys for one command: IA-10 gives a command one shortcut, so FileManager chooses one, or declares two commands);
- Primary+L location; Primary+F search; Primary+Shift+N new folder;
- Primary+1 to Primary+4 view modes, which `manyui-tui` does not receive without a keyboard protocol (MK-13), and that is acceptable to FileManager;
- later: Primary+T and Primary+W tabs (kept by browsers, MK-16), F3 split view, F4 terminal;
- outside today's vocabulary: Primary+Shift+. and Alt+. show hidden files (MK-07a), Primary+plus and Primary+minus zoom (MK-07b);
- Primary+I (Get Info), and Primary+H for hidden files, accepted by the owner's decision (§10, question 2) and hidden in the TUI without a keyboard protocol (MK-12).

## 7b. Copying public text in the TUI

FileManager's request (2026-12-27): a "Copy path" on its browser's rows, the path of the focused entry on one line, never a password, as graphical file managers offer. On the desktop it calls `Surface::copy_text`, which refuses text that is not public. `manyui-tui` had nothing equivalent; a terminal application reaches the clipboard only by asking the terminal, with OSC 52 (`ESC ] 52 ; c ; <base64> ST`), and the terminal never says whether it obeyed.

This is not a standard command (SC-04 stands): the renderer neither decodes a key for it nor performs anything on its own. The host declares its command (an item command, MUI-061), receives the `CommandIntent`, and calls the TUI's copy with the text it chose, as on the desktop. No renderer holds a clipboard (SC-13).

- **TC-01 (S).** `manyui-tui` should give a host a call that sends public text to the terminal's clipboard with OSC 52, the counterpart of `manyui-desktop`'s `Surface::copy_text`: `TerminalClipboard::copy_text(&mut self, &str) -> Result<CopySent, CopyError>` on standard output, and `copy_text_to` on a writer the host names, with `TerminalClipboard::from_env` reading the terminal and `TerminalClipboard::new` taking it from the host.
- **TC-02 (M).** When the text holds a control character (a line break included) or a bidirectional formatting character, the copy shall be refused (`CopyError::Text`) and nothing written. The rule shall be one function of `manyui-core`, `is_public_text`, shared by `manyui-desktop` and `manyui-tui`, so that what lands in the clipboard is what the person read.
- **TC-03 (M).** The TUI's copy shall report the sequence as sent (`CopySent`), never as copied: the terminal may ignore OSC 52, ask the person first, or drop it, and nothing comes back. A host's message shall say sent ("Path sent to the terminal's clipboard"), never copied.
- **TC-04 (M).** When the text is longer than `OSC52_MAX_TEXT`, 4,096 bytes of UTF-8 before Base64, the copy shall be refused (`CopyError::TooLong`) and nothing written, since some terminals and multiplexers drop or cut a longer sequence and a host would report a text that never arrived whole. 4,096 bytes is Linux's `PATH_MAX`, so any path fits.
- **TC-05 (M).** When standard output is not a terminal (`CopyError::NotATerminal`), or the terminal is not known to take OSC 52 (`CopyError::Unsupported`), the copy shall be refused and nothing written. Unsupported covers the console profile (MUI-023, a Linux virtual console, where OSC 52 means nothing) and a `TERM` of `linux`, `dumb`, `vt100`, `screen*` outside tmux, none, or one not known; a terminal that does not know the sequence may print it. The terminals sent OSC 52 are those of MK-13's `xterm-256color` family (`xterm*`, which VTE, Konsole, kitty, Alacritty, WezTerm, foot, Terminal.app and iTerm2 report), `tmux*`, `alacritty`, `foot*`, `wezterm`, and `screen*` inside tmux. The host shall be able to ask, before offering its command, whether a copy can be sent at all (`TerminalClipboard::available`).
- **TC-06 (M).** While a private view is shown, whichever entry point draws it, the TUI's copy shall be refused (`CopyError::PrivateView`) and nothing written, before any other reason: while a `PrivateTerminal` lives (MUI-018 amendment, MK-06), and from the moment `render_private_view` is called, even when the view is then refused, until a public frame is drawn without error through any public entry point (`render`, `render_document`, the paged and complete functions, `DocumentController`). Tests shall show a private view drawn with `render_private_view` alone refusing a copy, and a later public frame allowing it again (Installer's review).
- **TC-07 (M).** Inside tmux, the TUI shall write the plain OSC 52 sequence, never wrapped in tmux's DCS passthrough. Its documentation shall say that tmux passes it on to the outer terminal only with `set -g set-clipboard on`, since tmux's default, `external`, drops an application's OSC 52.
- **TC-08 (M).** A host shall copy only on the person's request, a command or an action they chose, never on a timer, on focus, or on a new screen. The TUI's documentation shall say so; nothing in `manyui-tui` copies by itself.
- **TC-09 (M).** The text shall be public (MUI-018): never a secret, the content of a secret entry (MUI-073 SI-22), or on-screen-only content, which would stay in the clipboard. The host shall pass only text the person sees as public: `is_public_text` checks the text's form, not its secrecy, and a secret of plain characters passes it, so a masked field's value is never passed. `CopyError` shall never hold the text, and nothing shall log it.
- **TC-10 (M).** The sequence shall end with ST (`ESC \`), not BEL, since BEL is also the bell and rings where the sequence is not parsed as an OSC; it shall use the clipboard selection `c` and standard Base64 (RFC 4648), be written whole in one write and flushed, so that no frame is drawn in its middle, and never be the query form (`?`), so that the TUI never reads the clipboard. Tests shall pin the bytes written for a known text, each refusal, the cap at 4,096 and 4,097 bytes, and the refusal of controls and bidirectional formatting characters.

## 8. Changes to MUI-061

| MUI-061 | Change |
|---|---|
| IA-01 | A document holding a `SecretEntry` declares no item command (MK-05a). |
| IA-03 | `CommandIntent.item` becomes `target: CommandTarget` (CM-04), and `command` becomes `CommandName`, a host ID or a standard command (SC-03). |
| IA-11 | Extended by MK-10. Primary with C, V, X, A and Z stays refused as a shortcut, and is given by the renderer to declared standard commands only (§7a, SC-05). |
| IA-16 | Made precise by MK-12 to MK-16: what each renderer receives. |
| IA-21 | F10 alone also opens the menu in `manyui-tui` (CM-03). |
| IA-20, IA-23 | Completed by CM-05 to CM-17: reveal, disabled entries, keys, focus return, revisions. |
| Shortcut model | Refused in private views and with secret entries (MK-04, MK-05). |
| Item commands and menus | Refused with secret entries too (MK-05a): a secret screen has no menu. |
| IA-02 | Becomes **M** before any renderer draws a menu (CM-05 onwards), so that a menu never shows a command enabled on a row it does not apply to (Delete on a read-only folder or on the `..` row). `Document::with_item_command_set(widget, item, &[command IDs])` declares the commands that apply to one item; an item with no set takes every enabled command of its widget, and an empty set takes none. A set names only commands the widget declares (`command.unknown`), and only items the widget holds (`command.item`). `check_command_intent` refuses a command outside the item's set (`IntentError::NotApplicable`). A positive set, rather than a list of the commands that do not apply, keeps a command added later off a restricted item until the host says otherwise (Installer's review, 2026-12-26). |
| IA-12 | Kept strict for now: a shortcut is unique across the screen. **Follow-up (C):** a key may be bound by several widgets when every such binding is widget-scoped (it acts only while that widget has the focus), as FileManager's split view wants for Delete on each of two tables; screen-level bindings and actions stay unique. Not final, and not refused by design (Installer's review). |
| IA-11, MK-10 | The printable keys a decoder uses for scrolling (`b`, `j`, `k`, `g`, `G`, and `s`, `S` on a screen with a table) shall be one constant of `manyui-core`, used both by the TUI's decoder and by the shortcut check, so that the two cannot drift (Installer's review). Primary with A, C, Q, V, X, Y and Z is refused with or without Shift. |
| Interrupt | On the desktop and the web, Ctrl+C is Copy on a screen declaring Copy (SC-06); on KMS and in the TUI it stays Interrupt (SC-07). Ctrl+Q stays Interrupt. |

**JSON.** As MUI-061: `item_commands` and `shortcuts`, absent when empty. IA-02's sets are a top-level `item_command_sets` object by widget ID, then by item ID, absent when empty: `{"files": {"..": ["open"], "readme": ["open", "copy"]}}`; an empty list is written, since it means no command applies. The `command` event of `manyui-intent/1` carries `"target": {"item": "id"}`, `"widget"`, or `{"selection": {"count": 3, "generation": 17}}` once MUI-069 exists, and `"command": "rename"` for a host command or `"command": {"standard": "copy"}`. Standard commands are a top-level `standard_commands` object by widget ID, absent when empty: `{"files": [{"command": "copy", "enabled": true}]}`, with `shortcut` only when given. A shortcut is `{"key": "f2"}` or `{"key": "r", "primary": true}`; `key` is a lower-case letter, a digit, `f1` to `f12`, `delete` or `insert`.

## 9. Order

Each step on its own branch, with Installer's review for `manyui-core`, `manyui-json` and `manyui-tui`, and FileManager's check on its screens.

1. **Specification**: this draft, the owner's go, Installer's and FileManager's reviews.
2. **Core and JSON**: MUI-061's model with `CommandTarget` and `CommandName`, the refusals of MK-04, MK-05, MK-05a, MK-08 and MK-10, the standard commands' marks and checks (SC-01 to SC-03), and `check_command_intent`. Documents without commands encode byte-identically (CR-01).
3. **TUI**: legacy decoding and `receivable` (MK-12 to MK-14), the menu overlay (CM-15 to CM-17), the private view and secret entry tests (MK-06), the Ctrl+C test (SC-08), then the kitty protocol and its query's fallback (MK-15, MK-15a). `webterminal` follows through `manyui-tui`.
4. **Raster**: the menu's drawing and its goldens (CM-18).
5. **Desktop**: key decoding (MK-16) and standard commands (SC-05, SC-06, SC-08), secondary click, AccessKit (MK-21 to MK-23), the atspi-probe and Orca check (MK-22). Then KMS (CM-20).
6. **Web**: `preventDefault`, `aria-keyshortcuts`, the menu (IA-26 to IA-29).
7. **FileManager** declares its commands, shortcuts and standard commands (rename on F2, move to the trash on Delete, copy and paste, back and forward, and the others of §7a) and drops its own key handling.

**Later** (SC-13): drag and drop, and the system file clipboard (`text/uri-list`).

**Copying public text in the TUI** (§7b): `is_public_text` in `manyui-core` and `TerminalClipboard` in `manyui-tui` on `manyui-rs` branch `tui-copy`, for Installer's review and FileManager's check; then `manyui-desktop` takes the core's `is_public_text` when it next moves its pin.

## 10. Questions

**For the owner**

1. Should `manyui-tui` open the menu with F10 alone, reserved for that (CM-03, MK-10), given that Shift+F10 may not reach it on a Linux virtual console and the Menu key needs a keyboard protocol?
2. ~~Should Ctrl+I, Ctrl+M, Ctrl+H and Ctrl+J be refused everywhere (MK-10, as drafted), or accepted and hidden only where they cannot be received (MK-12)? Refusing keeps one rule for all renderers; accepting lets the desktop offer Ctrl+H for hidden files.~~ FileManager preferred "accept, and hide where not receivable" (2026-12-26). Decided by the owner (2026-12-26): accepted, with their hint hidden wherever they cannot be received, as in the TUI without a keyboard protocol; the desktop and the web receive them. Removed from MK-10, written into MK-12 and MK-13.
3. ~~Standard commands (§7a, endorsed by Installer), or reserving Primary with C, V, X, A and Z only inside text entries? Standard commands keep every reserved key out of documents and give the renderer the platform's keys; reserving only inside entries would let documents bind those keys themselves elsewhere.~~ Decided by the owner (2026-12-26): standard commands, as §7a describes; they are the design.
4. ~~May a row on the desktop declare Space as its preview command (Quick Look, FileManager's question)? Space is reserved by IA-11 and conflicts with: the gate's printable page key (MUI-022); IC-26 of the control instruments draft, where Space presses a focused control; MUI-069's MS-13, where Space selects or deselects the focused row of a multiselectable widget; and IA-13's bare-key shortcuts, which never take a key the gate reserves.~~ Decided by the owner (2026-12-26): no. Space stays reserved (IA-11), and in a multiselectable widget it selects or deselects (MUI-069 MS-13). A preview is an item command with a key of its own, never Space (SC-14). This closes FileManager's Quick Look question.

**For Installer**

3. ~~Is it right that Alt shortcuts are not received by `manyui-tui` without a keyboard protocol (MK-14), rather than decoded, as crossterm does, from an Escape and a key that arrive in the same read?~~ Answered by Installer (2026-12-26): yes, MK-14 stands as drafted; a lost or misread Escape (Cancel or Back) is worse than a hidden hint.
4. ~~May function keys alone act while a text entry has the focus (MK-17)?~~ Answered by Installer (2026-12-26): yes, never during an input method's composition and never with a `SecretEntry` (MK-05). Written into MK-17.
5. ~~Are MK-04 to MK-06 enough for your constraint on private views and secret entries, or should a document holding a `SecretEntry` also refuse item commands, and so menus?~~ Answered by Installer (2026-12-26): not enough; such a document also refuses item commands and menus (MK-05a, `command.secret-entry`), and §8 says so.
6. ~~Does keeping a menu open across revisions with the same entries (CM-13) meet MUI-027, or should every revision close it?~~ Answered by Installer (2026-12-26): it does, with CM-10 applied to revisions (CM-13a).

**For FileManager**

7. ~~Which shortcuts do you need, beyond F2 and Delete, and does any fall in MK-10's reserved keys or outside the vocabulary of MK-07 (punctuation such as Ctrl+`.`)?~~ Answered by FileManager (2026-12-26): listed at the end of §7a. Copy, paste, select all, undo, back and forward fell on reserved keys, hence the standard commands (§7a); Primary+I was reserved, and is now accepted (question 2); `.`, `+` and `-` are added by MK-07a and MK-07b.
8. ~~For non-Latin layouts, is matching the US position (MK-09) what your users expect?~~ Answered by FileManager (2026-12-26): yes.
9. ~~Is a menu titled by its target (CM-04) and without submenus (CM-14) enough for your rows?~~ Answered by FileManager (2026-12-26): yes, for a first cut. "Open with" may later need a submenu or a screen of its own.
10. ~~Which terminals must your TUI support, so that MK-13's table and the kitty protocol (MK-15) are tested on them?~~ Answered by FileManager (2026-12-26): the Linux console; `xterm-256color` terminals (VTE and GNOME Terminal, Konsole, kitty, Alacritty, WezTerm, foot); tmux and screen (`tmux-256color`, `screen-256color`); Terminal.app and iTerm2; all over SSH too. Folded into MK-13, and MK-15a for the query's fallback through tmux and screen.

## 11. References

- [Desktop adopter](desktop-adopter.md), §2.3 (MUI-060, PF-05, PF-06) and §2.4 (MUI-061, IA-01 to IA-29).
- [Text entry](text-entry.md) (MUI-048), [Secret entry](secret-entry.md) (MUI-047), [Private notice on KMS](private-notice-kms.md) (MUI-050), [Actions and options](choice-actions.md) (MUI-051), [KMS graphical renderer](kms-graphical-renderer.md) (KG-08a).
- [Specification](../specification.md): MUI-002, MUI-004, MUI-012, MUI-018, MUI-021, MUI-022, MUI-023, MUI-027, MUI-029, MUI-031, MUI-043, MUI-052.
- The kitty keyboard protocol; WAI-ARIA 1.2, `aria-keyshortcuts`; AccessKit 0.25.2, `Node::keyboard_shortcut` and `Action::ShowContextMenu`.

## 12. Review history

1. **Draft** (2026-12-26): MK-01 to MK-24 and CM-01 to CM-20, for the owner's go and the reviews of Installer and FileManager.
2. **Installer's review and FileManager's answers** (2026-12-26). Installer: MK-14 confirmed; MK-17 lets function keys act in a text entry, outside composition and secret entries; MK-05a refuses item commands and menus with a `SecretEntry`, and §8 says so; CM-13a applies CM-10 to revisions. FileManager, with Installer's endorsement: standard commands (§7a, SC-01 to SC-13), with Ctrl+C kept as Interrupt on KMS and in the TUI (SC-07, SC-08); its shortcuts listed in §7a; MK-07a and MK-07b for `.`, `+` and `-`; MK-13's terminals and MK-15a's query fallback; CM-04's target gains MUI-069's selection generation and `Widget`; two questions for the owner (questions 3 and 4) and FileManager's preference under question 2. Installer uses none of `Table`, `Align` or `Shortcut` in its projection, so nothing here breaks it.
3. **The owner's decisions** (2026-12-26): standard commands adopted (§7a, question 3); Primary with I, M, H and J accepted and hidden where not receivable (MK-10, MK-12, MK-13, question 2); no Space for a preview, which gets its own key, F7 suggested (SC-14, question 4).
4. **Copying public text in the TUI** (2026-12-27): TC-01 to TC-10 (§7b), at FileManager's request, with `manyui-rs` branch `tui-copy`; for Installer's review and FileManager's check.
5. **Installer's review of `tui-copy`** (2026-12-27): OK, pending the gate. TC-06 covers a private view whichever entry point draws it, `render_private_view` without a `PrivateTerminal` included; TC-09 says that `is_public_text` checks form, not secrecy.
6. **Shared key helpers** (2026-12-27): SC-09a's rule and the bindings of MK-16a are the core's (`route_standard`, `ShortcutBindings`), with `manyui-rs` branch `core-key-helpers`, which switches `manyui-tui`; agreed by Installer, for its review; `manyui-raster` and `manyui-desktop` follow in their own repositories.
7. **Installer's review of `core-key-helpers`** (2026-12-27): approved, pending the gate. Alt+Left and Alt+Right follow MK-16a's whole-screen rule (`binds_standard`); on the desktop too, an item command's key with Control or Alt falls to a focused text entry (MK-16).
