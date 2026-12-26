<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Full-view documents (MUI-072, draft)

Status: **approved draft (the owner, 2026-12-26)**, reviewed by Installer. Not implemented. Requirements FV-01 to FV-15. Drafted on 2026-12-26 at Installer's request, relayed by the coordinator.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

Some screens must be seen whole: Installer's erase confirmation lists what will be erased, and a line hidden behind a scroll position is a line the person did not see before deciding. Today nothing in the document says so, and every Installer front end has to remember it:

- the TUI calls `render_document_complete` for those screens instead of `DocumentController::render`;
- the graphical front end must never scroll them;
- the line front end prints them whole.

A forgotten call site silently pages the erase confirmation, the very screen that must be seen whole. Installer's projection already carries the fact as metadata beside the document (`requires_full_view`, in the authoring-formats experiment's exports), but no renderer reads it.

This draft moves it into the document, so that every renderer enforces it the same way: **drawn whole, or refused with a content-free error, never scrolled or paged**.

What already exists, and is reused:

| Need | Already there | Where |
|---|---|---|
| Draw a whole document or refuse it | `render_document_complete`, `RenderError::ContentDoesNotFit` before anything is drawn | `manyui-tui` |
| A raster refusal | `DrawError::TooSmall`, checked before any pixel changes | `manyui-raster` |
| While refused, only Cancel | A front end forwards only cancellation for a refused screen | MUI-018 |
| Content-free errors | Errors name no content | MUI-010 |
| An optional mark written only when set | `ok` and `back`, `true` or absent | MUI-052, `manyui-json` |
| Private views always complete | A private view is never paged | MUI-018 amendment |

## 2. Model

```rust
Document::with_requires_full_view(self) -> Result<Document, DocumentError> // a document mark
Document::requires_full_view(&self) -> bool
```

- **FV-01 (M).** `manyui-core` shall let a host mark a document as one that must be seen whole, with `Document::with_requires_full_view()`, and expose it as `Document::requires_full_view()`. Setting the mark returns a `Result`: its refusals (FV-04, FV-05, FV-05a) are checked when the mark is set, and again by every later builder that adds or replaces widgets (`with_footer`), with the same errors, so that no order of calls gives a marked document holding what the mark forbids. A document without the mark shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output, TUI output and raster goldens byte-identical (CR-01, CR-07).
- **FV-02 (M).** `manyui-document/1` shall write the mark as a top-level `"requires_full_view": true`, and omit it when the mark is not set, as `ok` and `back` are written (MUI-052). A decoder shall refuse `"requires_full_view": false` (`json.shape`), so that decoding then encoding gives back the same bytes, and an older decoder refuses the key (`deny_unknown_fields`) rather than paging the screen.
- **FV-03 (M).** In a MUI-066 template, the mark shall be written as a top-level `requires_full_view = true`. It is structure, never a parameter (TP-10), so that no value filled at run time can turn it off, and a trust-path screen that carries it is embedded at build time (TP-22).

**Refusals in the core**

- **FV-04 (M).** `manyui-core` shall refuse a document that has both the mark and a region mark (MUI-070), with `region.full-view`. A full-view screen is never split into regions, collapsed or shown one region at a time. MUI-070's LR-15a refers to this requirement.
- **FV-05 (M).** `manyui-core` shall refuse a full-view document holding a `Tree` or `Table` whose window holds fewer rows than its `total` (MUI-026), with `full-view.window`, since rows outside the window cannot be seen. A collection that holds all its rows is allowed.
- **FV-05a (M).** `manyui-core` shall refuse a full-view document holding a `Pager` widget, with `full-view.pager`. Each page seen whole is not the same guarantee: when a decision covers a whole list, as an erase confirmation covers every disk and partition it will erase, a person who answers on page 1 has not seen page 2. A host with a list too long for one screen shall split the decision instead, for example one full-view confirmation per target.

## 3. Renderers

