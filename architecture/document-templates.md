<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Document templates in TOML (MUI-066)

Status: **draft** (the owner, 2026-12-25: "ok pour l'idée de toml"), not implemented. Installer approved the idea and the crate boundary on 2026-12-25, and its six findings are folded in; the web adopter's review is folded in too. Reviewers: Installer (the trust path, and the boundary with `manyui-core`), ClusterConsole and AgentConsole (console engines), DesktopApp (desktop hosts), and a web adopter (a notes application).

## 1. Why

Today a host builds every document in code, at each revision. The screen's structure (its title, groups, labels, choices, which widget is literal) is mixed with the data that changes (a disk's name, a list of rows, a count). It is hard to read, to review and to translate, and two hosts showing the same kind of screen cannot share its description.

A template describes a screen's structure once, in a file a person can read and review. The host fills in the values at run time and gets an ordinary `manyui-document/1` document, checked as every document is.

What this is **not**:
- not a second wire format: renderers never read a template, only the document made from it;
- not a language: a template has no condition, loop, expression, binding or state. Logic stays in the host, in code;
- not layout or style: a template holds only what a document holds (MUI-001, desktop-adopter §2.10).

TOON was considered for this and set aside: it is meant for language models to read, its indentation rules are fragile for text written by hand, and it would add a second parser to the trust path. A TOON view for agents can be a separate, later proposal.

## 2. Format

One file is one screen. `format = "manyui-template/1"` comes first. The keys are those of `manyui-document/1`, with the same names and meanings, so that a reader of one reads the other. Since TOML nests deep tables poorly, the widget tree is written **flat**: each widget is one `[[widget]]` table, in drawing order, and names the group it belongs to with `in`.

```toml
format = "manyui-template/1"
screen_id = "disk"
title = { param = "title" }
ok = true
back = true

[[widget]]
type = "group"
id = "main"
label = ""

[[widget]]
in = "main"
type = "text"
id = "intro"
text = "Choose the disk to install on."

[[widget]]
in = "main"
type = "table"
id = "disks"
columns = [
  { header = "Model", align = "start" },
  { header = "Size", align = "end" },
]
rows = { param = "disks" }
literal_columns = [0]

[[widget]]
in = "main"
param = "notice"

[[widget]]
in = "main"
type = "choice"
id = "continue"
label = { message = "disk.continue" }
enabled = { param = "can_continue" }

[[footer]]
type = "warning"
id = "erase"
text = { param = "erase_warning" }
```

## 3. Requirements

**Structure**
- **TP-01 (M).** A template shall be a TOML 1.0 file that holds `format = "manyui-template/1"`. A loader shall refuse a file where it is missing or has another value. (TOML gives the order of keys no meaning.)
- **TP-02 (M).** Exactly one `[[widget]]` shall have no `in`: it is the document's root. Every other widget's `in` shall name a group defined earlier in the file. Children are in file order. A loader shall refuse a cycle, an unknown or later group, a repeated widget ID, and an unknown key (as `manyui-json` refuses unknown fields).
- **TP-03 (M).** Footer widgets shall be `[[footer]]` tables, in order, under the footer rules of `manyui-core`. They take no `in`: the footer is a flat list, as in `manyui-document/1`, and holds no group.
- **TP-04 (M).** Every document-level key of `manyui-document/1` (such as `ok`, `back`, `dir`, `lang`, `literal`, the actions of MUI-051 and the untrusted widgets) shall be written with the same name and have the same meaning. Column marks are written on their tree or table (`literal_columns = [0]`, `untrusted_columns = [1]`) and give the document's `literal_columns` and `untrusted_columns` for that widget, so that a mark stays next to the column it marks.

**Parameters**
- **TP-10 (M).** Where a value may change at run time, a template shall write `{ param = "name" }` in its place. Any key's value may be a parameter, and its type is that of the key it stands for: text, integer, boolean, a list of rows or tiles, a tree's `window`, `ancestors` or `focused`, `screen_id`, or a list of widgets (`children = { param = "…" }`, for repeated or optional parts). A whole widget is a parameter when its `[[widget]]` table holds only `in` and `param` (section 2). A parameter is never called `slot`, which is a widget of on-screen-only content (MUI-018).
- **TP-10a (M).** The IDs of widgets brought by a parameter shall go through the same checks as the template's own: a repeated ID is refused when the template is filled, by `Document::new`.
- **TP-11 (M).** A host shall fill every parameter of a template, with a value of its type. Filling shall refuse a missing parameter, an unknown one, and a value of the wrong type, by name, never quoting the value (MUI-010). There are no optional parameters: a list of widgets, rows or tiles may be filled with an empty list, so that leaving a part out is always the host's explicit choice, and a whole-widget parameter is always filled. A widget missing from a confirmation is what a reviewer cannot see in the template (Installer's and the web adopter's reviews).
- **TP-12 (M).** A parameter's value shall be inserted as data, never read as template: a text holding `{ param = "x" }`, TOML syntax or any control character stays that text. Public text keeps every MUI-057 rule; untrusted and literal marks keep applying to the filled text.
- **TP-13 (S).** A text should be able to name a message instead of holding it: `{ message = "disk.continue" }`. The host gives the loader a catalogue for the screen's language (a TOML table of keys and texts), and a key the catalogue lacks is refused by name when the template is loaded. Without it, a product with several locales would make every label a parameter, and the template would describe almost nothing (the web adopter's review). Static text without a catalogue is in the screen's language.
- **TP-14 (W).** Conditions, loops, expressions, defaults computed from other values, and includes between templates: not in this format. A host builds a repeated or optional part in code and passes it as a list of widgets.

