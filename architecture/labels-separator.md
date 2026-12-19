# Labels: the separator between a label and its value

Status: **approved by Installer** on 2026-12-19, as written; not implemented. Installer's French value is U+202F followed by `": "`, and Installer moves its own catalogue texts from a plain space before « : » to U+202F at the same time, so that a screen never mixes the two. Requirement: MUI-049.

## Why

Every adapter joins a label and its value with a literal `": "`: fields (`Disk: /dev/sda`), checks (`Network: passed`), statuses, filters, elapsed times, warnings (`Warning: …`), masked fields (`Passphrase (1/2): ****`), and the heading of untrusted text (`Log (unverified):`). The label and the value are localized by the product, but the separator is not.

French typography puts a non-breaking space before the colon: `Disque : /dev/sda`. Today a French product cannot obtain this. Adding the space to its own label (`"Disque\u{202F}"`) would put it in the speech text and in places where no colon follows: a field's label also names the field. Only ManyUI knows where it writes a colon, so ManyUI must take the separator from the product.

## Proposal

`Labels` gains one field:

- `separator: &'a str`: what joins a label to its value, and what ends a heading that introduces values. `Labels::english()` sets it to `": "`.

Every place that writes `": "` between a label and a value, in every adapter, writes `labels.separator` instead:

- `manyui-core`'s shared text functions:
  - `status_text` already takes `&Labels`, so its change is internal;
  - `secret_entry_text`, `filter_text` and `elapsed_text` take no `Labels` today. New `…_with(&Labels, …)` functions are added, and the old ones are kept, unchanged, for English. Under the MUI-046 rule, no existing signature changes;
- `manyui-tui`: warnings, fields, checks, the untrusted text heading (`label (unverified)` followed by the separator, trimmed of its trailing space at the end of a line);
- `manyui-cli`: warnings, fields, checks, progress amounts, in line mode;
- `manyui-raster`: checks, warnings, the untrusted text heading;
- `manyui-cells` draws through `manyui-tui` and needs no change of its own;
- `web`, `webterminal` and `manyui-slint`, at their next bump, where they write a label and a value as one text. Where they lay the label and the value out as two elements (a table row, two columns), they write no separator, as today.

The colon inside a time (`3:07`) is not a separator and does not change.

### Compatibility

- With `Labels::english()`, every output is byte-identical: line mode, TUI, cells, raster goldens, JSON.
- `manyui-document/1` does not change: labels are never in the document.
- `Labels` has public fields and no `#[non_exhaustive]`, so a product that builds it as a struct literal must add the field. This is the same kind of change as MUI-047's speech labels. Installer's `installer-manyui` builds French labels this way and will set the field. The change is announced in `manyui-core`'s changelog.
- The French TUI and line goldens of a product change when it sets a French separator. Installer accepts this for its own goldens (2026-12-19).

### The French value

This is the product's choice, not ManyUI's. Two values are in use:

- U+202F NARROW NO-BREAK SPACE followed by `": "`: the common choice in digital typography, and Installer's choice;
- U+00A0 NO-BREAK SPACE followed by `": "`: the rule of the Imprimerie nationale's *Lexique*, which puts a full non-breaking space before the colon and a thin one before `;`, `!` and `?`.

Both are drawn correctly:

- `manyui-tui`'s console profile turns both into a plain space, as today;
- `manyui-cells` draws both as a space (Terminus has no glyph for U+202F; the cells treat it as a space);
- Noto Sans in `manyui-raster` has a glyph for both;
- neither allows a line break before the colon: UAX #14 class GL.

### Speech

Speech must not read a no-break space as a word. The speech text of a masked field does not contain the separator (MUI-047). For other widgets, a speaking adapter reads the separator as a pause, which is how screen readers already treat `": "`.

## Tests

- A golden of each adapter with `Labels::english()` is unchanged.
- A French `Labels` with U+202F and with U+00A0: the TUI golden at 80 × 24, the line output, and a raster golden at 1280 × 800, with a field, a check, a status, a warning, a masked field and untrusted text.
- A `Labels` with a marker separator (`" §§ "`) through every widget of each adapter: the marker appears wherever a label meets its value, and no `": "` is left except in times.

## Open

- Whether the speech labels of MUI-047 should use the separator.
- Whether `web` should also take the separator from `Labels` for the accessible names it builds, or keep them without a colon.
