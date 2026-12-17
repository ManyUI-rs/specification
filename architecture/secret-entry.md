# Secret entry: a public role for a masked field

Status: **proposal**, not reviewed or implemented. It needs Installer's review, and DesktopApp's for speech (DESK-016), before any code. Requirement: MUI-047.

## Why

Installer's shared Session keeps a typed secret in its own zeroized buffer (SEC-005). `installer-manyui` projects the field as an ordinary public text widget: `Widget::Text { id: "field", text: "Passphrase (1/2): ****_" }`, refusing a secret field whose shown text is not all `*` (`ProjectionError::UnmaskedSecret`). This keeps every secret character out of the document, the frame and the scanout buffer (UI-013). Installer chose it on 2026-12-17 instead of a new widget, and said that a semantic role would only be useful for speech (UI-012), to be proposed later, separately. This is that proposal.

As text, the field loses its meaning:

- **speech**: a speaking adapter reads `Passphrase (1/2): star star star star underscore`, where a person needs "Passphrase (1/2), secret field, 4 characters";
- **echo**: UI-012 requires key, character and word echo off while a secret field is active. Today only the product knows when; a generic adapter reading the document cannot;
- **masking by construction**: the guarantee that no character is shown is a check in one product's projection, not a property of the document. Another product projecting a secret would have to repeat that check, and could forget it.

## Proposal

A new widget variant, under the MUI-046 compatibility rule (new variants only; no existing struct or variant gains a field):

`Widget::SecretEntry { id, label, length, cursor }`

- `label`: public text naming the field, such as `Passphrase (1/2)`, or empty;
- `length`: how many characters have been typed, a `u16`; `Document::new` refuses more than `MAX_SECRET_LENGTH` (proposed 1024: Installer to set);
- `cursor`: whether text renderers end the field with the console input mark `_`, as Installer's console layout does today; its window layout sets it false.

The widget holds **no character of the secret**, by type: only a count. The mask character is the renderer's, never the product's. It is public (MUI-018): it may be serialized in `manyui-document/1`, drawn by every adapter and kept in a frame, because it reveals the length only, as every Installer front end already does ("Secret input is shown as its length only").

It is not focusable and produces no intent: typed characters go to the product's own input path (Installer's Session), never to ManyUI (MUI-019). Free-text fields remain unspecified; this widget is not one.

### Rendering

Line mode, the TUI and `manyui-cells` draw `{label}: {*×length}{_ if cursor}`, without `: ` when the label is empty: exactly the text Installer builds today. So an Installer screen that switches from its `Text` field to `SecretEntry` keeps its line and TUI output byte-identical; only its `manyui-document/1` JSON changes (a new `kind`). Browser adapters draw the same text; none offers an input element for it.

### Speech

A speaking adapter, when one exists (UI-012: the graphical interface's synthesiser, later), SHALL:

- say `{label}, {Labels::secret_field}, {length} {Labels::characters}` (for example "Phrase secrète (1/2), champ secret, 4 caractères") and never the mask or cursor characters;
- turn key, character and word echo off for as long as the document on screen holds a `SecretEntry`, whatever the product, and on again only when a document without one is presented; `Document::has_secret_entry()` answers it.

`Labels::secret_field` and `Labels::characters` are two new `Labels` fields (English defaults "secret field" and "characters"); Installer builds `Labels` with `..Labels::english()`, so its code compiles unchanged.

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

1. Installer: is the rendered text exactly your field's (label with the `(1/2)` suffix, `: `, mask, `_`)? Which maximum length?
2. Installer: should a `SecretEntry` be refused in `manyui-document/1` for browser adapters (no product console asks for a secret), or allowed as public?
3. DesktopApp: is "label, secret field, N characters" what a person relying on speech needs, or should the count be spoken only on request?
