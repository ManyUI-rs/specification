<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Control instruments (MUI-056 stage 2, draft)

Status: **draft for review**, not approved, not implemented. Requirements IC-01 to IC-59. DesktopApp's review, the web adopter's remarks and Installer's review are folded in (2026-12-26, §11); KmsConsole's and ClusterConsole's reviews are awaited. Reviewers: Installer (`manyui-core`, `manyui-json`, `manyui-tui`), KmsConsole (`manyui-raster` on KMS, input), DesktopApp (`manyui-desktop`, accessibility), ClusterConsole (`web`) and a web adopter (a notes application).

"Stage 2" here is the controls stage that [instruments](instruments.md) announces in its introduction, §3 (isolation) and §4 (safety). It is not step 2 of that document's order (§7, core and JSON for the display instruments), which is done.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

Stage 1 shows instruments that the host writes. The owner chose display first, with "controls that send a value (knobs, switches, push buttons, the emergency stop drawing)" as their own reviewed step ([instruments](instruments.md), introduction). Today a product that wants Start, Stop or a setpoint beside its gauges uses ordinary choices and a `TextEntry`. The playground's PackML example does this with ManyUI buttons. A panel operator expects switches, a selector and a knob.

This draft pins the same versions as stage 1: industrial `aea871f`, core `516d396`, contract `0.1.0.dev0`. Below is what the library's front end does when the person acts, read from `aea871f` and from the bundle the site vendors:

| Kind | What the view writes | When |
|---|---|---|
| `pushbutton`, `toggleswitch`, `rockerswitch`, `slideswitch` | `value` (from `mechanical_action` and the value it reads), `_pressed` and `_seq`, then `save_changes` | on press and on release, by pointer, Space or Enter |
| `selectorswitch` | `value` (a position label), then `save_changes` | on a press on a label, an arrow key, Home or End, or a change in its `<select>`; on release, a `spring_return` position writes `default_position` |
| `knob` | `value` on every drag move, wheel step and key; `save_changes` limited to `update_rate` Hz, the last value always sent | while dragging; also from its entry field, which commits on Enter **and on blur** |
| `numericentry` | `value`, then `save_changes` | on the keypad's Enter, and on a second Enter when the change exceeds `confirm_delta` |
| `emergencystop` | `value: true` | on press; only the host resets it |

- None of these kinds calls `send`. Their contract messages (`hb`, `latch_expired`) go from the host to the front end only.
- Each view draws its value from `model.get`, never from what it wrote. A model whose `set` changes nothing therefore keeps the host's value drawn. This is what makes the hybrid path possible for controls.
- Some state is still the view's own: the pressed look while a pointer or key is held (`awi-pressed`), the confirmation arming (`awi-armed`, three seconds by the page clock), the dragging class, the keypad's draft, the text in the Knob's entry field, and the native `<select>`. That `<select>` shows the person's pick until the next draw, one animation frame later.

## 2. Principles

- **IC-01 (M).** ManyUI-rs shall never be a safety function. No control, renderer, intent or host callback of ManyUI shall stop, interlock, trip or enable a machine by itself. A product that needs one wires it outside ManyUI, as the library's [safety notice](https://anywidgetinstruments.github.io/anywidget-instruments-industrial/safety/) says.
- **IC-02 (M).** `manyui-core` shall always refuse the `emergencystop` kind, as an instrument and as a control, whatever its traits or mode (`InstrumentProblem::EmergencyStop` and `ControlProblem::EmergencyStop`, JSON `instrument.emergency-stop` and `control.emergency-stop`). A document holding it shall be refused whole. An emergency stop is a hard-wired safety function, never a UI control. A drawing of one beside a real one would teach people to reach for the screen. No option, feature or later stage lifts this.
- **IC-03 (M).** A control's press or change shall be a request to the host, never an operation (MUI-004). The host decides, checks authority and freshness, and acts through its own paths (MUI-007). A renderer executes nothing.

## 3. Scope

| Kind | ManyUI meaning | Change it gives | Text form (§6.4) |
|---|---|---|---|
| `pushbutton` | an action | `Press` | a button |
| `toggleswitch`, `rockerswitch`, `slideswitch` | a boolean choice | `Set(Bool)` | a two-state choice |
| `selectorswitch` | a choice among 2 to 5 positions | `Set(Position)` | a choice among the positions |
| `numericentry` | a bounded number with step and unit, typed | `Set(Number)` or `Typed(text)` | an entry |
| `knob` | a bounded number with step and unit, turned | `Set(Number)` | an entry operated by steps |

- **IC-04 (M).** `ControlKind` shall be a closed, `#[non_exhaustive]` enum of the seven kinds above, written as the contract's `_kind` in JSON. Any other kind shall be refused (`control.kind`).
- **IC-05 (W).** In this stage these stay out: momentary actions and hold-to-run (`switch_until_released`, `latch_until_released`); spring-return positions; the SCADA faceplates (valve, motor, pump, PID); alarm acknowledge and shelving, which use `send`; and recipe tables. A momentary command relies on a release that may never arrive, for example when the page is hidden, the link is lost or the pointer is cancelled. That makes it an enabling device, which is a safety function (IC-01).