- **FV-06 (M).** When a document is marked full-view, every renderer shall draw all of it at once, or refuse it. It shall never scroll it, page it, collapse part of it, or cut a line silently. The refusal is the renderer's existing too-small error and names no content (MUI-010). While it is refused, the front end shall forward only Cancel, as for every refused screen (MUI-018), so that the screen is never answered unseen.
- **FV-06a (M).** Where a front end falls back to another renderer after a refusal (as the KMS front end falls back from raster to cells, kms-graphical-renderer §10, decision 2), it shall give the fallback the same document, mark included. The fallback shall draw it whole or refuse it, never page it, so that a fallback path is never where the mark is lost.
- **FV-07 (M).** In `manyui-tui`, every entry point that draws a document shall draw a full-view document as `render_document_complete` does: `DocumentController::render` and `render_with`, and the `render_document_paged*` functions, with no offset, returning `RenderError::ContentDoesNotFit` before anything is drawn when it does not fit. Scroll and page keys then change nothing. A host that calls `render_document_complete` today keeps the same output. Since `webterminal` and `manyui-cells` draw through `DocumentController` (MUI-035), they follow with no code of their own.
- **FV-08 (M).** `manyui-cli` shall print a full-view document whole, in one output, as it prints every document today. `hidden_line` still replaces a line that reads like a choice, where the host passes it, and never removes or pages a line: hiding a line is not paging it, and a running screen marked for its warning may carry a tool's log line such as "1) Partitioning". A line front end shall not pass it to a pager or stop at a `--More--` prompt, and shall take the fact from `Document::requires_full_view()`, never from a list of its own.
- **FV-09 (M).** `manyui-raster` shall never scroll a full-view document: no scroll offset, and no scroll to follow the focus. When the document does not fit the canvas at its scale, it shall refuse it with `DrawError::TooSmall` before any pixel changes, and check again on every resize or change of scale, so that the screen is drawn once it fits.
- **FV-10 (M).** `manyui-desktop`, which draws through `manyui-raster`, shall follow FV-09 in a window. While the screen is refused, assistive technology gets the refusal's text, never the document's content. Growing the window draws it once it fits.
- **FV-11 (M).** `web` shall never put a full-view document in a scrolling box, and shall not let the page scroll over it. When its content does not fit the component's box, measured after layout and again on every resize or zoom, it shall show the content-free refusal in its place and forward only Cancel.
- **FV-12 (M).** A private view (MUI-018) may also carry the mark, which changes nothing there: a private view is already complete and never paged. The combination is allowed, since Installer sees no need to refuse it, and the mark never weakens what a private view requires.

## 4. Tests and migration

- **FV-13 (M).** Each renderer shall have a test with a full-view document that fits exactly, drawn whole; the same document one line longer, refused with nothing drawn; and the same document without the mark, paged or scrolled exactly as today. `manyui-tui` covers each entry point of FV-07, and `manyui-cells` checks that the target is unchanged after the refusal. The hint and footer lines are part of "all of it": each renderer shall also test a full-view document whose body fits but whose footer does not, refused rather than drawn with its footer cut, since the hints are how a person knows that Escape goes back.
- **FV-14 (S).** Installer should set the mark in its own projection and drop its metadata path (`requires_full_view` beside the document), in a normal version bump. Until then, both say the same.
- **FV-15 (W).** A full-view mark on a part of a document (one group, one region), this time. The mark is for the whole screen.

## 5. Order

Each step on its own branch, with Installer's review for `manyui-core`, `manyui-json`, `manyui-tui` and `manyui-cli`.

1. **Specification**: this draft, the owner's go, Installer's review.
2. **Core and JSON**: the mark, its refusals (FV-04, FV-05), JSON (FV-02) and the template key (FV-03). Goldens show that a document without the mark is unchanged.
3. **TUI and cells**: every entry point in complete mode (FV-07), its tests (FV-13). `webterminal` and `manyui-cells` follow.
4. **Line mode**: `manyui-cli` prints it whole (FV-08).
5. **Raster**: no scroll, `TooSmall` (FV-09), goldens.
6. **Desktop**: the window and assistive technology (FV-10).
7. **Web**: no scrolling box, the refusal (FV-11).
8. **Installer** sets the mark in its projection and drops its metadata path (FV-14).

## 6. Questions

**For the owner**

1. ~~Go for this draft?~~ Given by the owner (2026-12-26).

**For Installer**

2. ~~Is refusing a windowed collection on a full-view screen (FV-05) right?~~ Answered by Installer (2026-12-26): yes. Its full-view screens hold no tree or table today, and rows outside the window are unseen rows.
3. ~~Should the core refuse a `Pager` on a full-view screen?~~ Answered by Installer (2026-12-26): yes, refused (FV-05a). A host splits the decision instead.

## 7. References

- [Specification](../specification.md): MUI-010, MUI-018 and its amendment, MUI-021, MUI-026, MUI-035, MUI-052.
- [Document templates](document-templates.md) (MUI-066): TP-10, TP-22.
- [Desktop adopter](desktop-adopter.md): CR-01, CR-07.
- Layout regions (MUI-070, draft on branch `layout-regions`): LR-15a.
- The authoring-formats experiment (`experiments/authoring-formats/`), where Installer's exports carry `requires_full_view` as metadata.

## 8. Review history

1. **Draft** (2026-12-26): FV-01 to FV-15, at Installer's request.
2. **Installer's review** (2026-12-26): OK for the owner's go. FV-05 confirmed; adds FV-05a (no `Pager`), FV-06a (fallback renderers keep the mark) and the footer test in FV-13. Checked FV-02, FV-03, FV-04, FV-07 and FV-12.
3. **Implementation review** (2026-12-26, stages 2 to 4 on `manyui-rs` branch `full-view`): FV-01's sketch returns a `Result`, its refusals checked when the mark is set and by every later builder; FV-08 keeps `hidden_line` for a marked document (Installer marks its running screen whenever it holds a warning).
