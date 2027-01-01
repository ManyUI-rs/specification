<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Secret input: how a host receives a secret entry's keys (MUI-073, draft)

Status: **Approved draft (the owner, 2026-12-26)**: option (C), the desktop handoff as an exception to MUI-008, web secret input W; reviewed by Installer, FileManager, DesktopApp and KmsConsole (§14). Not implemented. Requirements SI-01 to SI-30, with SI-06a, SI-14a, SI-16a, SI-18a, SI-21a, SI-26a and SI-27a. Drafted on 2026-12-26 for FileManager's question, relayed by Installer. It amends MUI-047 (secret entry), and touches MUI-048 §5, MK-01 and the KMS graphical renderer's pointer rule (§6.2).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager is building a "Connect to server" screen: a server and a user name (two `TextEntry`), and a password (a `SecretEntry`) for SMB, WebDAV or FTP, kept afterwards in the OS keyring. Its questions:

1. In `manyui-tui`, should the host read crossterm key events itself while a `SecretEntry` has the focus? If so, how does it know which one has it? Or should `DocumentController` give a private, non-logged edit?
2. In `manyui-desktop`, `Input::Key` carries ASCII letters only. Is a Unicode secret edit planned, as an `Input` variant the host must not log or store?
3. What should a host do about paste into a secret, and about screen readers?

MUI-047 says a `SecretEntry` "is not focusable and produces no intent: typed characters go to the product's own input path, never to ManyUI (MUI-019)". The document carries only a count. That works on a screen with one field, which is Installer's case, but not on FileManager's screen, where a person moves between three fields. Installer's practice is that its session owns the secret: its TUI decodes the keys and gives them to the session while its secret field is the screen's field, refuses dead keys, and clears its buffers after sending. That works, but every host has to work out for itself that the secret has the focus.

What exists today:

| Renderer | What it does with a `SecretEntry` | Where |
|---|---|---|
| TUI, cells, webterminal | Drawn as the `Text` it equals. It is not a zone: `enabled_entries` takes `TextEntry` only. `decode_key` maps `j`, `k`, Space, `b`, `g`, `G`, `s`, `S` to scroll and sort, so a host that forgets to intercept them scrolls on a password. Paste is not decoded. | `manyui-tui` `input.rs` |
| Raster, KMS | Drawn as a box of dots. Not a zone. Its access node is `Role::MaskedField` with the count in its value. Keys are the abstract `RasterKey`, decoded by the KMS host from its own xkb. | `manyui-raster` `controller.rs`, `access.rs` |
| Desktop | The window owns the `winit` events. Outside a `TextEntry`, a key's text is dropped and only ASCII letters reach the host, as `Input::Key(Key::Letter)`. `KeyEvent`'s `Debug` is redacted. The IME is allowed only while a text entry has the focus. The AccessKit role is `PasswordInput`. | `manyui-desktop` `keys.rs`, `surface.rs`, `window.rs`, `access.rs` |
| Web | Drawn as text plus a hidden spoken text, with no input element and no event. | `web` `ts/component.ts` |
| Line | Printed as its text. The product reads its own input. | `manyui-cli` |

## 2. Options

- **(A) The host owns the keys, with a focus query.** ManyUI never sees the characters. This is natural where the host already holds the input source: the TUI, where the host reads crossterm, KMS, where the host decodes evdev with xkb, and line mode. On the desktop the window owns the events, so A needs an `Input` variant that hands the host the raw key event while a secret has the focus. That variant breaks MK-01, the rule that no raw key channel exists. `Input` derives `Clone`, `Debug` and `PartialEq`, so a secret in it gets logged by any host that prints its inputs.
- **(B) A private edit outcome**, such as `Outcome::SecretEdit(SecretEdit)`, zeroized, with no `Debug` and no `Clone`, from every interactive controller. It is one code path, but it puts every secret through ManyUI code, against MUI-047 and MUI-008. In the TUI and on KMS it adds a round trip: the host already holds the event, gives it to the controller, and gets the character back. It also takes `Clone`, `Debug` and `PartialEq` away from `Outcome` and `RasterOutcome`, which every host matches, compares and logs.
- **(C) A hybrid: ManyUI owns the focus, the host owns the characters.** The secret entry becomes a zone. Every controller answers which secret has the focus and classifies each key as the screen's, the secret's or nothing, from one rule written once in the core. The answer carries no character. Where the host holds the event (TUI, cells, KMS, line), it reads the character from its own event. Only on the desktop, where the window holds the event, does the renderer hand the host a zeroized `SecretEdit`, and it does so on a separate channel, never in `Input`.