## 4. Model: `Widget::Control`

`manyui-core` adds a public widget, next to `Widget::Instrument`:

```rust
Widget::Control {
    id: String,
    kind: ControlKind,       // PushButton, ToggleSwitch, RockerSwitch, SlideSwitch,
                             // SelectorSwitch, NumericEntry, Knob
    name: String,            // the accessible name, required, such as « Pompe P-101 »
    text: String,            // the text equivalent, required: the state in words, « en marche »
    display: Option<String>, // the value as the host formats it, « 60 % »
    enabled: bool,
    confirm: bool,           // a change needs a confirmation screen (IC-25)
    error: Option<String>,   // the host's message for this control, such as « Refusé : mode local »
    ranges: Vec<Range>,      // numeric kinds only, by role (stage 1)
    traits: Vec<(String, TraitValue)>, // host-written traits, in order
}
```

- **IC-06 (M).** `name` and `text` shall be required, not empty, and bounded as in stage 1. `display` and `error`, when present, shall be non-empty and bounded the same way. Text renderers show `name`, the separator, then `text` (`instrument_text`, unchanged). The host writes all four, because states, units, number formats and refusals are the product's words.
- **IC-07 (M).** Traits shall be validated against the generated table of stage 1, extended with the seven control kinds by `tools/instruments/generate.py`. Every stage-1 refusal applies. In addition, these traits shall be refused:
  - `mode`: a control is always in control mode, and the web adapter writes it;
  - `disabled`: `enabled` replaces it;
  - `confirm` and `confirm_delta`: the library's own arming is local, timed by the page clock and unseen by the text renderers. `confirm` replaces both (IC-25). A host that wants a confirmation for large changes only answers such a change with its own confirmation screen;
  - `mechanical_action`, `default_state` and `latch_timeout`: the kind decides (IC-30). A latch is the host's business;
  - `spring_return` and `default_position`: see IC-05;
  - `entry` on a knob: typing uses `numericentry`, since the Knob's field commits on blur;
  - `_pressed`, `_seq` and `alarm_level`: their writer is not `host`.
- **IC-08 (M).** Each kind shall carry a valid state:
  - a push button has no `value`. Its state is shown by `lamp`, `text` and the control's `text`;
  - a switch carries a boolean `value`;
  - a selector carries `positions` (2 to 5 distinct labels, as the contract allows) and a `value` that is one of them;
  - a numeric control carries finite `min` < `max` and a finite `value` with `min` ≤ `value` ≤ `max`. `step` ≥ 0 is optional and defaults to 0, which means no snapping. Where `scale` is `log`, `min` > 0 and `step` is 0.

  No other default is read: a control states what core checks. Otherwise the problem is `control.value`.
- **IC-09 (M).** A control shall be in the body only: never in the footer (`control-in-footer`), never a choice, and never in a private view (`OnScreenError::ControlInPrivateView`).
- **IC-10 (M).** The stage-1 limits shall count controls together with instruments: traits, strings, arrays, ranges and the per-document totals.
- **IC-11 (M).** Errors shall be `DocumentError::InvalidControl { widget, problem }`. `ControlProblem` is `#[non_exhaustive]` and has the variants `Kind`, `EmergencyStop`, `Name`, `Text`, `Display`, `Error`, `Trait { name }`, `Value { name }`, `Writer { name }`, `Range` and `TooLarge`. The JSON codes are `control.kind`, `control.emergency-stop`, `control.name`, `control.text`, `control.display`, `control.error`, `control.trait`, `control.value`, `control.writer`, `control.range`, `control.too-large`, and `control.invalid` for a problem added later.
- **IC-12 (M).** `manyui-document/1` shall gain the type `control`. Its fields come in the order of the model. `display` and `error` are written only when present, `confirm` only when true, and `ranges` only when not empty. A document without a control shall encode byte-identically, and an older decoder refuses one that has a control (`deny_unknown_fields`):

```json
{"type": "control", "id": "pump", "kind": "toggleswitch", "name": "Pompe P-101",
 "text": "en marche", "enabled": true, "confirm": true,
 "traits": {"value": true, "orientation": "horizontal"}}
{"type": "control", "id": "setpoint", "kind": "knob", "name": "Consigne de niveau",
 "text": "60 %", "display": "60 %", "enabled": true,
 "traits": {"value": 60, "min": 0, "max": 100, "step": 5, "unit": "%"}}
```

## 5. Intents

```rust
struct ControlIntent {
    screen_id: String,
    revision: Option<u64>,
    widget: String,
    change: ControlChange,
}

enum ControlChange {
    Press,                 // push button
    Set(ControlValue),     // the value asked for, absolute
    Typed(String),         // number entry: the text as typed, parsed by the host
}

enum ControlValue { Bool(bool), Position(String), Number(f64) }
```

