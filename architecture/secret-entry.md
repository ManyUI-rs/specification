# Secret entry: a public role for a masked field

Status: **proposal**, not implemented. DesktopApp's speech recommendation (2026-12-18) is folded in; the owner may still decide otherwise. Installer's review is pending. Requirement: MUI-047.

## Why

Installer's shared Session keeps a typed secret in its own zeroized buffer (SEC-005). `installer-manyui` projects the field as an ordinary public text widget: `Widget::Text { id: "field", text: "Passphrase (1/2): ****_" }`, refusing a secret field whose shown text is not all `*` (`ProjectionError::UnmaskedSecret`). This keeps every secret character out of the document, the frame and the scanout buffer (UI-013). Installer chose it on 2026-12-17 instead of a new widget, and said that a semantic role would only be useful for speech (UI-012), to be proposed later, separately. This is that proposal.

As text, the field loses its meaning:

- **speech**: a speaking adapter reads `Passphrase (1/2): star star star star underscore`, where a person needs "Passphrase (1/2), secret field, 4 characters";
- **echo**: UI-012 requires key, character and word echo off while a secret field is active. Today only the product knows when; a generic adapter reading the document cannot;
- **masking by construction**: the guarantee that no character is shown is a check in one product's projection, not a property of the document. Another product projecting a secret would have to repeat that check, and could forget it.

## Proposal

A new widget variant, under the MUI-046 compatibility rule (new variants only; no existing struct or variant gains a field):

`Widget::SecretEntry { id, label, repeat, length, cursor }`

- `label`: public text naming the field, such as `Passphrase`, or empty;
- `repeat`: `None`, or `Some(SecretRepeat::First | SecretRepeat::Second)` when the secret is typed twice. It is structured, not part of the label, so that speech says "1 of 2" or "confirmation" rather than reading `(1/2)`;
- `length`: how many characters have been typed, a `u16`; `Document::new` refuses more than `MAX_SECRET_LENGTH` (proposed 1024: Installer to set);
- `cursor`: whether text renderers end the field with the console input mark `_`, as Installer's console layout does today; its window layout sets it false.

The widget holds **no character of the secret**, by type: only a count. The mask character is the renderer's, never the product's. It is public (MUI-018): it may be serialized in `manyui-document/1`, drawn by every adapter and kept in a frame, because it reveals the length only, as every Installer front end already does ("Secret input is shown as its length only").

It is not focusable and produces no intent: typed characters go to the product's own input path (Installer's Session), never to ManyUI (MUI-019). Free-text fields remain unspecified; this widget is not one.

### Rendering

Line mode, the TUI and `manyui-cells` draw `{label}{repeat}: {*×length}{_ if cursor}`, where `{repeat}` is ` (1/2)`, ` (2/2)` or nothing, and nothing before the mask when the label is empty: exactly the text Installer builds today. So an Installer screen that switches from its `Text` field to `SecretEntry` keeps its line and TUI output byte-identical; only its `manyui-document/1` JSON changes (a new `kind`). Browser adapters draw the same text; none offers an input element for it.

### Speech

From DesktopApp's recommendation (DESK-016, UI-012). A speaking adapter, when one exists (the graphical interface's synthesiser, later), SHALL:

- **when the field is presented or focused**, say its label, its place, its role and its state, then once the screen's own key hints: for example "Phrase secrète, 1 sur 2, champ masqué, vide", then "Entrée pour valider, Retour arrière pour effacer". The place comes from `repeat` (`Labels::first_of_two`, "1 of 2"; `Labels::confirmation`, "confirmation"); the role is a fixed word, `Labels::masked_field` ("masked field"), as screen readers say "password edit"; the state is `Labels::empty` ("empty") or `{length} {Labels::characters}`;
- **while typing**, never speak the count, a character or the mask: a running count is spoken telemetry that tells anyone near the length, the one property the field still shows. Each key gives a short neutral cue, or nothing, as the person chose; Backspace gives the same cue. When the length falls to zero from more than one character at once, say `Labels::cleared` ("all cleared");
- **on request only**, through the adapter's "where am I" key, say the state again, such as "Phrase secrète, 12 caractères, Entrée pour valider"; never automatically before validation;
- **errors** are the product's warnings, spoken as written; the product words them without content ("Les deux saisies diffèrent, recommencez", "Trop court, 8 caractères minimum") and never echoes what was typed;
- turn key, character and word echo off for as long as the document on screen holds a `SecretEntry`, whatever the product, and on again only when a document without one is presented; `Document::has_secret_entry()` answers it;
- before the first secret field of a session, warn once that speech is on and recommend headphones, as UI-012 requires before the recovery secret is read.

`Labels` gains `masked_field`, `first_of_two`, `confirmation`, `empty`, `characters` and `cleared`, with English defaults; Installer builds `Labels` with `..Labels::english()`, so its code compiles unchanged.

A console screen reader (speakup on the TUI's virtual console) reads the screen, not the document: for it the echo rule stays the product's (Installer's Session and NixOS integration, UI-012). This widget does not change that path.

## What it does not do

- It does not carry, receive or clear a secret: the product's buffer, its zeroization and its erasure on a VT change (UI-013) stay the product's.
- It does not prove that echo is off on any reader; the VM tests of UI-012 remain the proof.
- It does not open text fields in general (MUI-046: free-text search waits for text fields).

## Compatibility and cost

- Documents without the widget: construction, equality, `Debug`, JSON, line and TUI output byte-identical. Installer's 13 line goldens unchanged.
- `Widget` is matched exhaustively in `manyui-cli`, `manyui-tui`, `manyui-json`, `manyui-cells` and the `web` component; all are in ManyUI-rs and updated in the same change.
- Installer adopts it, or not, in its own projection; until then nothing changes for it.

## Questions for review

1. Installer: is the rendered text exactly your field's (label, ` (1/2)`/` (2/2)`, `: `, mask, `_`; nothing but the mask without a label)? Which maximum length?
2. Installer: should a `SecretEntry` be refused in `manyui-document/1` for browser adapters (no product console asks for a secret), or allowed as public?
3. DesktopApp (answered 2026-12-18, folded in above): count on presentation and on request only, a neutral cue per key, place as words, a fixed role word, errors without content, a headphones warning first.
