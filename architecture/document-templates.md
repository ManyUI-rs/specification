<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Document templates in TOML (MUI-066)

Status: **approved** (the owner, 2026-12-25: "ok pour l'idée de toml"). Stage 1 (`manyui-template`: loading, parameter types, filling, the tests of section 4) is implemented and merged in `manyui-rs` main `58dae92` (2026-12-25), after ClusterConsole's review of the code and DesktopApp's gate; its known gaps are listed in the crate's README. Reviewed on 2026-12-25 by Installer, ClusterConsole and DesktopApp, each OK once their findings were folded in, and by a web adopter. AgentConsole has not reviewed it. Reviewers: Installer (the trust path, and the boundary with `manyui-core`), ClusterConsole and AgentConsole (console engines), DesktopApp (desktop hosts), and a web adopter (a notes application).

## 1. Why

Today a host builds every document in code, at each revision. The screen's structure (its title, groups, labels, choices, which widget is literal) is mixed with the data that changes (a disk's name, a list of rows, a count). It is hard to read, to review and to translate, and two hosts showing the same kind of screen cannot share its description.

A template describes a screen's structure once, in a file a person can read and review. The host fills in the values at run time and gets an ordinary `manyui-document/1` document, checked as every document is.

Adoption is screen by screen. Templates pay off where a screen has fixed structure (settings, account wizards, confirmations, about pages, notices), much less where it is mostly data (a message list, a node list without states), which a host keeps building in code (DesktopApp's review).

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
- **TP-02 (M).** Exactly one `[[widget]]` shall have no `in`: it is the document's root. Every other widget's `in` shall name a group defined earlier in the file. Widgets are listed depth first: a widget's `in` names the group still open last or one of its ancestors, and once a group's children are followed by a widget outside it, nothing more may go in it, so that each group's children are contiguous and a mistyped `in` is caught (DesktopApp's review). Children are in file order. A loader shall refuse a cycle, an unknown or later group, a group reopened, a repeated widget ID, and an unknown key (as `manyui-json` refuses unknown fields).
- **TP-03 (M).** Footer widgets shall be `[[footer]]` tables, in order, under the footer rules of `manyui-core`. They take no `in`: the footer is a flat list, as in `manyui-document/1`, and holds no group.
- **TP-04 (M).** Every document-level key of `manyui-document/1` (such as `ok`, `back`, `dir`, `lang`, the actions of MUI-051, `literal` and `untrusted` as lists of widget IDs) shall be written with the same name and have the same meaning. Filling never removes a mark the template sets; the host may add marks in code after filling (TP-20a), never clear one. Column marks are written on their tree or table (`literal_columns = [0]`, `untrusted_columns = [1]`) and give the document's `literal_columns` and `untrusted_columns` for that widget, so that a mark stays next to the column it marks.