**Checks**
- **IC-13 (M).** `Document::check_control_intent(&intent)` shall check the following, in the manner of `check_entry_intent` and `check_item_intent`:
  - the screen (`StaleScreen`) and the revision (`StaleRevision`);
  - that the widget is a control of the body (`UnknownWidget`) and enabled (`Disabled`). A selector that is `keyed` and `locked` counts as disabled;
  - that the change fits the kind (`UnsupportedAction`): `Press` for a push button only; `Set(Bool)` for a switch; `Set(Position)` for a selector; `Set(Number)` for a number; `Typed` for `numericentry` only;
  - for `Set(Position)`, that the position is one of `positions` (`InvalidValue`);
  - for `Set(Number)`, that the number is finite (`InvalidValue`) and within `min..=max` (`OutOfRange`). Where `step` > 0, it shall also be `min`, `max`, or within 1e-9 × (`max` − `min`) of `min + k × step` for an integer `k` (`OffStep`);
  - for `Typed`, the text rule of IC-15 (`InvalidText`).

  `IntentError` gains `InvalidValue`, `OutOfRange` and `OffStep`. A renderer checks before it sends. The host checks again on receipt, against the document it showed, then decides.
- **IC-14 (M).** Every control intent shall be bound to its revision. Unlike text edits (MUI-048 §4), a change is absolute: it names the value asked for. So it never composes, and repeating one does no harm. A switch pressed twice before the answer asks for the same value twice.

**The value the person typed**
- **IC-15 (M).** `Typed` shall carry the text the person entered in a renderer that has no number parser of its own (raster, TUI). It shall be 1 to 64 bytes, with no control character, line break or bidirectional control. The host parses it in the product's locale (a decimal comma or a full stop, a unit, a `value_labels` name). It answers with the new value, or with an `error`. Renderers never parse a number from text, since the locale is the product's, as is the `display` text the host parses back (Installer, 2026-12-26).
- **IC-16 (M).** The keypad draft, like an input method's composing text (MUI-048 §4), shall be the renderer's. It is drawn and spoken as typed, and never enters the document or an intent until Enter. Escape drops it.
- **IC-17 (M).** Where the web library parses the number itself (the keypad), the component shall send `Set(Number)`. Before checking it, the component snaps the number to the step grid by the library's own rule (`snap`), since the keypad does not snap. A number outside `min..=max` shall not be sent: the component shows and speaks `Labels::refused` beside the control (IC-32).

**JSON**
- **IC-18 (M).** `manyui-intent/1` shall gain the event `control`, with the change as `"press"`, `{"set": true}`, `{"set": "AUTO"}`, `{"set": 65}` or `{"typed": "62,5"}`. The decoder maps the JSON type of `set` to `ControlValue`, and core checks it against the kind:

```json
{"type": "control", "version": "manyui-intent/1", "screen_id": "station", "revision": 12,
 "widget": "pump", "change": {"set": false}}
```

**The host answers; the control shows the host's value**
- **IC-19 (M).** The host shall answer every control intent with exactly one new document: a new revision of the same screen (accepted, clamped or refused, even when nothing changed), or the confirmation screen of IC-25. It shall never answer several intents with one revision. Renderers count their intents in flight as for text edits (MUI-048 §4), with the same caveat about other revisions sent in between. The count is one per screen, shared by text entries and controls: each new revision of the screen counts one off, and the hold ends at zero. Answers are revisions of the whole screen, so a count per widget would let two widgets' answers cross. Coalescing stays per control (IC-21) (Installer, 2026-12-26).
- **IC-59 (C).** An intent could carry a sequence number that the host echoes in its answer, so that a renderer matches each answer to its intent and the caveat of IC-19 about other revisions sent in between goes away. Not needed for this stage (Installer, 2026-12-26).
- **IC-20 (M).** A control shall always be drawn from the document: the host's value, lamp and text. No renderer draws a value it asked for and has not yet received. The pressed look while a pointer or key is held is allowed. It is a press, not a value, and it ends at release.
- **IC-21 (M).** While a control's intent is unanswered, the renderer shall hold:
  - further changes of the same control are coalesced: only the latest is kept, and it is sent on the answer's revision once that is drawn, after being checked again against it. It is dropped if the check fails, or if it equals the host's value;
  - other intents are held as MUI-048 §4 holds them. Cancel and interrupt are never held.

  **(S)** When an intent stays unanswered for more than 200 ms, the control shall be drawn **pending**. The mark is a renderer's (raster: a dashed outline and `Labels::pending`, « en attente »; web: `aria-busy` and a badge; TUI: the suffix `Labels::pending_suffix` and `Labels::pending` in the hints), with the host's value still drawn. The TUI's suffix comes from `Labels`, never a literal in the renderer, so the product chooses a mark its console font draws: a literal ` …` (U+2026) depends on the font, and the console profile would transliterate or, under `MissingGlyphs::Escape` (UT-14b), escape what it cannot draw (Installer, 2026-12-26). Pending is a draw-time parameter, like composing text, never in the document, so goldens pin it. With an in-process host the answer comes first and nothing flickers.