| Criterion | A | B | C |
|---|---|---|---|
| MUI-019, MUI-047: secrets outside ManyUI | Yes, except the desktop's raw events | No, every renderer | Yes, except one desktop handoff that keeps nothing |
| Auditability (Installer) | Session only, but each host re-derives the focus | ManyUI controllers join the secret path | Session only. ManyUI's part is a key classifier that carries no character. |
| "Who has the focus" | Re-derived, or a query only | ManyUI | ManyUI, by one rule |
| KMS (raster) | Host's xkb, natural | A round trip | Host's xkb, natural |
| Desktop | A raw event channel (breaks MK-01) | Natural | A zeroized edit on its own channel |
| Logging risk | `Input` is `Debug` | Every outcome type | No secret in any `Debug` type |
| Breaking change | Desktop `Input` | `Outcome`, `RasterOutcome`, `Input` | Additive, plus `SecretEntry.enabled` |

**Recommendation: (C).** The characters stay on the product's input path wherever the product holds it, which is every renderer but the desktop, and ManyUI only says where the focus is, by one rule, so that no host re-derives it. On the desktop, where a host cannot hold the event, the edit crosses once, zeroized and on a separate channel, and is never kept.

## 3. Focus

- **SI-01 (M).** Every interactive controller (`manyui-tui`'s `DocumentController`, `manyui-raster`'s `RasterController` and `manyui-desktop`'s `Surface`) shall make each enabled `SecretEntry` a zone. The zones keep MUI-048's order, with secret entries taking their place among the text entries in document order, body then footer, so Tab and Shift+Tab reach them. Focus starts as today: in the first tree, table or tiles, else in the first entry, text or secret. This replaces MUI-047's "not focusable"; a secret entry still gives no intent.
- **SI-02 (M).** `Widget::SecretEntry` shall gain `enabled: bool`. A disabled secret entry is drawn as today and is not a zone. `manyui-document/1` shall write `"enabled": false` only when it is false, and refuse `"enabled": true` (`json.shape`), so that existing documents stay byte-identical. Templates write it as structure. This is a breaking change in Rust, accepted before the first release. A host that takes one value in two secret entries, such as a passphrase typed twice, should disable the finished first entry, so that the second is compared with what the person confirmed and not with a field still being edited; going back is the host's Back, which clears both (Installer's review).
- **SI-03 (M).** Every interactive controller shall let the host set the focus to an enabled entry, text or secret, by widget ID (`set_focused_entry`). It shall refuse an ID that is not one, as `set_focused_choice` does, and never move the focus elsewhere instead. A host with one active field per step, such as Installer's passphrase typed twice, sets the focus on each new screen.
- **SI-04 (M).** Every interactive controller shall answer which secret entry has the focus, by widget ID: `focused_secret() -> Option<&str>`, public data. `focused_entry()` shall keep naming text entries only, so that host code written for MUI-048 never treats a secret as a text entry.
- **SI-05 (S).** A focused secret entry should be drawn as focused: in the TUI and cells, with reverse video on the cell after the mask and the terminal's real cursor there (as MUI-048 does for speakup and braille); in raster, with the focus ring on its box. When a document's only zone is one secret entry, text renderers shall draw it byte- and style-identical to today, since a focus with nowhere else to go is no information, and Installer's goldens stay unchanged.

## 4. The secret's keys

