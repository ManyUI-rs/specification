# Console widgets in manyui-core

Status: **proposed** on 2026-12-13, for review by Installer (condition 7: changes to `manyui-core`), ClusterConsole and AgentConsole. Not implemented. It specifies the `manyui-core` part of [console engine](console-engine.md), step 2: links, status, filters and cursor paging, and untrusted text (MUI-043). Requirement: MUI-046.

## What a console needs that `manyui-core` lacks

From the first slices (ClusterConsole: node list, node page, Events; AgentConsole: mission list):

- a node page links back to its list and to related objects, and some products link out to their own web pages;
- a phase (Ready, Draining, NotReady) is a status with a tone, not a passed or failed check;
- Events and missions are filtered by kind or state, and read page by page with the product's cursor;
- run logs, worker descriptions and reviewers' notes are untrusted text (MUI-043).

## Compatibility rule

Every addition is a **new variant**: of `Widget`, of `ItemAction`, and two new `Labels` fields. No existing struct or variant gains a field. Hence:

- a document using none of them keeps its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output and TUI output byte-identical (MUI-043, MUI-044). Installer's line and TUI goldens stay unchanged;
- Installer builds `Labels` with `..Labels::english()` and never matches on `Widget`, so its code compiles unchanged;
- `Widget` and `ItemAction` are exhaustive today: a crate matching them (`manyui-cli`, `manyui-tui`, `manyui-json`, `manyui-slint`, the `web` component) must handle the new variants. All of these are in ManyUI-rs, and are updated in the same change.

Table cells stay text: a status inside a cell would add a field to `TableRow` or `Column`. That breaking change, if needed, is scheduled separately with Installer (for example by making those structs `#[non_exhaustive]` with constructors). Untrusted cells need no such field: they are a mark on the document (below).

## Additions

### Link

`Widget::Link { id, label, target }`, where `target` is one of:

- `LinkTarget::Route(route)`: a route of the product's console (MUI-040). Activating it gives `ItemIntent { widget: id, action: ItemAction::Follow }`; the engine navigates. `web` draws a real link to the route under the console's base, so that it opens in a new tab; others draw it as a focusable entry, like a choice.
- `LinkTarget::External(url)`: an `http` or `https` URL, at most 2048 bytes, with no control, bidirectional character, space or backslash; anything else is refused by `Document::new` (`DocumentError::InvalidLink`). `web` opens it only if its origin is on the host's allowlist (MUI-040), otherwise shows it as text. `tui`, `cli` and `gui` show `label <url>` as text and never open it. `Follow` on it is refused (`IntentError::UnsupportedAction`).

The label follows today's text rules. A link is never built from untrusted text.

### Status

`Widget::Status { id, label, value, tone }`, with `StatusTone::{Neutral, Positive, Caution, Critical}` (`Tone` already names the tile categories). The value is the product's word (Ready, Draining), never inferred by ManyUI. Without colour, a `Caution` or `Critical` status stays distinguishable: text renderers print `label: value (caution)` or `(critical)`, from `Labels::caution` and `Labels::critical`, and `Critical` is drawn like a warning. `Neutral` and `Positive` print `label: value`.

### Filter

`Widget::Filter { id, applies_to, label, options, selected }`: one choice among `options` (`FilterOption { id, label }`) narrowing the tree or table `applies_to` of the same document, such as a kind of event or a mission state. Choosing gives `ItemAction::Filter(option_id)`; the engine asks the product again and puts the choice in the route, so the URL holds it (MUI-040). `selected` is the option shown as chosen, or none for all. A document may hold several filters on the same list (AgentConsole's missions: state, view, page size); each is one choice.

Sort (MUI-025), filter and page size are requests to the engine, which asks the product again: never a sort or filter of the rows already received. Each change starts again from the first page, and the route holds every criterion and the page number, never the cursor (AgentConsole WEB-010).

Free-text search needs a text field, which ManyUI does not have yet: it is left out until text fields, and the rule that no secret is typed into a document (MUI-039), are specified.

### Pager

`Widget::Pager { id, applies_to, label, previous, next }`: moves through a long list page by page with the product's cursor. `label` is public text such as "Events 51 to 100". `previous` and `next` say which moves exist. Moving gives `ItemAction::Page(PageStep::Previous | PageStep::Next)`; a move that does not exist is refused (`IntentError::UnsupportedAction`). The cursor itself never enters the document: the engine keeps it, and it is in the route (MUI-040). A pager is distinct from windowing (MUI-026), where the host holds positions in one ordered list.

### Untrusted text

`Widget::Untrusted { id, label, lines }`: text from outside the product's record, such as a run log, a worker's description or a note, under a label naming where it comes from. Every renderer:

- keeps it apart and labelled: a heading `label (unverified)`, with `Labels::untrusted`, and the lines indented under it;
- escapes each line totally and visibly with `manyui_core::escape_untrusted`, the same function everywhere: C0 controls, DEL and C1 controls (U+0080 to U+009F) as `<ESC>`, `<TAB>`, `<U+0085>` and so on, and every bidirectional control refused today as `<U+202E>` and so on. Line breaks are the engine's, as separate lines; a line break inside a line is escaped (`<LF>`);
- never makes it an action or a link.

Only the engine creates this widget; text never marks itself, and nothing converts untrusted text into another widget.

### Untrusted columns

A column of a table or tree may hold untrusted text, such as a mission's objective in AgentConsole's list: `Document::with_untrusted_column(widget, column)` marks it. The mark is document state, not a field of `Column` or `TableRow`, so that unmarked documents stay byte-identical; it is printed by `Debug` and written in `manyui-document/1` only when present. In a marked column, every renderer escapes each cell with `escape_untrusted` **before** fitting it to its width, so that a cut, shown with the visible cut marker, never hides part of an escape; and it marks the column header with `Labels::untrusted`. Item IDs are never untrusted text. On a phone, a card shows the field with the same mark. Every other widget is the product's canonical text and keeps today's rule: a control or bidirectional character is refused, not drawn.

## Navigation counts

A navigation entry (`manyui-app`'s `NavEntry`) may carry a count, such as missions needing attention, which adapters show as a badge with its number in text. This is in `manyui-app`, not `manyui-core`.

## Text fields

Free-text search (AgentConsole's `q`, its most used filter) needs a text field. It is the next proposal after this one, with Installer: a public, single-line field whose value is sent as an intent, never a secret (MUI-039). Until then a view without it says where to search (the product's web interface).

## Footer, focus and the line mode

- None of the new widgets may be in a footer, except `Status` and `Untrusted`.
- `Link` (route), `Filter` and `Pager` are focusable in `tui` and `gui` in document order, as choices are; `Filter` and `Pager` are activated with the keys a choice uses, and their options are listed as numbered lines in line mode, like choices.
- `manyui-cli` (line mode, MUI-031) prints every new widget, and Installer's screens never contain one.

## Order

1. This text, reviewed.
2. `manyui-core` and `manyui-json` on a branch, with byte-identity tests on existing documents and Installer's goldens pinned to installer `2bdf488` or later.
3. `manyui-cli` and `manyui-tui`, then `manyui-slint` (gui) and the `web` component.
4. ClusterConsole's node page and Events, AgentConsole's mission list.
