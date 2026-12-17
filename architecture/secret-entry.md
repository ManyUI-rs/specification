# Secret entry: a public role for a masked field

Status: **approved by Installer** on 2026-12-18 (design; code to be reviewed), not implemented. DesktopApp's speech recommendation (2026-12-18) is folded in; the owner may still decide otherwise. Installer reviewed it on 2026-12-18 ("yes, we want it") and its changes are folded in: an exact `u32` count with no maximum, identity with today's text field in layout and style, public in `manyui-document/1`. Requirement: MUI-047.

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
- `length`: how many characters have been typed, counted as Unicode scalar values (Rust `char`s, one `*` each, as Installer's Session shows them), not bytes or graphemes; a `u32` with **no maximum**: the product's protocol sets the bound (Installer's optional `maxLength`, ASK-004), and refusing a long entry while typing would lose the screen for no security reason, the count revealing nothing the mask does not;
- `cursor`: whether text renderers end the field with the console input mark `_`, as Installer's console layout does today; its window layout sets it false.

The widget holds **no character of the secret**, by type: only a count. The mask character is the renderer's, never the product's. It is public (MUI-018): it may be serialized in `manyui-document/1`, drawn by every adapter and kept in a frame, because it reveals the length only, as every Installer front end already does ("Secret input is shown as its length only").

It is not focusable and produces no intent: typed characters go to the product's own input path (Installer's Session), never to ManyUI (MUI-019). Free-text fields remain unspecified; this widget is not one.

### Rendering

Line mode, the TUI and `manyui-cells` draw `{label}{repeat}: {*×length}{_ if cursor}`, where `{repeat}` is ` (1/2)`, ` (2/2)` or nothing; when the label is empty, neither the repeat nor `: ` is drawn, only the mask and the cursor mark. This is exactly the text Installer builds today (`installer-manyui`, footer field).

Each text renderer draws a `SecretEntry` exactly as it draws a `Text` widget holding that text, in the same place: wrapping, position, footer pinning and style included. So an Installer screen that switches from its `Text` field to `SecretEntry` keeps its line, TUI and cells output identical; only its `manyui-document/1` JSON changes (a new `kind`). Golden tests prove it: a secret repeat-field screen, console and window layouts, `Text` against `SecretEntry`, in line mode, the TUI and `manyui-cells`.

Browser adapters may shorten a mask too long for their width, with a visible marker; the count given in JSON and in speech stays exact. None offers an input element for it.

Installer keeps its own check (`UnmaskedSecret`) as defence in depth: it projects to `SecretEntry` only after checking that the shown text is all `*`.

### Speech

From DesktopApp's recommendation (DESK-016, UI-012). A speaking adapter, when one exists (the graphical interface's synthesiser, later), SHALL:

- **when the field is presented or focused**, say its label, its place, its role and its state, then once the screen's own key hints: for example "Phrase secrète, 1 sur 2, champ masqué, vide", then "Entrée pour valider, Retour arrière pour effacer". The place comes from `repeat` (`Labels::first_of_two`, "1 of 2"; `Labels::confirmation`, "confirmation"); the role is a fixed word, `Labels::masked_field` ("masked field"), as screen readers say "password edit"; the state is `Labels::empty` ("empty") or `{length} {Labels::characters}`;
- **while typing**, never speak the count, a character or the mask: a running count is spoken telemetry that tells anyone near the length, the one property the field still shows. Each key gives a short neutral cue, or nothing, as the person chose; Backspace gives the same cue. When the length falls to zero from more than one character at once, say `Labels::cleared` ("all cleared");
- **on request only**, through the adapter's "where am I" key, say the state again, such as "Phrase secrète, 12 caractères, Entrée pour valider"; never automatically before validation;
- **errors** are the product's warnings, spoken as written; the product words them without content ("Les deux saisies diffèrent, recommencez", "Trop court, 8 caractères minimum") and never echoes what was typed;
- turn key, character and word echo off for as long as the document on screen holds a `SecretEntry`, whatever the product, and on again only when a document without one is presented; `Document::has_secret_entry()` answers it. Turning echo back on never speaks the key that left the field (Enter, Escape) or any key typed before that document was presented;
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
- Installer adopts it in its own projection, in this order: MUI-047 merged, a released manyui-rs revision, then an Installer pin bump with the golden check. Until then nothing changes for it. The KMS graphical interface does not use it yet: its secret screens go to the TUI until UI-013 is qualified.

## Questions for review

1. Installer (answered 2026-12-18): the text matches, with the empty-label rule, a count of scalar values and identity in layout and style, proven by goldens; no maximum, `u32`.
2. Installer (answered 2026-12-18): allowed as public in `manyui-document/1`; browser adapters draw it as text, with no input element and no intent.
3. DesktopApp (answered 2026-12-18, folded in above): count on presentation and on request only, a neutral cue per key, place as words, a fixed role word, errors without content, a headphones warning first.