- **SI-06 (M).** `manyui-core` shall define, once and with no toolkit dependency, which keys a focused secret entry takes: `secret_key_role(&KeyKind) -> SecretKeyRole`, where the role is `Screen`, `Secret` or `Dropped`. Every decoder of SI-09, SI-14, SI-16 and SI-17 shall use it, so that no host re-derives it.
- **SI-06a (M).** On KMS, `manyui-kms` shall only map an xkb keysym and its modifiers onto `KeyKind` and ask SI-06's table; it keeps no table of its own. Text that xkb commits from a compose sequence or a dead key is text, so the secret's, and the host's policy (SI-23) may still refuse it. Platform keys never reach the table and stay below it, in `manyui-kms` or the host: virtual terminal switching (Ctrl+Alt+F*n*) and the host's own interrupt and terminal recovery path. Ctrl+C stays `Screen`, as Interrupt (SI-22). Key repeat on KMS is the host's xkb repeat timer, not ManyUI's: a held key gives repeated inserts, and a held Enter is never routed to the secret (SI-11) (KmsConsole's review).
- **SI-07 (M).** While a secret entry has the focus, these keys shall be the screen's and keep their meaning: Tab, Shift+Tab, Enter (the screen's Enter, as in a text entry: only on a screen marked OK, MUI-052, [text entry §5](text-entry.md)), Escape, Interrupt (Ctrl+C), Page Up and Page Down.
- **SI-08 (M).** While a secret entry has the focus, a key that types committed text from the keyboard layout (Space and every letter, digit and symbol, with Shift or AltGr), Backspace and the paste key shall be the secret's. No decoder shall map them to navigation, scrolling, sorting, a shortcut or a text edit, and no controller shall turn them into a `Select`, an `EntryIntent`, a `CommandIntent` or any other outcome, or hold, queue or keep them. Every other key (the arrows, Home, End, Delete, Insert, the function keys, any other key with Ctrl, Alt or Super) shall be dropped: a secret has no caret, no shortcut and no menu (MK-05, MK-05a, MK-06).
- **SI-09 (M).** Where the host holds the input source (the TUI, cells and KMS), the controller shall answer, for each event the host gives it, a `KeyRoute`: `Screen(key)`, handled as today; `Secret { screen_id, widget }`, which carries no character; or `Nothing`. `KeyRoute` may be `Clone` and `Debug`, since it holds no input. The host then reads the character from the event it already holds, and checks that `screen_id` and `widget` name its active secret.
- **SI-10 (M).** A key shall be the secret's only once a frame that shows that secret with the focus has been drawn (in the TUI, after a successful `render`) or presented (in raster and on the desktop, through the gate). Until then, and on a new screen until its frame is drawn, the secret's keys shall be dropped, never queued, since a queued key event is a held copy of the secret, so that nothing typed for the previous screen lands in the new one.
- **SI-11 (M).** A secret key shall never count as an edit in flight, and shall never hold Enter (MUI-048 §4). The host applies it to its own buffer before it handles its next event, so Enter acts on the host's buffer, which is the truth, whatever length the screen shows.

## 5. The desktop's secret edit

- **SI-12 (M).** `manyui-core` shall define `SecretEdit`, with `Insert(SecretText)` and `Backspace`. `SecretText` holds committed text in zeroizing storage built at its exact capacity (MUI-018 amendment). It is not empty, at most `MAX_INSERT_BYTES` (1024) bytes long, and has no control character. Its content is reachable only through a named, searchable `expose_secret()`, which adopters should forbid everywhere except the code that appends to their buffer (Clippy `disallowed-methods`). Neither type shall implement `Debug`, `Display`, `Clone`, `Copy`, `PartialEq`, `Hash` or serialization. Dropping either zeroizes it.
- **SI-13 (M).** Only a renderer that owns the platform's input events, which today means `manyui-desktop`, shall build a `SecretEdit`. The TUI and raster controllers shall never build one from their own state. `manyui-tui` should offer, and `manyui-kms` could offer, a stateless helper that turns an event the host holds into a `SecretEdit` (`manyui_tui::secret_edit(&KeyEvent)`). A host may use it, or decode the event itself, as Installer does to refuse dead keys. The helper is optional: a host that decodes its own events (Installer's TUI with crossterm, its KMS front end with xkb) uses `focused_secret` and `route_key` (SI-04, SI-06) as the routing authority only, and need never build a `SecretEdit`.
- **SI-14 (M).** `manyui-desktop` shall hand a `SecretEdit` to the host at once, through a separate method of `Application` (`fn secret_edit(&mut self, surface: &mut Surface, screen_id: &str, widget: &str, edit: SecretEdit)`, whose default implementation drops the edit), and never through `Input`. `Input` therefore stays `Clone`, `Debug` and `PartialEq`, and a host that logs its inputs never logs a secret. `Surface` shall copy the key's text into the `SecretText`, then drop the `KeyEvent` at once, never cloning or storing it (its `text`, `logical_key`, `text_with_all_modifiers` and `key_without_modifiers` are `winit`'s `SmolStr` copies, which cannot be moved out or zeroized; SI-29). It shall keep nothing else: `KeyFilter`'s held-key and repeat state keeps a secret key's physical key code only until its release, never logs it, and `KeyEvent`'s redacted `Debug` redacts `physical_key` too, since on a known layout the key code is the character. It shall never give a secret key as `Input::Key(Key::Letter)`. The routing of each key event is decided after the previous `secret_edit` call has returned, so that a host that clears the secret or moves the focus inside that call has the next key routed against the new focus.
- **SI-14a (M).** On the desktop, a secret's AccessKit node shall refuse assistive-technology edits, as SI-16 does in raster: an `ActionRequest` of `SetValue` or `ReplaceSelectedText` on it, and any action beyond `Focus`, gives nothing and builds no `SecretEdit`, so that no secret bypasses SI-08's key rules.