**Safety**
- **TP-20 (M).** A filled template shall give a document that is checked as any document is (`Document::new` and every check of `manyui-core`), before any renderer sees it. A template is never a way around a check, and parameters cannot exceed core's limits on a document (its text sizes, row windows and widget counts).
- **TP-20a (M).** Filling shall return an ordinary `Document`, which the host may still mark before use (`with_literal`, `with_literal_column`, `with_action`, the untrusted marks). Parts brought by parameters have IDs the template cannot know, so their literal and action marks stay reachable from code (UT-13, MUI-051).
- **TP-20b (M).** The loader shall bound its input, as `manyui-json` does: the file's size, the number of widgets, and the depth of groups. Larger files shall be refused.
- **TP-21 (M).** A template shall hold no secret and no on-screen-only content: `slot` and private views are refused in a template, and a `secret_entry` takes its `length` as a parameter only, never a character (MUI-018, MUI-039, MUI-047).
- **TP-22 (M).** Templates shall be loaded from the product's own files or embedded at build time (`include_str!`), never fetched by a renderer, and never from a document or an intent.
- **TP-23 (M).** `revision` shall never be in a template: the host sets it at each fill. `screen_id` may be a parameter for screens that need a new instance (MUI-048's rule for a changed value).

**Crate and tools**
- **TP-30 (M).** The loader and filler shall be a new crate, `manyui-template` in `manyui-rs` (MIT), depending on `manyui-core` and the `toml` crate (MIT or Apache-2.0, allowed by MUI-054). `manyui-core`, `manyui-cli` and `manyui-tui` shall not depend on it, as for `manyui-app`.
- **TP-31 (S).** The crate should load a template once and fill it many times, without parsing TOML again at each revision.
- **TP-32 (S).** A command, `manyui-template check <file>`, should check a template's structure and list its parameters and their types, for a product's CI.
- **TP-33 (S).** A JSON Schema of `manyui-template/1` should be published next to that of `manyui-document/1`, for editors.
- **TP-34 (C).** A host in JavaScript (web, consoles) could fill a template in the page through the WebAssembly engine; not in the first stage.

## 4. Tests

- Every widget type of `manyui-document/1` written in a template, filled, gives a document equal (`==`) to the same document built in code, with the same `manyui-document/1` JSON.
- Refusals by name: an unknown key, a repeated ID, a later or unknown group, a cycle, a missing, unknown or mistyped parameter, a `slot`, a secret character.
- A parameter's value holding `{ param = … }`, TOML syntax, controls or bidirectional characters is drawn as text (escaped where MUI-057 says so), never interpreted.
- An example of a disk screen and an example of a node list, as the first fixtures. They are examples, not screens a product has adopted: Installer keeps building its screens in code (its own projection, every widget literal), and the web adopter's panels are mostly data. Templates pay off on screens with more fixed structure: settings, accounts, lock screens, dialogs.
- A message key the catalogue lacks, a file over the bounds, too many widgets, too deep a group.

## 5. Order

1. This specification, reviewed.
2. `manyui-template`: loading, the parameter types, filling, the tests of section 4.
3. `manyui-template check` and the JSON Schema.
4. A first adopter converts one screen, on its own schedule.

## 6. Questions for review

1. Installer (answered 2026-12-25): yes to the separate crate. Installer keeps building its screens in code; a static notice screen is a later candidate.
2. ClusterConsole and AgentConsole: is a list-of-widgets parameter enough for the repeated and optional parts of your console views, without conditions in the template?
3. Answered by Installer and the web adopter: the flat form, with `in` always explicit, never a default to the previous group, so that parents survive reordering by hand.
4. Answered by Installer and the web adopter: every parameter always filled (TP-11).
5. Web adopter: filling in the page (TP-34) is not needed sooner; the catalogue (TP-13) is, and is now (S).