- **IC-22 (M).** A refusal shall be shown by the host's answer. The value stays as it was, and `error` says why. Renderers draw the error under the control with the warning prefix and give it as the control's description. It is spoken once, when it appears or changes. Where the answer leaves the value unchanged with no `error`, speech says `Labels::refused` (MUI-048 §5).

**Rate**
- **IC-23 (M).** A renderer shall send at most one intent in flight per control (IC-21). It sends no more than `update_rate` per second (the contract's default is 30), and never more than 30 per second, whatever the trait says. The last value of a drag, a key repeat or a wheel turn is always sent, as the held value of IC-21, unless IC-54 drops it. One drag therefore gives at most 30 intents per second, and with a slow host one per answer.
- **IC-24 (M).** A renderer shall send no intent while its document is stale:
  - no frame of it is on screen (the gate is closed, MUI-022). On the desktop this includes a hidden, minimised or occluded window (IC-54);
  - a newer document has arrived but has not been drawn;
  - its screen has been replaced.

  Held values are dropped when a new `screen_id` arrives. **(S)** While the host marks the document offline (MUI-062), no intent is sent either.

**Confirmation**
- **IC-25 (M).** Where a control has `confirm`, the change shall be a request for confirmation, never the command:
  - `check_control_intent` returns `Ok(ControlCheck::Confirm)` instead of `Ok(ControlCheck::Direct)`. `ControlCheck` is a `#[must_use]`, `#[non_exhaustive]` enum, so that a host cannot overlook it and a later check can add a case (Installer, 2026-12-26);
  - the host answers with a confirmation screen, as for destructive actions (MUI-007, MUI-031). It names the control, the equipment and the current and requested values. Back is its first choice, and only its confirm choice is the command;
  - the control keeps the host's value until then;
  - renderers mark a `confirm` control: its description adds `Labels::asks_confirmation`, and the raster draws a small mark that is more than colour;
  - `confirm` shall be refused on a knob (`control.confirm`). A confirmed setpoint uses `numericentry`, whose value is committed once.

**Keys and pointer, in every interactive renderer**
- **IC-26 (M).** When a push button or a switch has the focus, Space or Enter shall press it on release. An auto-repeated key shall be ignored (MUI-022). A pointer press then release inside it gives the change, and a release outside cancels it. A selector moves one position with the arrows, and to the ends with Home and End. A number moves one step with the arrows (one hundredth of the span when `step` is 0) and ten steps with Page Up and Page Down. A step goes from the value held for that control (IC-21), that is the latest value asked for and not yet answered, held or in flight; else from the host's value. The change stays absolute (IC-14): each intent names a value, snapped and clamped, and checked as IC-13 says. Keys therefore add up as a person expects: five Up presses on a slow host ask for five steps, not one. AccessKit's `Increment` and `Decrement` (IC-38) step the same way. A drag keeps its fixed base (IC-36) (Installer, 2026-12-26).
- **IC-27 (S).** The wheel shall change a knob only while it has the focus, as the library does, so that scrolling the body never turns a knob. In the raster, Shift makes the wheel fine (IC-36).
- **IC-28 (M).** A focus that a revision moves shall never act (MUI-024, MUI-029). Keys of an input method's composition shall be ignored (MUI-022).
- **IC-57 (M).** When a key would act on a focused control (IC-26, IC-41), or start its draft (IC-41), and the frame on screen did not draw that control whole in view, the renderer shall only scroll the control into view and act on nothing. The next key, once a frame shows the control whole, acts. This is MUI-029's rule for rows and tiles, and KG-08a's for a list's cursor ([KMS graphical renderer](kms-graphical-renderer.md), §6.4, under review), applied to controls in every interactive renderer: without it, Space on a switch below the fold would toggle equipment the person has not seen (Installer, 2026-12-26).

## 6. Renderers

### 6.1 `web`

- **IC-29 (M).** For each control, the component shall give the library an AFM model whose writes are translated into intents instead of being applied:
  - `get` returns the document's traits only. The model never changes its own state, and never fires a change event for its own writes: it waits for the host's revision, which goes through `update` as in stage 1;
  - `set(name, value)` records `value` in a write buffer when `name` is `value`, and ignores every other name, `_pressed` and `_seq` included;
  - `save_changes()` turns the buffer into at most one change (a push button's write into `Press`), checks it against the document shown (IC-13), and holds or sends it (IC-21, IC-23, IC-24). The library's own rate limit still runs before it;
  - `send` stays a silent no-op. These kinds send no message;
  - none of these methods ever throws, and the model holds no header, callback or engine of the host (stage 1).
- **IC-30 (M).** The component shall write the traits the kind decides:
  - `mode: "control"`, `disabled: !enabled`, `confirm: false`, `confirm_delta: null`, `_heartbeat: 0` and `_session: ""`;
  - for a push button, `mechanical_action: "latch_when_released"` and `value: false`;
  - for a switch, `mechanical_action: "switch_when_released"`;
  - for a selector, `spring_return: []`;
  - for a knob, `entry: false`.
- **IC-31 (M).** Isolation (stage 1 §3, re-examined):
  - the pinned bundle the host serves still runs in the page realm;
  - any other module runs in the sandboxed frame. There its `set` and `save_changes` reach the component only as `postMessage` data, translated and checked the same way;
  - in both cases, library code can call `set` at any time with any value, so its writes are never trusted. The core check and the rate bound apply to every write, and the host authorises every intent (IC-45).
- **IC-56 (M).** On touch devices, a knob shall take the drag only after a deliberate gesture (the web adopter, 2026-12-26):
  - a vertical drag that starts on the knob and passes `touch_drag_threshold`, a component parameter, 8 CSS px by default. Until then the knob takes no value and sends no intent, so a tap or a short slip never turns it;
  - the component sets `touch-action: none` on the knob element only, never on its container, so the page or side panel around it scrolls normally. The library uses pointer capture but sets no `touch-action` itself.
- **IC-32 (M).** The component shall draw, outside the library's container, the pending badge and `aria-busy` (IC-21), the error with `aria-describedby` (IC-22), and the local refusal of IC-17. The library's arming and its stale badge never show, since the component turns both off.
- **IC-33 (S).** Headless Chromium tests shall cover:
  - a press, a toggle, a selector move, a knob drag and a keypad entry, each giving exactly the intents expected;
  - a drag on a host that answers late, giving at most one intent in flight and the last value;
  - a module calling `set` in a loop, staying bounded;
  - a touch drag on a knob shorter than `touch_drag_threshold` giving no intent, and a touch scroll on its container moving the page (IC-56);
  - all of it under the strict CSP of stage 1.

### 6.2 `manyui-raster` (KMS, `manyui-desktop`)

- **IC-34 (M).** The raster shall draw each kind natively in the scheme's colours, with its state always written as text, so that colour is never the only cue:

| Kind | Drawing | Minimum box at scale 1 |
|---|---|---|
| `pushbutton` | a button as for MUI-052, rectangular or round (`shape`), a lamp ring when `lamp` is not null, the state in text | 96 × 48 |
| switches | a lever, a rocker or a slide, with its two ends labelled by `text` words, not by colour | 96 × 48 |
| `selectorswitch` | a dial with the position labels around it, and a pointer | the dial plus its measured labels, and at least 160 × 120 |
| `knob` | an arc scale with ticks, ranges by role, a pointer, and the value as text | 160 × 160 |
| `numericentry` | a value box with the `display` or the draft, and − and + buttons | 200 × 48 |

  A control narrower than its minimum shall be drawn in its text form (§6.4) in a box, still operable. That is a per-control fallback, never a refused frame, reported like an instrument's.

  A selector's minimum depends on its labels: the dial, plus the widest labels measured in the scheme's font on each side of it. 160 × 120 is only a floor. Labels such as « MANUEL » and « ARRÊT » are about 60 px each in Noto Sans, so 160 × 120 cannot hold five positions. Where the measured labels do not fit the box, the selector shall be drawn in its text form, as above (DesktopApp, 2026-12-26).
- **IC-35 (M).** Every change from a key or the pointer shall go through the gate (MUI-022) as an action (`KeyKind::Action`): it is accepted only on the presented frame. While no frame is presented, a drag move or a key held by the gate (`UnseenFocus`) is kept as the latest held value, and sent once the frame is presented (IC-21), unless it expires first (IC-54). A pointer press focuses the control. Actions of assistive technologies do not come through this gate; IC-53 binds them to the presented frame instead.
- **IC-54 (M).** On the desktop, a held change shall expire (DesktopApp, 2026-12-26):
  - "no presented frame" includes a hidden, minimised or occluded window, which gets no frame callbacks;
  - a held value (IC-35) is dropped when the window loses visibility or focus, and in any case after `held_expiry` without a presented frame. `held_expiry` is a renderer parameter, 1 s by default;
  - a release that comes while no frame is presented ends the drag, and nothing is sent: the held value is dropped;
  - a cancelled pointer grab (on Wayland, a pointer leave with no button release) ends the drag, and nothing more is sent. Values already in flight are answered as usual.
- **IC-36 (M).** Knob drag: a vertical drag of 200 logical px, that is 200 × the scale in device pixels, shall sweep the whole span. The value is computed from the drag's start on the host's value, snapped to `step` and clamped. The angle of the pointer is not used, so that a press near the centre never jumps. In addition (DesktopApp, 2026-12-26):
  - the drag's base stays the host's value at the drag's start, even when an answer arrives mid-drag. The value asked for follows the pointer from that base and is never rebased on an answer, so a clamped answer does not make the knob jump. The knob is still drawn with the host's value (IC-20);
  - Shift is a fine modifier for drag and wheel: it divides the rate by 10. A drag then needs 2000 logical px for the span, and a wheel notch moves a tenth as far. Where `step` > 0, the fine movement accumulates and the value still snaps to `step`.
- **IC-37 (M).** On KMS there is no input method and no touch: keys come from xkb, and the pointer is required (MUI-052).

### 6.3 Desktop accessibility

- **IC-38 (M).** `manyui-raster` shall give each control an accessibility node, and gui-desktop shall map it as follows:

| Kind | AccessKit role | State | Actions |
|---|---|---|---|
| `pushbutton` | `Button` | the lamp, if any, in the description | `Click` gives `Press` |
| switches | `Switch` (AT-SPI `ToggleButton`, IC-51) | `toggled` from `value`, always `True` or `False` (AT-SPI `Pressed`) | `Click` gives `Set(!value)` |
| `selectorswitch` | `RadioGroup` (AT-SPI `Panel`, named), with one `RadioButton` per position (IC-50) | the host's current one checked (AT-SPI `Checkable` and `Checked`), and focused | `Click` on a position gives `Set(position)` |
| `knob` | `Slider` | `numeric_value`, min, max, step, and the value text as drawn | `Increment` and `Decrement` give `Set(value ± step)`, from the base of IC-26; `SetValue` with a number gives `Set(Number)` (IC-52) |
| `numericentry` | `SpinButton`, not a text input (IC-52) | as the knob, the draft as its value text while one is typed | `Increment`, `Decrement`; `SetValue` with a number gives `Set(Number)`; `SetValue` with text is not accepted |

  Every node has `name` as its name. Its description is `text`, then the error, then `Labels::asks_confirmation` where there is one. It is disabled when not enabled (a selector's radios too, IC-50), and busy while pending. These controls take focus, so the stage-1 rule of no value interface does not apply to them. Whether Orca reads them correctly is checked in the VM test of IC-55.
- **IC-50 (M).** Selector (DesktopApp, 2026-12-26):
  - the accessibility focus shall go to the `RadioButton` of the host's current position, never to the group. After an answer that changes the position, the focus follows to the newly checked radio. That move never acts (IC-28);
  - a selector that is `keyed` and `locked` marks every radio disabled, not only the group (IC-13);
  - AT-SPI maps `RadioGroup` to `Panel`, so the group carries the control's `name`, which is read on entry. Checked radios get `Checkable` and `Checked`.
- **IC-51 (M).** Switch: AccessKit `Role::Switch` becomes an AT-SPI `ToggleButton` with `State::Pressed`. Orca says "toggle button, pressed" or "not pressed". That is acceptable, since the description carries the host's words (`text`). `toggled` shall always be set explicitly, to `True` or `False`, never `None` (DesktopApp, 2026-12-26).
- **IC-52 (M).** `SetValue` (DesktopApp, 2026-12-26):
  - `ActionData::NumericValue(f64)` on a `SpinButton` or on a knob's `Slider` gives `Set(Number)`. It is locale-free, since the assistive technology has already parsed it. The renderer snaps it to the step grid as in IC-17, then checks it with `check_control_intent` (IC-13). A number that fails the check is not sent, and speech says `Labels::refused`;
  - the knob accepts `SetValue`, for voice control and switch access, under the same in-flight and rate bounds (IC-21, IC-23). It is not refused;
  - `numericentry` is **not** exposed as a text input: it is a `SpinButton` with `NumericValue` only. `ActionData::Value(String)` is not accepted and gives no intent, so `Typed` comes only from keys (IC-15, IC-41). This keeps text parsing with the host and gives assistive technologies one numeric path.
- **IC-53 (M).** AccessKit actions (`Click`, `Increment`, `Decrement`, `SetValue`) do not come through the keyboard or pointer gate. They shall be accepted only against the accessibility tree published with the presented frame, and bound to that frame's revision. An action on a node of another tree, or while no frame is presented, gives no intent. This is the rule MUI-022 gives keys, so a screen reader can never act on a control the person has not been shown (DesktopApp, 2026-12-26).
- **IC-39 (S).** Speech, as for text entries (MUI-048 §5): on focus, the name, the role, the state, then the error. After a change, it speaks only when the host's document arrives, saying the new state, never from the key. For a focused `Slider` or `SpinButton`, the renderer relies on the node's value update, which Orca already speaks, and adds no live announcement. The only announcements are the error, once (IC-22), and `Labels::refused` (DesktopApp, 2026-12-26).
- **IC-55 (M).** The Orca run in the VM (§8, step 3) shall check (DesktopApp, 2026-12-26):
  - a switch: its name is read, then "pressed" or "not pressed", then its description (IC-51);
  - a selector: the group's name is read on entry, then the checked position (IC-50);
  - a knob and a number entry: the display text (« 60 % ») is spoken through AT-SPI `Value`, not only "60". If it is not, the renderer puts the display text in the description as well.

### 6.4 TUI, cells, line mode, `webterminal`

- **IC-40 (M).** Text renderers shall draw a control as an ordinary ManyUI control holding `{name}{separator}{text}`:
  - a push button as a focusable button row;
  - a switch as a two-state row;
  - a selector as a row whose arrows move between positions;
  - a number as an entry.

  The error is drawn on the next line as a `Warning`. The keys of IC-26 give the **same** `ControlIntent`, never a `Select` or an `EntryIntent`. A control row shall never read or act as a choice of the screen (Installer, 2026-12-26):
  - Enter or Space on a push button or a switch row gives `Control`, never `Select`, so that "toggle the pump" is never "answer the screen";
  - a control row never carries the choice marker (`> `) or a choice's ID. It carries a mark of its own that is not colour alone, such as its state between brackets, and its focus is shown by reverse video and the terminal cursor.

  `DocumentKey` and `Outcome` gain `Control`. Controls are focus zones in document order with the entries, and the terminal cursor is placed on the focused one (MUI-048 §5).
- **IC-58 (M).** `manyui-tui` shall have a test of a screen holding choices and a switch below them (Installer, 2026-12-26):
  - with the focus on the switch row, Enter gives `Outcome::Control` with `Set(!value)`, and no `Select`;
  - with the focus on a choice, Enter gives `Select`, and no `Control`;
  - the switch row holds neither the choice marker nor a choice's ID, and holds its own mark;
  - with the switch not drawn whole in view, the first Space or Enter scrolls it into view and gives no outcome; the next one gives `Control` (IC-57).
- **IC-41 (M).** On a focused `numericentry`, digits, signs and decimal marks shall start a draft, drawn in reverse video. Enter sends it as `Typed`, Escape drops it, and Up and Down step as IC-26 says. A knob takes no draft.
- **IC-42 (S).** Line mode shall number each push button, each switch and each selector position after the choices, so that no number names two things (MUI-031). Selecting a number gives the control's intent. Numbers are shown as text only: line mode cannot edit, as for text entries.
- **IC-43 (M).** `webterminal` shall stay `manyui-tui` over a buffer: its controls are the TUI's, with the same intents.
- **IC-44 (M).** Until a text renderer's stage is done (§8), it shall refuse a document holding a control with an explicit error that names no content (MUI-010), never a partial drawing.

## 7. Security

- **IC-45 (M).** Every intent shall be checked twice, by the renderer before it sends and by the host on receipt (IC-13), and authorised by the host (MUI-007). Neither the library's code nor a renderer's check grants anything. A pinned bundle in the page realm can make credentialed requests itself, so the pin and review of stage 1 remain the defence against it. The gate is the path for intents, not a sandbox.
- **IC-46 (M).** The number of intents shall be bounded by IC-21 and IC-23, whatever the module calls and however fast the pointer moves.
- **IC-47 (M).** No intent shall be sent while the document is stale (IC-24). An intent's revision binds it to what was drawn (MUI-027). An action of an assistive technology is bound the same way, to the tree of the presented frame (IC-53).
- **IC-48 (M).** A control shall never hold private or secret data. Its name, text, display, error and traits are public (MUI-018), and so is a `Typed` text. A product shall never use a `numericentry` for a PIN or a code: it uses `SecretEntry` (MUI-047). The renderer cannot check this; the product's review does.
- **IC-49 (S).** A refusal logged by a renderer or a host shall name the widget, the kind and the problem, never the value or the typed text (MUI-010).

## 8. Order

1. This specification, reviewed by Installer, KmsConsole, DesktopApp, ClusterConsole and the web adopter.
2. `manyui-core` and `manyui-json` (Installer's review): `Widget::Control`, the extended table, the `emergencystop` refusal for instruments and controls, `check_control_intent`, `ControlCheck`, the document type and the `control` event, and their schemas. Text renderers refuse controls explicitly (IC-44). Line and TUI goldens do not change.
3. `manyui-raster`: drawings, keys and pointer through the gate, held drags and the pending mark, with goldens in both schemes (on the build machine). Then gui-desktop: AccessKit (IC-38, IC-50 to IC-53), the held-change expiry (IC-54), and the Orca run (IC-55).
4. `web`: the translating model, the traits of IC-30, the pending and error marks, the knob's touch threshold (IC-56), and the headless tests of IC-33.
5. `manyui-tui`, `manyui-cells`, `manyui-cli` and `webterminal`: the text forms and keys of §6.4, the reveal rule (IC-57) and the TUI test of IC-58.
6. The playground: the PackML example switches from ManyUI buttons to control instruments (Start, Stop and Reset as push buttons, the mode as a selector, a speed setpoint as a knob, with `confirm` on Stop), and the pump-station example application gains its setpoint as a `numericentry`.

## 9. Open questions

**Installer (`manyui-core`)**
1. Settled: a separate `Widget::Control` (§4) (Installer, 2026-12-26).
2. Settled: absolute changes bound to their revision (IC-14). Steps go from the value held for the control, else from the host's value, so keys add up on a slow host (IC-26) (Installer, 2026-12-26).
3. Settled: `ControlCheck::Confirm` returned by the check, `ControlCheck` being a `#[must_use]`, `#[non_exhaustive]` enum (IC-25) (Installer, 2026-12-26).
4. Settled: `Typed` parsed by the host, in the product's locale (IC-15) (Installer, 2026-12-26).
5. Settled: one count per screen, shared by entries and controls, with coalescing per control (IC-19, IC-21). An echoed intent sequence is left as a COULD (IC-59) (Installer, 2026-12-26).

**KmsConsole (KMS input)**
1. The drawings and minimum boxes at 1024 × 768. DesktopApp's measured selector minimum is folded into IC-34.
2. The knob's vertical drag of 200 px, and the wheel only on focus. DesktopApp's logical pixels, Shift and fixed base are folded into IC-36.
3. Drags held by the gate as the latest value (IC-35). DesktopApp's expiry (IC-54) is written for the desktop; whether KMS takes it too is open.
4. The pending mark after 200 ms, as a draw-time parameter.

**DesktopApp (desktop)**
1. Settled: the roles of IC-38 are kept, `RadioGroup` for the selector included, with the focus on the current radio and every radio disabled when keyed and locked (IC-50) (DesktopApp, 2026-12-26).
2. Settled: AT-SPI maps `Switch` to `ToggleButton` with `Pressed`, and `toggled` is always explicit (IC-51); the Orca run checks it (IC-55) (DesktopApp, 2026-12-26).
3. Settled: no. `SetValue` with a number gives `Set(Number)` on the number entry and the knob, and `numericentry` is not a text input (IC-52) (DesktopApp, 2026-12-26).

**ClusterConsole (`web`)**
1. Whether the page realm is still acceptable for a pinned bundle that now emits intents, or controls should always run in the frame.
2. The translating model of IC-29.
3. The library's own local state: the `<select>` pick shown for one frame, the pressed look, and the Knob's entry turned off.

**The web adopter**
1. Settled: on a phone, a knob takes the drag only past a threshold, and `touch-action: none` is on the knob element only (IC-56) (the web adopter, 2026-12-26).
2. Settled: its pilot does not need controls for now, since its panels are read-and-activate treegrids (the web adopter, 2026-12-26).
3. Closed: no real use yet; revisit with an adopter that has controls (the web adopter, 2026-12-26).

## 10. References

- [Instruments](instruments.md) (MUI-056 stage 1): the model (§2), the web host and its read-only model, isolation (§3), safety (§4) and the kinds (§5).
- [Text entry](text-entry.md) (MUI-048): edits, holding and answers (§4), drafts and IME, speech (§5).
- [Actions and options](choice-actions.md) (MUI-051) and [Secret entry](secret-entry.md) (MUI-047).
- [Specification](../specification.md): MUI-004, MUI-007, MUI-010, MUI-018, MUI-022, MUI-027, MUI-031, MUI-052, MUI-062.
- The library's [safety notice](https://anywidgetinstruments.github.io/anywidget-instruments-industrial/safety/).

## 11. Review history

1. **Draft** (2026-12-26): IC-01 to IC-49, for review by Installer, KmsConsole, DesktopApp, ClusterConsole and the web adopter.
2. **DesktopApp, desktop and accessibility** (2026-12-26): `RadioGroup` kept, with the focus on the current radio and every radio disabled when keyed and locked (IC-50); `Switch` as an AT-SPI `ToggleButton`, `toggled` always explicit (IC-51); numeric `SetValue` gives `Set(Number)`, the knob accepts it, and `numericentry` is not a text input (IC-52); actions of assistive technologies bound to the presented frame's tree (IC-53); held changes expire, after `held_expiry` (1 s) at the latest (IC-54); knob drag in logical pixels, Shift for fine moves, a base fixed at the drag's start (IC-36); the selector's minimum measured from its labels (IC-34); no live announcement for a focused slider or spin button (IC-39); the Orca checks (IC-55). No objection to IC-01 and IC-02 (the emergency stop refused) or to IC-05 (momentary actions out of scope). DesktopApp's three questions are settled; the other reviewers' questions stay open.
3. **The web adopter** (2026-12-26): on touch devices a knob takes the drag only after a vertical drag past `touch_drag_threshold` (8 CSS px), with `touch-action: none` on the knob element only (IC-56). Its pilot does not need controls for now, since its panels are read-and-activate treegrids; the visibility of the pending badge is left until an adopter with controls can judge it.
4. **Installer, core, JSON and TUI** (2026-12-26): agreed a separate `Widget::Control` (Q1), absolute changes (Q2), `ControlCheck` as a `#[must_use]`, `#[non_exhaustive]` enum (Q3, IC-25) and `Typed` parsed by the host in the product's locale (Q4, IC-15). Agreed IC-12 and IC-44: encodings are byte-identical without controls, and text renderers refuse controls with an error that names no content. Agreed IC-48 and IC-49: typed text is public, but never logged. Changed: steps go from the value held for the control, else from the host's value, so five Up presses on a slow host ask for five steps; a drag keeps its fixed base (IC-26, IC-38, IC-41); one in-flight count per screen, shared by entries and controls, with coalescing per control (Q5, IC-19), and an echoed intent sequence as a COULD (IC-59); the TUI's pending suffix comes from `Labels` (IC-21). Added: a control not drawn whole in view never acts on a key, the first key only reveals it (IC-57); a TUI control row never reads or acts as a choice, Enter on it gives `Control`, never `Select`, and it carries a mark that is not the choice marker (IC-40), with a TUI test (IC-58). Installer's five questions are settled; KmsConsole's and ClusterConsole's stay open.