## 6. Renderers

- **SI-15 (M).** In `manyui-tui`, `DocumentController::route_key(&KeyEvent) -> KeyRoute` shall implement SI-06 to SI-10 for crossterm events. While a secret has the focus, `DocumentController::decode_key` shall return `None` for the secret's keys, so that a host which has not adopted `route_key` never has them read as scroll or sort keys. `manyui-cells` follows through `DocumentController`.
- **SI-16 (M).** In `manyui-raster`, `RasterController` shall offer `focused_secret` and `route` over the KMS host's decoded keys. While a secret has the focus, `RasterKey::Edit`, a pointer edit and an assistive-technology edit shall each give `Continue`, never an `EntryIntent`. A pointer press on a secret's box shall focus it and do nothing else. This amends the KMS rule that "a pointer never enters text, and never into a secret field": focusing a field is not typing into it. The KMS host keeps reading its own xkb keys.
- **SI-16a (M).** On KMS, a pointer press on a secret only focuses it: no caret, no selection, no edit and no intent. SI-10 applies to a pointer focus too: keys between the press and the presented frame that shows the ring are dropped. The focus ring is a mark at 3:1 or more in the product's accent (UI-008), and neither the pointer sprite nor the ring reveals more of the count than the box of dots already shows (KmsConsole's review).
- **SI-17 (M).** In `manyui-desktop`, while a secret has the focus, `Surface::key` shall turn the secret's keys into a `SecretEdit` (SI-14): the text the layout gives (`winit`'s `KeyEvent::text`, in any script) becomes `Insert`, Backspace becomes `Backspace`, and Control+V is a paste (SI-21). A key that arrives between a focus move and the presented frame is dropped (SI-10), never queued.
- **SI-18 (M).** In `manyui-desktop`, the window shall disallow the input method (`set_ime_allowed(false)`) for as long as a secret has the focus, so that nothing is composed, shown in a candidate window or learned by the input method's dictionary. This replaces MUI-048 §5's "on a focused `SecretEntry`, `ImePurpose::Password`". Text that xkb commits from a dead key or a compose sequence is committed text, and is inserted. A character that the layout can give only through an input method cannot be typed into a secret on the desktop; this is a documented limit of this first version, accepted by FileManager (paste covers it, SI-21). `ImePurpose::Password` is not used instead: in `winit` 0.30 it reaches only Wayland's text-input-v3 and is advisory there (DesktopApp's review).
- **SI-18a (M).** While a secret has the focus, `manyui-desktop` shall drop every `Ime` event, preedit or commit, and route an `Ime::Commit` only to the text entry that had the focus when the input method was enabled, never by the current focus, so that an input method that commits its preedit late (on disable or unfocus) after Tab moved into the secret never commits into the secret. A test: a preedit in a text entry, then Tab into the secret, then a late commit; the text entry gets it or nothing does, never the secret.
- **SI-19 (M).** `webterminal` shall drop every key that `route_key` gives to a secret, and never pass it to its host or to the page's script. Secret input in a browser is **W** (SI-30).
- **SI-20 (M).** Line mode (`manyui-cli`) shall never read a secret. It prints the document as today, whole and never through a pager. The line front end reads the secret itself, from the terminal, with echo off, as it does today.

## 7. Paste, characters and private views

