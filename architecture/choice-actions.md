# Actions and options: which choices may be buttons

Status: **approved by Installer** on 2026-12-20, after the owner's request relayed by DesktopApp; implemented in `manyui-rs` main 144bb83. Requirement: MUI-051.

## Why

The owner, 2026-12-20, on the KMS GUI drawn by `manyui-raster`: « Choix de langage ne devrait pas se faire par 2 boutons en bas... Pas extensible à davantage de langage ». The language screen drew Français and English as two buttons at the bottom right.

The cause: `Choice { id, label, enabled }` does not say whether a choice is an *option* (one answer to a question: a language, a keyboard, a disk, a mode) or an *action* (continue, back, cancel, quit). `manyui-raster` guessed: up to three short trailing choices became buttons. So the same question changed shape with the number of its options and the length of their names.

## Rule

- An **option** is always a list row, whatever the number of options and the length of their labels.
- Only an **action** may be a button. `manyui-raster` draws as buttons the trailing actions, one to three after the last other widget or option, when they are short (each label on one line, at most a quarter of the column wide, the row fits). Otherwise they are list rows too.
- The difference is stated by the product, never guessed.

### The radio mark and activation (the owner, 2026-12-26)

Options and actions drawn as list rows are radio rows. The list's cursor is the first enabled choice by default, so a dot on it where nothing acts on it read as the current option.

- **CA-01 (M).** `manyui-raster` shall draw a dot in the ring of the list's cursor whenever Enter or OK would act on it: while the list has the focus, for options and actions alike; and, for an option that OK or Enter in a field would take ([text entry §5](text-entry.md)), while OK, or a text entry or a text area on a screen marked OK (TA-23, TA-23a), has the focus.
- **CA-02 (M).** Where nothing acts on the cursor, `manyui-raster` shall draw every ring of the list empty, and its accessibility tree shall select no row: while Back or a tree, table or tiles has the focus, and, for an action drawn as a row, whenever its list does not have the focus.
- **CA-03 (M).** OK and Enter in a text entry shall never act on an action: an action acts only from its own list, or as a button.
- **CA-04 (M).** A button (an action drawn as one) shall keep its own rule: filled and ringed while focused, never a radio mark.

The full rule, with the first frame of a screen and the reveal before acting, is in [the KMS graphical renderer](kms-graphical-renderer.md), section 6.4 (KG-06 to KG-08d). A cursor a revision moved is not acted on, nor marked, until a press confirms it (KG-08d). A cursor nobody chose, neither the person nor the host, is not such a move for OK, Enter in a text entry and Primary+Enter when nothing answered before the revision: on a screen marked OK, while a text entry, a text area or OK has the focus, a revision that changes the screen's choices places it on the new first enabled choice, and the first of these presses takes it at once; when a choice already answered and a revision puts another first, it is shown first (KG-08e, the owner, 2027-01-01).

## Model

The mark is document state, like untrusted columns (MUI-046), so that `Choice` keeps its shape and no product's struct literals break:

```rust
impl Document {
    /// Marks the choice `choice` of the body as an action.
    pub fn with_action(self, choice: &str) -> Result<Self, DocumentError>;
    pub fn is_action(&self, choice: &str) -> bool;
    pub fn actions(&self) -> &[String];
}
```

- Without any mark, no choice is an action: every choice is a list row.
- A mark that names no choice of the body is refused: `DocumentError::ActionNotChoice` (`DocumentError` is `non_exhaustive`).
- Marking twice changes nothing. Choices cannot be in the footer, so neither can actions.

`manyui-document/1` gains an optional top-level member, absent when empty, so that a document without actions encodes byte-identically:

```json
"actions": ["back", "go"]
```

The decoder refuses an action that names no choice of the body (code `action`). A decoder older than this refuses any document that has `actions` (`deny_unknown_fields`): a host bumps its adapters before it emits them.

## Adapters

- `manyui-raster`: as in the rule above.
- The TUI, the cells, the line output and `webterminal` already draw every choice as a row, and ignore the marks.
- `web` (branch `rtl-fixes`, 2026-12-26) draws every choice as a button that acts on its click, as before, and draws no action apart. It follows CA-01 to CA-03 for OK and Enter in a text entry (MUI-052): they act on the screen's target, the first choice, only if it is enabled (the owner, 2026-12-31: never a later one; `web` still takes the first enabled choice, a follow-up), kept by ID across revisions; they never take an action, which acts only by its own click (CA-03: on a screen marked OK whose target is an action, Enter in a text entry does nothing, refused as `action`, as the raster's cursor on an action row); and a target a revision moved by itself is confirmed by the next Enter or OK before one acts (KG-08d). The choice they would take now is marked with a dot and bold and `aria-current="true"`, by the same predicate, so that an action is never marked (CA-02), nor a moved target before it is confirmed. OK is drawn only on a screen without actions; an action keeps its button's own rule (CA-04).

## What a product emits

Installer (and any product) marks its actions after building the document: the acknowledge, continue, back, cancel, install and quit choices. It never marks the options of a question. On a confirm screen, for example, `with_action("back")` and `with_action("go")`; on the language, keyboard, disk and mode screens, nothing. Until a product marks its actions, its confirm screens draw them as list rows: nothing is refused.

For MUI-050, the private notice's acknowledge choice is an action.

## Tests

- `manyui-core`: no action by default; only a body choice can be marked; marks are idempotent and shown in `Debug` only when present.
- `manyui-json`: round trip; absent when empty; schema-valid; the `action` refusal.
- `manyui-raster`: two and three short options are list rows; options followed by an action give one button; an action before an option is a row; long actions are rows. The existing goldens do not change (the plan screen marks its two actions). New goldens: a two-language screen drawn as a list, in each scheme and size.
- DesktopApp's VM test asserts that the language screen of `installerKmsInstallGraphical` has no buttons.