**Parameters**
- **TP-10 (M).** Where a value may change at run time, a template shall write `{ param = "name" }` in its place. Any key's value may be a parameter, and its type is that of the key it stands for, whatever the key: text, integer, boolean, a list of rows or tiles, a collection's `window`, `ancestors`, `focused` or `sort`, `dir` and `lang`, `screen_id`, a widget state once MUI-062 exists (`state = { param = "…" }`), or a list of widgets (`children = { param = "…" }`, for repeated or optional parts). `id`, `type` and `in` are never parameters: structure never comes from data. Nor are the marks `literal`, `untrusted`, `literal_columns` and `untrusted_columns`: a mark is static in the template or added in code after filling (TP-20a), so that no fill can remove one (TP-04, DesktopApp's review). A name used at several places shall have the same type at each, and they share one value; a name used with two types is refused when the template is loaded. A whole widget is a parameter when its `[[widget]]` table holds only `in` and `param` (section 2). A parameter is never called `slot`, which is a widget of on-screen-only content (MUI-018).
- **TP-10a (M).** The IDs of widgets brought by a parameter shall go through the same checks as the template's own: a widget list that reuses an ID of the template, or of another parameter, is refused when the template is filled, naming the parameter.
- **TP-10b (M).** In a text entry (MUI-048), `value` and `caret` shall be parameters, as a secret entry's `length` is (TP-21): the host owns them and they change at each revision, so a static value, which would be sent again after the person typed, is refused (DesktopApp's review).
- **TP-11 (M).** A host shall fill every parameter of a template, with a value of its type. Filling shall refuse a missing parameter, an unknown one, and a value of the wrong type, by name, never quoting the value (MUI-010). There are no optional parameters: a list of widgets, rows or tiles may be filled with an empty list, so that leaving a part out is always the host's explicit choice, and a whole-widget parameter is always filled. A widget missing from a confirmation is what a reviewer cannot see in the template (Installer's and the web adopter's reviews).
- **TP-12 (M).** A parameter's value shall be inserted as data, never read as template: a text holding `{ param = "x" }`, TOML syntax or any control character stays that text. Public text keeps every MUI-057 rule; untrusted and literal marks keep applying to the filled text.
- **TP-13 (S), in the stage after the first.** A text should be able to name a message instead of holding it: `{ message = "disk.continue" }`. The value grammar is designed with it from the first stage, so that it slots in next to `param`. The host gives the loader a catalogue for the screen's language (a TOML table of keys and texts), and a key the catalogue lacks is refused by name when the template is loaded. Without it, a product with several locales would make every label a parameter, and the template would describe almost nothing (the web adopter's review). Static text without a catalogue is in the screen's language.
- **TP-14 (W).** Conditions, loops, expressions, defaults computed from other values, and includes between templates: not in this format. A host builds a repeated or optional part in code and passes it as a list of widgets.
- **TP-15 (S).** The crate should read a template's values from a TOML table (`Values::from_toml(&Template, &str)`): each parameter by the type the template gives it (TP-10), a TOML string as a text, an integer as an integer, a boolean as a boolean, a table or an array as a structured value, and `{ absent = true }` as absent. A table holding exactly that one key is always read as this marker, never as data, and it fills a parameter whose key may be absent (the parameter is still filled, TP-11); for any other parameter it is refused by name, so that no value mimics it silently. What TOML has and `manyui-document/1` lacks is refused by the parameter's name: a datetime, and a float where the key takes none. A string is inserted as data, never read as template (TP-12). A `revision` key is refused: the host sets it (TP-23). A name the template does not have, a missing parameter and a wrong type are refused by name, as `fill` refuses them, never quoting the value (TP-11), and the text is bounded as a template is (TP-20b) (Installer's and ClusterConsole's reviews); the playground thus reports them as a fill does. The playground's Values pane (MUI-067, PG-03) and the gallery's tests (PG-21) then read values with the same code. Values come from the host's data, never from a document or an intent, so this is no new way in (TP-22).