- **SI-21 (M).** A paste shall reach only the focused secret, and only from the person's paste key (Control+V on the desktop, and in the TUI the bracketed paste the host reads itself, only while `focused_secret()` names a secret). It shall arrive as one atomic `Insert`, never be echoed or spoken, never reach an intent, and never repeat on a held key. A paste that is empty, longer than 1024 bytes, or holds a control character or line break shall be refused whole, with the neutral refusal cue, and never altered: an altered secret is one the person did not mean. The host should zeroize its own copy once it has used it. On the desktop, the clipboard read gives a `String` in the process, which is ManyUI's, not the platform's: `Surface` runs the refusal checks on that buffer itself, with no other copy (no `lines()`, `trim()` or other allocating call), copies it into the `SecretText`, then zeroizes the `String`. The clipboard's own copy stays the platform's, and is read only on the paste key.
- **SI-21a (M).** KMS has no clipboard: `manyui-kms` shall never produce a paste, and no product shall add a paste source of its own on KMS. SI-06's table may name `Paste`; on KMS it is unreachable (KmsConsole's review).
- **SI-22 (M).** Nothing shall copy, cut or drag out of a secret entry. Ctrl+C there stays Interrupt: the copy that Control+C gives in a public text entry on the desktop (the owner, 2027-01-01, [modified keys](modified-keys-menu.md) SC-06a) never applies to a secret entry, and `Surface::copy_text` never names a secret.
- **SI-23 (M).** Committed text in any script (MUI-057) shall be the secret's. Renderers filter only control characters. Which characters a secret may hold is the host's policy: Installer refuses dead keys and characters the boot prompt's keymap may not give, while FileManager accepts Unicode for SMB. The host states a refusal as the field's warning, without content (MUI-047). `length` stays the host's count of Unicode scalar values.
- **SI-24 (M).** `manyui-core` shall refuse a `PrivateView` that holds a `SecretEntry` (`OnScreenError::SecretEntryInPrivateView`), as it refuses a `TextEntry`. Then no screen both shows on-screen content and takes a typed secret, and no paste ever reaches a private view.

## 8. Speech

- **SI-25 (M).** Every renderer that speaks or feeds assistive technology shall follow MUI-047's speech rules, now that a secret can take the focus. When the field is presented, and when the focus enters it (by Tab, a pointer or the host), it says the label, the place, the role and the state with the count: "Password, masked field, 8 characters". While the person types, it never says the count, a character or the mask: each key gives a neutral cue, or nothing. On request it says the state again, and when the length falls to zero from more than one it says "all cleared". Installer's "announce the name and the masked length" is this rule on presentation, focus and request, never on a key.
- **SI-26 (M).** On the desktop, the focused secret's AccessKit node shall have the role `PasswordInput`, its name from the label, and the count in its description ("8 characters"). It shall hold no value, no text-run children, no caret and no selection, so that the AT-SPI adapter exposes no text and emits no text-changed or caret event on a key. The description shall be updated only while the node is not focused, and never in the same tree update that moves the focus to it, so that the count is given once on focus-in and nothing on the node changes while the person types. A neutral per-key cue, if any, is the host's own sound; AccessKit has none, and silence satisfies SI-25. The a11y VM test shall check with Orca (key and character echo on) and the atspi-probe that typing a, Space, é and 1 gives silence: no count, no character and no mask word.
- **SI-26a (S).** On the desktop, SI-25's "on request" and "all cleared" should be given through a mechanism verified in the a11y VM first: either a refresh of the description by a host request key while the focus stays, or an announcement from a separate status node (`Role::Status`, polite live region) on that key only. It becomes **M** once the VM check shows which one Orca speaks; until then the count is the count at focus-in.
- **SI-27 (M).** A speaking adapter shall keep key, character and word echo off for as long as the document on screen holds a `SecretEntry` (MUI-047, `Document::has_secret_entry`), including while a text entry beside it has the focus.
- **SI-27a (S).** Where a renderer can guarantee the order, a speaking adapter should instead keep echo off only while a secret has the focus or is being read: echo goes off before the secret's prompt or focus is drawn, and comes back only once the last key routed to the secret has been consumed and the input buffer flushed, so that no key typed ahead into the secret is ever echoed. A renderer that cannot guarantee this order keeps SI-27 (Installer's review).

## 9. Tests and limits

