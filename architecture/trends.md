<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Multichannel trends (MUI-078, draft)

Status: **draft for review**, started with the owner's approval (2026-12-31) from Temporix Studio's consumer draft (`docs/studio-trends.md` in Temporix's specification, 2026-12-28), reviewed by the coordinator. The positions marked "agreed" were agreed between the coordinator and Temporix Studio; the coordinator's advice is marked as such and is to be confirmed in review. Not approved, not implemented. Requirements TR-01 to TR-46. Reviewers: Installer (core, JSON, TUI, line mode), KmsConsole (`manyui-raster`, the 7" panel), ClusterConsole (`web`), DesktopApp (AccessKit, Orca), and Temporix Studio as first consumer.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time). Temporix Studio's own requirements, which also use the prefix TR-, are cited here as "Studio TR-nn".

## 1. Why

Temporix Studio's logic analyser draws four channels of a capture on its own canvas, and its Measurements view exposes the same signals as a windowed ManyUI table, one row per retained sample, up to 65,536 samples. The 7" instrument panels of the microcontroller target (MUI-076) need the history of a few quantities. ManyUI-rs has no way to draw either: MUI-056 left `sparkline` out of stage 1 because a document is stateless and the contract's front end accumulates the history itself, and said that history "returns with the charts, from a host-written series" (instruments §5). MUI-076's question 8 asks for the priority of trend charts against MUI-056's stage-2 controls.

| Need | Already there | Where |
|---|---|---|
| A drawing backed by a navigable equivalent | `Tiles` and its mandatory `equivalent` | MUI-028, MUI-029 |
| Long, live collections with absolute positions | Windowed tables: `total`, `offset`, at most 4,096 held rows, `need` | MUI-026 |
| Revisions, stale intents, focus kept across windows | Revisions and the detached focus | MUI-027, MUI-027a to MUI-027z |
| Activation only on what was drawn | The pointer and activation rules | MUI-029 |
| Plots without colour as the only cue | Tones as tokens | MUI-030 |
| Text-only front ends | The fallback text and the equivalent | MUI-031 |
| Number alignment in the table | `Align::Number`, `Align::Decimal` | MUI-071 GV-32, GV-33 |
| Integer-only work on a microcontroller | `no_std` with `alloc`, `f64` emulated | MUI-076 §6, MC-19 |

This draft adds one widget that draws a host-reduced series and names an equivalent table that owns the samples. It adds no intent.

## 2. Principles

- **TR-01 (M).** A trend shall be a drawing of data the host has already reduced, and nothing more: every sample it summarises shall be a row of its equivalent table (TR-05), which owns the samples, keyboard navigation, `need`, Activate and accessibility. Nothing shall be known only from the plot.
- **TR-02 (M).** A renderer shall draw a trend from the revision it is given alone, and shall keep no history across revisions: the same document gives the same plot on every renderer that draws one. This is what MUI-056 lacked for `sparkline`.
- **TR-03 (M).** A trend shall add no intent. A pointer on it gives the equivalent table's existing intents, `select` and `need` (§4); no intent names a time, an interval or a channel.
- **TR-04 (M).** A document without a trend shall keep its construction, equality, `Debug`, screen ID, `manyui-document/1` JSON, line output, TUI output and raster goldens byte-identical.

## 3. Model

```rust
Widget::Trend {
    id: String,
    name: String,                    // accessible name, public (MUI-018)
    fallback: String,                // public text, possibly empty, as for Tiles
    equivalent: String,              // a Table of the same document
    axis: Option<(String, String)>,  // public start and end labels, host-formatted
    intervals: Vec<Interval>,        // shared by all channels, in display order
    channels: Vec<Channel>,
}
struct Interval { first: u64, count: u64 }   // absolute row range [first, first + count)
struct Channel { id: String, name: String, kind: ChannelKind, points: Vec<Point> } // one point per interval
enum ChannelKind { Digital { levels: Vec<String> }, Numeric { exponent: i8, unit: String, range: Option<(i32, i32)> } }
enum Point { Value { min: i32, max: i32, active: bool }, Gap, Unknown }
```

Errors are `DocumentError::InvalidTrend { widget, problem }`, each problem with a code, as instruments have.

- **TR-05 (M).** A trend shall name an `equivalent`, a `Table` of the same document; validation shall refuse a missing equivalent or one that is not a table (`trend.equivalent`), as for Tiles (MUI-028). A `Tree` is not accepted: row positions in a tree depend on expansion. Several trends may name the same table (agreed).
- **TR-06 (M).** `name` shall be non-empty; `name`, `fallback`, the axis labels, channel names, level names and units are public, pre-formatted text, checked like any text (MUI-018). The host formats them in the user's locale.
- **TR-07 (M).** A trend shall have 1 to 8 channels, each with a non-empty ID unique within the trend and a non-empty name (`trend.channel`). Channel IDs are stable across revisions; they are not item IDs.
- **TR-08 (M).** A `Digital` channel shall have 2 to 16 levels, each a non-empty public name such as "Low" and "High"; its values are level indices, below the number of levels (`trend.level`).
- **TR-09 (S).** A `Numeric` channel shall carry integers with a decimal exponent in −18..=18 and a public unit, possibly empty: a value `v` means `v × 10^exponent` of that unit, so that documents stay comparable and no `f64` is needed (agreed). Its optional `range`, with `lo < hi`, is the host's scale; a value outside it is drawn at the edge with an overflow mark (TR-33).
- **TR-10 (M).** Every channel shall hold exactly one point per interval (`trend.points`). In a `Value`, `min <= max`; `active` says the interval holds several changes of that channel, so that a short pulse survives zoom even when both extremes are equal (Studio TR-11). `Gap` (no sample retained) and `Unknown` (samples whose value is unknown) are explicit and never interpolated across (Studio TR-12).
- **TR-11 (M).** The host shall reduce the series: per interval and channel, the minimum and maximum of the samples in it, `active` when it holds two changes or more, and `Gap` or `Unknown` when any part of it is, so that a short gap survives reduction as a pulse does (the coordinator's advice). Intervals are drawn with equal widths; the host makes them equal spans of time, and the axis labels say which.
- **TR-12 (M).** Validation shall check each interval against the equivalent's exact `total` (MUI-026): `first <= total`, then `count <= total - first`, in that order so that nothing overflows; and each interval shall start at or after the previous one's end (ordered and disjoint, adjacent allowed) (`trend.interval`). A range may extend outside the held window, never beyond `total`. An interval with `count` 0 has no pointer target, and every channel's point in it shall be `Gap`, since it summarises no row (TR-01). A gap on one channel leaves the interval's rows selectable through the others.
- **TR-13 (M).** At most 8 channels and 2,048 intervals per trend (so 2,048 points per channel), counted by `Document::new` (`trend.limit`). These limits are provisional until measured (§8). The table keeps MUI-026's 4,096 held rows; an interval may summarise more.
- **TR-14 (M).** A trend shall not be in the footer or in a choice, and a document holding one is never a private view (`OnScreenError::TrendInPrivateView`), as for instruments.
- **TR-15 (M).** `manyui-document/1` shall write a trend as `"type": "trend"` with columnar integer arrays (`"first"`, `"count"`, and per channel `"min"`, `"max"` and `"state"`), so that its depth is constant, at most three levels below the widget's own object whatever the number of intervals (MC-55's bound holds), and no number is a float. A decoder shall give the codes above; an older decoder refuses it (`deny_unknown_fields`). The JSON Schema lists the type and the codes.

## 4. Pointer path

The plot is not a focus zone. Every intent goes to the equivalent table (agreed).

- **TR-16 (M).** Hover shall emit nothing. Tab never stops on a trend.
- **TR-17 (M).** When a pointer is pressed on the plot, the renderer shall hit-test the frame it drew, never a newer document (MUI-029): the plot spans its intervals in equal widths, and the position along it gives one interval and a fraction within it, whatever the renderer merged for lack of room. On an interval with `count` 0 it shall emit nothing and change no focus or selection, never searching neighbouring intervals.
- **TR-18 (M).** Within a populated interval, the renderer shall choose a row position by equally spaced centres, one per row in capture order, the closest centre winning and an exact tie going to the earlier row. This chooses a position, not the nearest time: the interval carries no per-row time. Equivalently, the row whose slice holds the pointer, a boundary between slices belonging to the earlier row. With `x` the pointer's offset along the plot, `W` the plot's width in the renderer's own integer unit and `n` intervals, the interval is `j = floor(x × n / W)` and the index within it is `max(0, ceil((x × n − j × W) × count / W) − 1)`, at most `count − 1`, computed in integers (`u128`), never floats, so that `manyui-raster` and `web` agree. Recommended rule, still open (§12, question 3).
- **TR-19 (M).** When the position is held, the renderer shall give the equivalent the zone's focus and focus that row, giving `select` as a press on a held row does (MUI-027k); this ends a detached focus.
- **TR-20 (M).** When the position is not held, the renderer shall give the equivalent the zone's focus, send `need` on the drawn screen and revision for a block containing the position (`NEED_BLOCK`, within `total` and 4,096 rows), store it as an absolute target with no origin, as Home and End are (MUI-027e), and leave the focus where it is. A later press replaces the target.
- **TR-21 (M).** When the revision answering arrives, the focus shall follow MUI-027c: a changed host `focused` wins, then the target, clamped to the last row if `total` shrank (MUI-027d). `select` shall then name the real held row's ID, from the release step once a frame shows it focused (MUI-027f). No ID is ever synthesised from an index. A host that replaces the content sets `focused` or changes the screen (MUI-027n), which drops the target; ManyUI never reads a generation in an ID.
- **TR-22 (M).** A pointer on the plot shall never activate, a double click included; a touch tap is a press (MUI-076), and a drag or a long press on the plot gives nothing in v1. Activate comes only from the equivalent's focused row once it is drawn (MUI-029).
- **TR-23 (S).** Each renderer that draws the plot should mark the interval holding the equivalent's focused row by a line and a change of shape, never colour alone, so that keyboard moves are visible on the plot.

## 5. Host rules

- **TR-24 (M).** The host shall give one equivalent row per retained sample, in capture order, with distinct IDs for samples at the same timestamp; a sample changing several channels is one row (Studio TR-02, TR-03).
- **TR-25 (S).** The host should form row IDs as `<generation>:<absolute index>`, with a new generation whenever the capture or view is replaced (Studio's form). This is a suggestion: ManyUI never parses an ID.
- **TR-26 (M).** A live host may change `total` at each revision and recomputes the intervals against it; it shall never reuse an ID for another sample after evicting the oldest.
- **TR-27 (M).** `select` shall never move a cursor, a probe or device state (Studio TR-09). This matters because `manyui-tui` (need-select) gives `select` once a `need` is answered: only Activate on a drawn row places a cursor, with the time of that held row (Studio TR-07).
- **TR-28 (M).** While a trend names it, the equivalent shall stay in capture order. A host that lets the table be sorted by another column answers such a sort with a revision without the trend, or with every `count` 0 (the coordinator's advice).
- **TR-29 (W).** A portable time intent, this time: an arbitrary time cannot be checked as present in a revision (MUI-027, MUI-029). Cursors between samples stay a host interaction, on the host's own surface (agreed).
- **TR-30 (C).** Cursor snapping, and host markers drawn on the plot at absolute row positions with a public label, could come later, each bounded.

## 6. Per renderer

- **TR-31 (M).** `manyui-cli` (line mode) shall print the fallback text in the trend's place, unnumbered and checked like any line, and the equivalent as MUI-031 prints a table; it never draws the plot. MUI-031's one-table rule applies, which is one reason for TR-05's shared equivalent.
- **TR-32 (M).** `manyui-tui`, `manyui-cells` and `webterminal` shall show the fallback text and the equivalent, as for Tiles, and no plot in v1 (proposed and flagged for Installer, §12, question 5): at 80 × 24 the table needs the rows, and a cell plot gives speakup and braille nothing the table does not.
- **TR-33 (M).** `manyui-raster` (KMS, `manyui-desktop`, the microcontroller target) shall draw the plot in the scheme's colours, one lane per channel with its name as text: a digital channel as levels with edges, a numeric one as its min-to-max band; activity, gaps, unknown values and overflow each by shape (a vertical stroke, an absence with a dashed baseline, hatching, an edge mark), never colour alone (MUI-030). Drawing and hit-testing use integers (MC-19). Below its minimum box, a trend falls back to its fallback text in a box, per trend, as instruments do.
- **TR-34 (M).** `web` shall draw the plot as SVG or canvas, in the scheme's custom properties, with the equivalent as a real table in the DOM, under the same strict CSP; it loads no chart library and no AFM module.
- **TR-35 (C).** `manyui-tui` could later draw a coarse strip for digital channels, one cell line per channel in the Linux console font (MUI-023).

## 7. Accessibility

- **TR-36 (M).** The plot shall take no focus. Its accessibility node is an image named by `name`, described by `fallback`, and related to the equivalent (AccessKit's `details` relation in `manyui-desktop`, `aria-details` in `web`) where the platform has one. Assistive technology reads samples from the table, never from the drawing (MUI-009).
- **TR-37 (M).** No live region or announcement of its own shall be added: a revision that changes the plot announces nothing; the table's focus moves are announced as any focus move.
- **TR-38 (S).** DesktopApp's Orca run should check that a pointer press on the plot announces the table row reached, and nothing from the plot.

## 8. Microcontroller limits

- **TR-39 (M).** Validation, the encoding and the raster's drawing of a trend shall need no `f64` and no float at all (MUI-076 §6).
- **TR-40 (M).** Before TR-13's limits are fixed, peak heap and decode stack for a document with 8 channels × 2,048 intervals shall be measured on the S31 (MC-37, MC-55) and confirmed by Installer and KmsConsole. Two `i32` per point give 128 KiB for 8 × 2,048 extrema alone; `Point` as a Rust enum is about 12 bytes, so about 192 KiB, plus 32 KiB of intervals, the table's rows, the JSON text (roughly 100 to 400 KiB at that size, by digits per value), the decoder and the renderer.

## 9. Tests

- **TR-41 (M).** `manyui-core` and `manyui-json` shall test each refusal with its code: missing equivalent, a tree as equivalent, `first > total`, `count > total - first` with `first` and `count` near `u64::MAX`, reversed and overlapping intervals (adjacent accepted), a range beyond `total` outside the held window, a points count unlike the intervals', a level out of range, `min > max`, nine channels, 2,049 intervals, the footer and the private view; Studio's worked example ((0, 1), (1, 2), (3, 1) accepted over four rows; (1, 2), (2, 1) and (3, 2) refused); a round trip; and TR-04's byte identity.
- **TR-42 (M).** The controller shall test the pointer path: a held row focused with its `select`; a row not held giving `need` and no `select`, then the answer giving `select` with the real ID; a changed host `focused` overriding the target; a `total` shrinking below it; a press on `count` 0 and a hover giving nothing; a double click activating nothing; TR-18's ties (midpoint of (1, 2) gives row 1, three quarters gives row 2).
- **TR-43 (M).** Renderer goldens: `manyui-raster` in light and dark, and once in grey only to show that every state is told by shape; line mode and TUI showing the fallback and the table; `web` in headless Chromium with the table in the DOM; `webterminal` by buffer parity with the TUI.

## 10. Won't, this time

- **TR-44 (W).** A graphics language or expressions in the document, fixed colours or layout, a mandatory transport, unbounded history, a binary sample buffer, and a separate sample service (agreed, Studio's won't list).
- **TR-45 (W).** Scrolling, zooming or panning the plot by pointer or wheel in the renderer; the host changes the range in a new revision.
- **TR-46 (C).** A shared time axis across several trends, aligned and drawn once (§12, question 6).

## 11. Alternatives considered

- **A. A new `Widget::Trend` (this draft).** Integer values, a mandatory equivalent, no front-end state; every renderer draws or falls back from the same document. Recommended.
- **B. An instrument kind under MUI-056's anywidget-instruments contract.** The contract's trend takes its series in binary buffers and keeps history in the front end's own state, both refused here (TR-02, TR-44); its traits are `f64` (`TraitValue::Number`); instruments take no focus and have no equivalent. It would need contract changes upstream or a ManyUI-only trait, and `web` would run the library's module where its state diverges from the document.
- **C. `sparkline` with a host-written series trait.** One channel, no equivalent, and a trait the contract does not have (instruments §5).
- **D. A host picture** (MUI-058 image, or MUI-055 drawing). No link from pixels to rows, no accessibility, and an image to decode on the microcontroller.
- **E. A time intent from the pointer.** Refused by TR-29.

## 12. Open questions

1. **Widget form** (the owner, Installer). A new `Widget::Trend` or an instrument kind under MUI-056? Recommendation: `Widget::Trend` (alternative A); `web` may later map it onto the library's chart module only if that module can draw a host-written series without state of its own.
2. **Channel kinds** (the owner, Temporix Studio, KmsConsole). Digital only first, or numeric too? Recommendation: specify both now so the wire format does not change, implement digital first (TR-08, **M**, for Studio's logic analyser), numeric next (TR-09, **S**, for the 7" panels).
3. **The pointer position rule** (Installer, KmsConsole). Equally spaced centres, ties to the earlier row (TR-18)? Recommendation: yes; it works with irregular samples and equal timestamps, and at about one pixel per interval a pointer says little about time.
4. **The limits** (Installer, KmsConsole). 8 channels and 2,048 intervals, counted at construction (TR-13)? Recommendation: keep them provisional until TR-40's measurement on the S31.
5. **The TUI drawing** (Installer). Table and fallback only in v1 (TR-32), the coarse digital strip a could (TR-35)? Recommendation: yes.
6. **Shared time axis** (Temporix Studio). Recommendation: a could (TR-46); several trends may already share one equivalent (TR-05).
7. **Priority against MUI-056's stage-2 controls** (the owner; MUI-076 question 8). Recommendation: trends first: Studio has a working consumer and fixtures, and trends add no intent and no isolation question, while controls reopen the web module's isolation and the gate's path (instruments §3, §4).
8. **Sorting the equivalent** (Installer). Is TR-28, a host rule, enough, or should the core refuse a sort direction on a trend's equivalent other than its capture-order column, which it cannot identify? Recommendation: the host rule.

## 13. Order

1. This draft, reviewed by Installer, KmsConsole, ClusterConsole, DesktopApp and Temporix Studio, and the owner's approval.
2. `manyui-core` and `manyui-json` (Installer): the widget, its checks and codes, the columnar encoding, digital channels, line mode and the TUI's fallback (TR-31, TR-32).
3. The controller's pointer path in the core's focus and the gates (TR-17 to TR-22), with TR-42's tests.
4. `manyui-raster` and `manyui-desktop` (KmsConsole, DesktopApp): the plot, AccessKit, the Orca run; then the S31 measurement (TR-40) fixing TR-13.
5. `web` and `webterminal` (ClusterConsole).
6. Temporix Studio's pilot on its Measurements view; numeric channels for the 7" panels.

## 14. References

- Temporix Studio, `docs/studio-trends.md` (Temporix specification, 2026-12-28): Studio TR-01 to TR-17, the window policy and the worked example.
- [Specification](../specification.md): MUI-009, MUI-018, MUI-023, MUI-024 to MUI-031. [Detached focus](detached-focus.md): MUI-027c to MUI-027f, MUI-027k, MUI-027n.
- [Instruments](instruments.md) (MUI-056): §2, §3, §5. [Icons and grid views](icons-grid-views.md) (MUI-071): GV-32, GV-33.
- The microcontroller target and touch (MUI-076, draft on branch `mcu-target`): §6, §10, MC-19, MC-37, MC-55, question 8; `MAX_JSON_DEPTH` (70, `manyui-rs` branch `json-depth`).

## 15. Review history

1. **Draft** (2026-12-31): TR-01 to TR-46, from Temporix Studio's consumer draft and the positions agreed between the coordinator and Temporix Studio, at the owner's approval to start drafting.