**Safety**
- **TP-20 (M).** A filled template shall give a document that is checked as any document is (`Document::new` and every check of `manyui-core`), before any renderer sees it. A template is never a way around a check, and parameters cannot exceed core's limits on a document (its text sizes, row windows and widget counts).
- **TP-20a (M).** Filling shall return an ordinary `Document`, which the host may still mark before use (`with_literal`, `with_literal_column`, `with_action`, the untrusted marks). Parts brought by parameters have IDs the template cannot know, so their literal and action marks stay reachable from code (UT-13, MUI-051).
- **TP-20b (M).** The loader shall bound its input, as `manyui-json` does: the file's size, the number of widgets, and the depth of groups. Larger files shall be refused. The `toml` parser has its own limit, 80 levels of one kind of nesting (inline tables or arrays, or dotted keys), which refuses deeper text first as a syntax error; the crate's own depth limits apply beyond it and to values built in code (DesktopApp's gate).
- **TP-21 (M).** A template shall hold no secret and no on-screen-only content: `slot` and private views are refused in a template, and a `secret_entry` takes its `length` as a parameter only, never a character (MUI-018, MUI-039, MUI-047).
- **TP-22 (M).** Templates, their compiled forms (TP-31a) and their message catalogues (TP-13) shall be loaded from the product's own read-only data (embedded at build time with `include_str!`, or installed where the user running the program cannot write, such as the Nix store or a root-owned `/usr/share`; a file mode alone is not enough), never from a directory the user can write (`$XDG_*`, the home directory), never fetched by a renderer, and never from a document or an intent. Otherwise a local user could rewrite a confirmation, through its template or through a message it names. Screens on the trust path (erase or install confirmations), with their compiled forms and their catalogues, shall be embedded at build time: the loader's entry point for them takes only `&'static str` data (DesktopApp's and Installer's reviews). The type guards against mistakes, not against a determined caller: `String::leak` or `Box::leak` turns run-time data into `&'static str`. A review rule backs it: nothing leaked is ever given to the embedded entry point, so the type alone is no proof that a screen is embedded (Installer's review of stage 1).
- **TP-23 (M).** `revision` shall never be in a template: the host sets it at each fill. `screen_id` may be a parameter for screens that need a new instance (MUI-048's rule for a changed value).

**Crate and tools**
- **TP-30 (M).** The loader and filler shall be a new crate, `manyui-template` in `manyui-rs` (MIT), depending on `manyui-core` and the `toml` crate (MIT or Apache-2.0, allowed by MUI-054). `manyui-core`, `manyui-cli` and `manyui-tui` shall not depend on it, as for `manyui-app`.
- **TP-31 (M).** The crate shall load and check a template once, into a checked form, and fill that form many times. Filling never runs the TOML parser or the structural checks again: a desktop redraws on every key in an entry.
- **TP-31a (S).** The crate should compile a template at build time into a compact form (its `manyui-template/1` JSON equivalent, or generated Rust), so that a host's filler needs no TOML parser. The TOML stays the reviewed source. Console engines compiled to WebAssembly then pay for no TOML parser in their size budget (ClusterConsole's review: 512 KiB compressed, `serde_json` only). Loading TOML is a feature of the crate; filling is not.
- **TP-32 (S).** A library function should check a template's structure and list its parameters and their types, so that a product's unit tests check their embedded templates. A command, `manyui-template check <file>`, wraps it for CI. Structural errors give the file, line and column (the `toml` crate's spans).
- **TP-33 (S), after TP-32.** A JSON Schema of `manyui-template/1` should be published next to that of `manyui-document/1`, for editors that read a `#:schema` line, generated from the same source as the loader so that the two cannot drift.
- **TP-35 (M).** The `cargo deny` check of the crate's stage shall cover `toml` and what it brings (`toml_parser`, `winnow`, `serde_spanned`), all MIT or Apache-2.0 (MUI-054).
- **TP-34 (C).** A host in JavaScript (web, consoles) could fill a template in the page through the WebAssembly engine; not in the first stage.

## 4. Tests

- Every widget type of `manyui-document/1` written in a template, filled, gives a document equal (`==`) to the same document built in code, with the same `manyui-document/1` JSON.
- Refusals by name: an unknown key, a repeated ID, a later or unknown group, a cycle, a missing, unknown or mistyped parameter, a `slot`, a secret character.
- A parameter's value holding `{ param = … }`, `{ message = … }`, a TOML table literal, controls or bidirectional characters is drawn as text (escaped where MUI-057 says so), never interpreted.
- A widget list that reuses a template ID, refused naming the parameter; a parameter name used with two types; `id`, `type` or `in` as a parameter; a text entry with a static value; a group reopened after its children ended.
- Marks the template sets stay after filling, and a mark written as a parameter is refused at load.
- A trust-path template, compiled form or catalogue can only be given as embedded `&'static` data: loading one from a run-time string or path does not compile, or is refused.
- An example of a disk screen and an example of a node list (ClusterConsole's draft, with MUI-062's state: node names literal, labels untrusted, since agents and administrators write them), as the first fixtures. The node list can only be filled once MUI-062's states exist; until then it is a parse-and-check fixture only. They are examples, not screens a product has adopted: Installer keeps building its screens in code (its own projection, every widget literal), and the web adopter's panels are mostly data. Templates pay off on screens with more fixed structure: settings, accounts, lock screens, dialogs.
- A message key the catalogue lacks, a file over the bounds, too many widgets, too deep a group.

## 5. Order

1. This specification, reviewed.
2. `manyui-template`: loading, the parameter types, filling, the tests of section 4 (done, `manyui-rs` main `58dae92`).
3. `manyui-template check` and the JSON Schema.
4. A first adopter converts one screen, on its own schedule.

## 6. Questions for review

1. Installer (answered 2026-12-25): yes to the separate crate. Installer keeps building its screens in code; a static notice screen is a later candidate.
2. ClusterConsole (answered 2026-12-25): yes, once MUI-062's states exist. A page with Loading, Failed and Listed bodies then becomes one structure with the table's state as a parameter, so MUI-062 is a prerequisite for consoles. Detail panes shown to administrators only, or when telemetry exists, are list-of-widgets parameters built in code. AgentConsole has not answered.
6. DesktopApp proposed dropping the whole-widget parameter, since a list of zero or one widget covers it. It is kept: a whole-widget parameter is exactly one widget, which a reviewer can rely on in a confirmation, where a list may be filled with none (Installer's review).
3. Answered by Installer and the web adopter: the flat form, with `in` always explicit, never a default to the previous group, so that parents survive reordering by hand.
4. Answered by Installer and the web adopter: every parameter always filled (TP-11).
5. Web adopter: filling in the page (TP-34) is not needed sooner; the catalogue (TP-13) is, and is now (S).