- **SI-28 (M).** Each controller shall have tests showing that: Tab reaches a secret and leaves it; a focused secret makes `j`, Space and `s` neither scroll nor sort; Up, Delete and F2 are dropped; keys typed before the frame was drawn are dropped; and, as a property test over random typed strings, no `Debug` of a `KeyRoute`, an outcome, an `Input`, a document, a frame or an error contains them. Static assertions (`assert_not_impl_any!`) shall show that `SecretEdit` and `SecretText` are neither `Debug` nor `Clone`. On the desktop, tests shall show that the IME is disallowed while a secret has the focus, that a paste holding a line break is refused, and that `Input` never carries a secret key.
- **SI-29 (M).** The documentation shall state the limits: ManyUI never zeroizes the platform's buffers (the terminal's and crossterm's input buffers, xkb state, `winit`'s `SmolStr` copies in `KeyEvent` (`text`, `logical_key` and the others), Wayland and X11 messages, the clipboard), and the TUI can tell neither a dead-key sequence nor a paste that the terminal does not bracket.
- **SI-30 (W).** Not this time: a secret buffer, caret, selection or "show password" toggle held by ManyUI (any of these would put characters into a document, frame or renderer state); and secret input in `web` and `webterminal`, where the browser holds the input and its strings cannot be zeroized. The web component keeps drawing a `SecretEntry` as text, not focusable, with no input element and no event. A browser product asks for a password with the browser's own form, outside ManyUI.

## 10. Amendments

- MUI-047: "It is not focusable and produces no intent" becomes "It takes the focus (SI-01) and gives no intent; typed characters go to the product's input path (SI-09), and on the desktop through a `SecretEdit` that is handed over at once and never kept (SI-14)."
- MUI-008: "The prototype MUST NOT accept secrets" gains an exception, subject to the owner's decision (question 2): `manyui-desktop` passes secret edits through (SI-12 to SI-14).
- MUI-048 §5 (desktop): the `ImePurpose::Password` line is replaced by SI-18.
- MK-01: a key may also become the focused secret's key (SI-08), which is the host's and is never a key event of ManyUI. MK-06's last sentence stands.
- KMS graphical renderer §6.2: a pointer press may focus a secret entry (SI-16).

## 11. Order

Each step on its own branch, with Installer's review of the core and TUI steps.

1. **Specification**: this draft, the owner's go, and the reviews.
2. **Core and JSON**: `SecretEntry.enabled` (SI-02), `secret_key_role` (SI-06), `SecretEdit` and `SecretText` (SI-12), the private-view refusal (SI-24), the template key, and goldens showing that existing documents are unchanged.
3. **TUI and cells**: zones, focus, `route_key`, the `decode_key` change, the focus mark and the real cursor, the `secret_edit` helper, and the tests of SI-28. `webterminal` drops secret keys (SI-19).
4. **Raster and KMS**: zones, the focus ring, `route`, the refused edits, pointer focus and the access node. On the KMS side, the `manyui-kms` routing over xkb (KmsConsole).
5. **Desktop**: `Application::secret_edit`, `SecretEdit` from the layout, the IME disallowed, paste, AccessKit and the a11y VM test.
6. **Web**: no change, plus a test that a `SecretEntry` is still not focusable and gives no event (SI-30).
7. **Line**: a test that `manyui-cli` never reads input for a secret (SI-20).
8. **Adopters**: Installer replaces its own focus derivation with `focused_secret` and `route_key`, in a pin bump checked against its goldens. FileManager builds its Connect screen.

## 12. Questions

**For the owner**

1. Go for (C): ManyUI owns the focus and the host owns the characters, with one handoff on the desktop?
2. MUI-008 says the prototype must not accept secrets. Is `manyui-desktop`'s handoff (SI-14) an accepted exception, given that the window owns the events, or should desktop secret input wait (**W**)?
3. Web and webterminal secret input stays **W** (SI-30). Will a browser product ever need a secret in a ManyUI document, or does it always use the browser's own form?

**For Installer**

4. Are `focused_secret` and `route_key` enough for you to drop your own "the secret has the focus" logic? Will you keep decoding crossterm yourself, to refuse dead keys, or use the `secret_edit` helper (SI-13)?
5. For a passphrase typed twice, do you prefer to mark the finished first entry disabled (SI-02), or only to set the focus (SI-03)?
6. Should the core refuse a `SecretEntry` in a private view (SI-24)? Does any of your screens show on-screen content beside a typed secret?
7. Echo stays off for the whole document while it holds a secret (SI-27), so the user name on FileManager's screen is not echoed either. Keep that, or turn echo off only while the secret has the focus?

**For KmsConsole**

8. Is a core `secret_key_role` (SI-06) the right place for the rule that `manyui-kms`'s xkb decoding needs, or should `manyui-kms` own it?
9. Is it acceptable on KMS that a pointer press focuses a secret (SI-16), and that a focused secret gets the focus ring, which changes raster goldens (SI-05)?

**For FileManager**

10. Does the Connect screen need more than this draft gives: a "show password" toggle (**W**, SI-30), paste from a password manager (SI-21), or a "remember in the keyring" choice, which is an ordinary choice?
11. Do you accept that, on the desktop, a character that only an input method can give cannot be typed into a secret (SI-18)?

**For DesktopApp**

12. Which AccessKit role and properties make Orca say the count only on focus and give a neutral cue per key (SI-26)? Is `ImePurpose::Password` ever safe enough to allow the input method, rather than disallowing it?

## 13. References

- [Specification](../specification.md): MUI-008, MUI-018 and its amendment, MUI-019, MUI-022, MUI-027, MUI-035, MUI-047, MUI-048, MUI-050, MUI-057.
- [Secret entry](secret-entry.md) (MUI-047), [text entry](text-entry.md) (MUI-048), [private notice on KMS](private-notice-kms.md) (MUI-050), [Unicode text](unicode-text.md) (MUI-057).
- [Modified keys and row menus](modified-keys-menu.md) (MUI-068): MK-01, MK-05, MK-05a, MK-06.
- [Layout regions](layout-regions.md) (MUI-070): LR-36.
- [KMS graphical renderer](kms-graphical-renderer.md): §6.2 (pointer and touch).
- Code: `manyui-tui` `input.rs` (`DocumentController`, `decode_key`, `enabled_entries`); `manyui-raster` `controller.rs` and `access.rs`; `manyui-desktop` `keys.rs` (`KeyEvent`'s redacted `Debug`), `surface.rs` (`Input`, `paste`) and `window.rs` (`sync_ime`); `web` `ts/component.ts`.

## 14. Review history

1. **Draft** (2026-12-26): SI-01 to SI-30, for FileManager's question relayed by Installer.
2. **Installer's and FileManager's answers** (2026-12-26): (C) agreed. Q4: Installer keeps decoding its own events and uses `focused_secret`/`route_key` for routing, so SI-13 says the helper is optional. Q5: Installer types its passphrase twice in one entry; for hosts with two, SI-02 prefers disabling the finished first. Q6: SI-24 becomes **M**; Installer's only private view shows a secret and never takes one. Q7: SI-27a adds per-secret echo where the order can be guaranteed; SI-27 stays the fallback. Q10: FileManager needs no show toggle (SI-30 stays **W**); paste from a password manager is needed (SI-21); "remember in the keyring" is an ordinary choice. Q11: SI-18's limit is accepted for a first version. Installer's view on Q8 and Q9, as the KMS installer: a core `secret_key_role` with `manyui-kms` only mapping keysyms, and a pointer focus with a focus ring are fine; KmsConsole's own answer is awaited.
3. **Owner's decisions** (2026-12-26): Q1, go for (C). Q2, `manyui-desktop`'s `SecretEdit` handoff (SI-14) is an accepted exception to MUI-008, since the window owns the events and the secret never enters a document or frame. Q3, secret input in `web` and `webterminal` stays **W** (SI-30); a browser product uses the browser's own form.
4. **DesktopApp's answers** (2026-12-26), question 12 and the handoff: SI-26 rewritten (role `PasswordInput`, count in the description set only while unfocused, no value, text or caret, VM check with Orca); SI-26a for "on request" and "all cleared", **S** until verified in the VM; SI-14a refuses assistive-technology edits; `ImePurpose::Password` stays unused and SI-18a drops input method events while a secret has the focus and routes a late commit by the entry that had it; SI-14 copies the key's text and drops the `KeyEvent` (a `SmolStr` cannot be moved or zeroized), keeps a physical key code only until its release, and routes each key after the previous `secret_edit` returned; SI-10 and SI-17 drop, never queue; SI-21 checks and zeroizes the desktop's clipboard `String` in place; SI-29 names `logical_key`.
5. **KmsConsole's answers** (2026-12-26), questions 8 and 9, both yes: SI-06a, `manyui-kms` maps xkb onto the core table and keeps platform keys below it, with key repeat the host's; SI-16a, a pointer press only focuses, SI-10 applies to it, and the ring follows UI-008; SI-21a, no paste on KMS. The draft becomes an approved draft.
