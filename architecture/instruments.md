# Instruments from anywidget-instruments (MUI-056, draft)

Status: approved draft, not implemented (reviewed by KmsConsole, Installer and ClusterConsole; open questions decided by the owner on 2026-12-24). the owner asked on 2026-12-24 that ManyUI-rs documents can carry the widgets of [anywidget-instruments](https://github.com/AnywidgetInstruments/anywidget-instruments), starting with its industrial library. He chose:

- the **hybrid** integration: the same document everywhere; the web draws it with the library's own front end, the graphical renderer draws a native subset, and text renderers show a text equivalent;
- **display first**: stage 1 has only indicators, written by the host. Controls that send a value (knobs, switches, push buttons, the emergency stop drawing) come later, as their own reviewed step.

Stage 2, the controls, is drafted in [control instruments](instrument-controls.md) (IC-01 to IC-55): push buttons, switches, a selector, a number entry and a knob as intents through the gate, and the emergency stop always refused.

## 1. What anywidget-instruments is

The library is under BSD-3-Clause. The versions read for this draft are core `931f7a9` and industrial `aea871f`. Stage 2 pins industrial `aea871f` and the core commit it pins, `516d396`, contract version `0.1.0.dev0`.

- A family of widgets in the anywidget front-end module format (AFM): a browser ES module that exports `initialize` and `render({ model, el })` and draws in SVG and HTML.
- The industrial library has 52 concrete kinds: gauges, meters, tanks, thermometers, LEDs, stack lights, switches, charts, alarm lists, SCADA objects and more.
- Each widget is described by a **trait contract**: one JSON Schema per widget (draft 2020-12), and a generated `contract.json` "for host authors".
  - The contract gives each trait's type, bounds, enumerated values, default, and **writer**: `host`, `front`, `both` or `derived`.
  - It also gives the messages and binary buffers that travel between the host and the front end.
  - A host without Python binds a widget to a plain dictionary of traits; the Julia host KaimonSlate.jl already does this.
- Its safety notice applies unchanged: the widgets are a visualization for monitoring, teaching and prototyping. They are not a protection layer, and the `EmergencyStop` widget is a drawing, not an emergency stop.

The contract is what makes the hybrid path possible. ManyUI-rs takes the **data model** from it, which every renderer can use. It takes the **code** (the ES module) only in the browser, where it can run.

## 2. Model: `Widget::Instrument`

`manyui-core` adds a public widget:

```rust
Widget::Instrument {
    id: String,              // stable widget ID
    kind: InstrumentKind,    // a stage-1 kind of the contract's `_kind`, e.g. Gauge
    name: String,            // the accessible name, required
    text: String,            // the text equivalent, required
    display: Option<String>, // the value as the host formats it
    ranges: Vec<Range>,      // ranges by role, never by colour
    traits: Vec<(String, TraitValue)>, // host-written traits, in order
}

enum TraitValue {
    Number(f64),
    NonFinite(NonFinite), // Nan, Inf, NegInf
    Text(String),
    Bool(bool),
    Null,
    Array(Vec<TraitValue>),
}

struct Range { from: f64, to: f64, role: RangeRole } // Normal, Warning, Alarm
```

`Widget` stays `Eq`. The `f64` values of `TraitValue` and `Range` compare by their bits, as `StrokePoint` does (MUI-055).

**Name and text equivalent.** Both are required and not empty, as for MUI-055's drawing area.
- `name` is the accessible name, for example « Niveau ». It replaces the contract's `label` trait, which a document may not carry; the web adapter sets that trait from `name`.
- `text` is the text equivalent, for example « 1,2 m (bas 0,5 m, haut 4,5 m) ». It does not repeat the name.
- Text renderers show `name`, `labels.separator`, then `text` (`instrument_text`), and never read the traits.
- Graphical renderers use `name` as the accessible name, `text` as the description, and both as the fallback when an instrument cannot be drawn.
- The host writes both, because units, number formats and alarm wording are the product's.

**Value text.** `display` is the value as the host writes it, with its own number format, unit and locale, for example « 1,2 m » with a decimal comma. When present it is not empty, and it is bounded like `text`. Graphical renderers write it as the value text. A non-finite `value`, or a `value` array holding one (a bar graph's bars), requires `display` (`instrument.display`), so no renderer has to word it. Without `display`, a finite value is written with `%.Nf`, where N is the number of digits of the contract's `step`, with a full stop as the decimal mark. Renderers never interpret the contract's printf-like `format`; the web module still does, from the trait (KmsConsole's review: a format subset in the raster would duplicate the host and get locales wrong).

**Ranges.** The contract's `ranges` trait carries CSS colours, so a document may not carry it. The host gives `ranges` with a role instead:
- `Normal` is drawn in the accent;
- `Warning` is drawn in the scheme's warning colour;
- `Alarm` is drawn in the scheme's error colour.

Every range is also marked by tick shape or hatching, so colour is never the only cue. The web adapter turns roles into the module's `ranges` trait, with colours taken from the `--manyui-*` tones.

**Kinds.** `InstrumentKind` is a closed, `#[non_exhaustive]` enum of the stage-1 kinds (section 5), written as the contract's `_kind` in JSON. Any other kind is refused.

**Traits.** Each trait is validated against a pinned copy of the contract's specs for the instrument's kind:
- The specs are a **generated Rust table** in `manyui-core`: for each trait, its type, bounds, enumerated values, maximum array size and writer. The table is generated from the contract by a script kept with it, not read by a schema engine at run time. `manyui-core` takes no JSON or schema dependency (Installer's review).
- If the table is heavy, it sits behind a default-on `instruments` feature. Without that feature, an instrument is refused like an unknown kind. Installer turns the feature off.
- Stage 2: the table is small (12 kinds, 260 traits, static data), so there is no feature. The generator is `tools/instruments/generate.py` (Python standard library only), and `--check` compares the table with the tree.
- Each value must match its spec. A trait may appear only once.
- These traits are refused:
  - an unknown trait;
  - a trait whose writer is not `host`, except `value`, which the host writes in indicator mode;
  - the anywidget and ipywidgets framework traits;
  - `_kind`, which `kind` replaces;
  - `label` and `ranges`, which `name` and `ranges` replace;
  - `_session`, `_heartbeat`, `skin`, `style`, `theme`, `size`, `tooltip` and `visible`.

  Colours and the theme come from the renderer's scheme. `skin` is SVG source, which a document never carries. Size is layout, which stays with the renderer. A tooltip would only be shown on hover.
- In JSON, `traits` is read entry by entry, so a repeated key is refused (`instrument.trait`), never silently overwritten.
- In JSON, non-finite numbers travel as the contract's strings `"nan"`, `"inf"` and `"-inf"`. `manyui-json` maps them to `TraitValue::NonFinite` for traits whose spec allows them, and to `Text` otherwise.
- `mode`, when present, must be `"indicator"` in stage 1.
- **Derived traits** (`alarm_level` and the annunciator states) are not computed by any ManyUI renderer. The host computes them and states them in `text`. A renderer draws limits as marks, never an alarm it worked out itself (see the safety notice).

**Where it may appear.** In the body only. It is never in the footer and never a choice. A document that holds an instrument is never a private view: `PrivateView::new` refuses it with `OnScreenError::InstrumentInPrivateView { widget }`, as it does a drawing area.

**Limits**, all counted by `Document::new`, so the Rust API and JSON agree:

| What | Limit |
|---|---|
| Traits per instrument | 64 |
| Bytes of each string (a trait's text, `name`, `text`, `display`) | 1024 |
| Items of an array | the contract's `maxItems`, and never more than 4096 (a tank's markers, a bar graph's bars) |
| Ranges per instrument | 16, each with finite `from` ≤ `to` |
| Per document, all instruments together | 65,536 numbers (trait numbers, non-finite values, and each range's `from` and `to`) and 262,144 bytes of trait strings |

**Errors.** `DocumentError::InvalidInstrument { widget, problem }`, where `InstrumentProblem` is `#[non_exhaustive]`:
- `Kind`
- `Name`
- `Text`
- `Display`
- `Trait { name }`: unknown, repeated or refused
- `Value { name }`: does not match its spec
- `Writer { name }`
- `Mode`
- `Range`
- `TooLarge`

The trait name is public. The JSON codes are `instrument.kind`, `instrument.name`, `instrument.text`, `instrument.display`, `instrument.trait`, `instrument.value`, `instrument.writer`, `instrument.mode`, `instrument.range` and `instrument.too-large`. A problem added later gives `instrument.invalid`. `DocumentError::InstrumentInFooter` gives `instrument-in-footer`, as `DrawingInFooter` does. These follow the codes of MUI-055.

**Contract version.** `manyui-core` pins one version of the contract, `INSTRUMENT_CONTRACT_VERSION`, and that version decides which documents are valid. Bumping it is a breaking change, recorded in the CHANGELOG. The web check in section 3 compares `contract.json`'s `version` with this same constant.

**JSON.** `manyui-document/1` gains this widget. The encoder writes its fields in the order shown, `display` only when present and `ranges` only when not empty, and the traits in their order:

```json
{"type": "instrument", "id": "level", "kind": "tank", "name": "Niveau",
 "text": "1,2 m (bas 0,5 m, haut 4,5 m)", "display": "1,2 m",
 "ranges": [{"from": 0, "to": 0.5, "role": "alarm"}, {"from": 4.5, "to": 5, "role": "warning"}],
 "traits": {"value": 1.2, "min": 0, "max": 5, "unit": "m", "lo": 0.5, "hi": 4.5}}
```

Roles are lowercase. The type is added to the JSON Schema. A document without an instrument encodes byte-identically, and an older decoder refuses a document that has one (`deny_unknown_fields`).

**What a document never carries:** code, a module URL, CSS, SVG, or a CSS colour.

## 3. Renderers

| Renderer | Stage 1 |
|---|---|
| `manyui-cli`, `manyui-tui`, `manyui-cells`, `webterminal` | `name`, the separator, then `text` (`instrument_text`); the traits are never read. Line and TUI goldens do not change for documents without instruments. |
| `manyui-raster` (KMS, `manyui-desktop`) | Draws each stage-1 kind natively from its traits, as shapes like the progress bar. Ranges, limits and the value are drawn in the scheme's colours, never in a CSS colour from the traits. The value is always written as text too, so colour is never the only cue. Instruments scroll with the body like any widget. Each kind has a minimum box (section 5). An instrument that cannot be drawn, because of its kind or because the column is narrower than its minimum width, is shown as its text equivalent in a box. That fallback is per instrument, never a refused frame. The renderer reports each fallback, with the instrument's ID and kind and no text, so that the host can log it as it logs targets. |
| `web` | Draws with the library's own front end, if the host gave it one (below). Otherwise, or on any failure, it shows the text equivalent. |

**Accessibility on the desktop** (gui-desktop, DesktopApp, 2026-12-25; amended after Orca, below). `manyui-raster` gives each instrument an accessibility node, `Role::Instrument`, named by `name`, with the value text as its value and `text` as its description. The texts it writes are public, so the platform layer formats nothing itself: `instrument_value_text`, `bargraph_texts` and `kpi_difference_text`. gui-desktop maps the node to AccessKit roles as follows:
- `Meter` (an AT-SPI level bar): gauge, meter, dial, tank, thermometer, fill slide, analog indicator, seven-segment and KPI tile;
- `Image`: LED, stack light and bar graph, whose value is not one number;
- `Group`: an instrument drawn as its text box (`Targets::instrument_fallbacks()`).

**What is said: name first, no value interface** (DesktopApp's Orca test, 2026-12-25: Orca 50.3 and speech-dispatcher 0.12.1 in a NixOS VM test; the tables of what Orca said before and after, in French and English, are in gui-desktop `docs/accessibility.md`). Instruments take no focus, so a screen reader reads them only by flat review, which says each object's **name** and nothing else, and by the object navigator. The first mapping, with the value as a number (an AT-SPI Value interface with bounds) and everything else in the description, failed there:
- with a Value interface, Orca made a value zone of the line, and flat review said « vide » / "blank": not even the name;
- the object said the number as Python writes it (« 4.2 », « 12345.6 » on a French screen), then the value again from the description;
- an image said its name only in flat review, so the states were lost;
- the text box (a panel with no children) said its text twice.

So, for every instrument:
- **The name** holds what the drawing shows, in the screen's language: `name`, then the value text as drawn, then what the shape shows (an LED's state, the stack light's tiers, each bar, the KPI's difference to its target), then the range role the value is drawn in, such as « dans la plage normale ». Example: « Pression d'entrée, 4,2 bar, dans la plage normale ».
- **The description** is the host's `text`, dropped only when it is exactly the value text: « 4,2 bar, normale » is kept, since it adds « normale ».
- **No numeric value and no bounds**, for any kind, the unbounded ones (seven-segment, KPI tile) included: no AT-SPI Value interface. The value is in the name, as drawn.
- **The text box** is named with its text and has no description.
- The roles are unchanged.

These words are gui-desktop's own access labels, in French and English, and never name a colour: lamps say their state, tiers their label, ranges their role. Only instruments have been through Orca so far, under X11; Wayland was checked by an AT-SPI dump only. Text entries and the other widgets are still to be tested the same way. Seen on the way and not ours: at Orca's default punctuation level, speech-dispatcher separates a decimal separator from the digits after it (« 4 ,2 bar ») for every application.

**The web host for AFM modules.** `mount(element, { …, instruments })`, where `instruments = { module, css, contract }` are URLs the **host** serves on its own origin.
- They are pinned by the host. The component checks that `contract.json` has `format` 1, its `version` equal to `manyui-core`'s `INSTRUMENT_CONTRACT_VERSION`, and the kind among its non-abstract widgets.
- **Integrity.** `module`, `css` and `contract` are pinned by SHA-256 in a MANIFEST, as for MUI-036. They ship in the same `packages` directory as `manyui-web`, so a host vendors one thing. The CSS is loaded with `<link rel="stylesheet">` from the host's origin, never as injected `<style>` text.
- **The model.** For each instrument, the component creates an AFM model over the validated traits:
  - `get`, `on("change:…")` and `off` work;
  - `set`, `save_changes` and `send` are silent no-ops in stage 1. They never throw, because the library's pointer handlers call them. Nothing leaves the widget;
  - `widget_manager` is undefined;
  - the model never holds the host's fetch or write headers (`writeHeaders`), which stay in the component's closure.
- **Liveness.** The core view checks `_heartbeat` every second. A document never carries it, so the model reports `_heartbeat` as 0 and `_session` as empty, which turns stale-data detection off. A stale indication, if a product wants one, is the host's, stated in `text` and `display`. The component uses no clock of its own for it.
- **Lifecycle.** The model is given to `render({ model, el })` in a container that the component owns. When an instrument leaves the document on an update, and on `unmount()`, the component calls the cleanup function that `render` returned and removes the container, so that no timer, animation frame or `document` listener outlives the instrument.
- **Theme.** The scheme reaches the widget through the library's `--awi-*` custom properties, mapped from the `--manyui-*` ones. The component never reads a colour from the traits.
- **Policy.** The component still works under `script-src 'self' 'wasm-unsafe-eval'; style-src 'self'`. If the module needs more, it is not loaded and the text equivalent is shown. ClusterConsole's reading of the library's source found no `innerHTML`, no injected `<style>`, no `eval`, no dynamic import and no `fetch`; styles are set through the CSSOM, which `style-src` does not block. The headless Chromium tests fail on any `securitypolicyviolation` event, and they cover the plot's export link, which appends to `document.body`.

**Isolation** (proposed by ClusterConsole, decided by the owner on 2026-12-24).
- `instruments` takes `isolation: "page" | "frame"`, reserved from stage 1 so that a later stage can switch without breaking the API.
- In stage 1, `"page"` is allowed only for a module the host pins by hash and serves itself. That module is display-only, so its trust equals the host's own scripts.
- Any other module runs in a sandboxed iframe: `sandbox="allow-scripts"`, without `allow-same-origin`.
- A frame per instrument would break sizing, scrolling with the body, theming, focus and the accessibility tree, so the page realm is the default for the pinned bundle.
- The remaining risk is real in an admin console: code in the page realm can make credentialed same-origin requests with the operator's session. This is why the bundle is pinned and reviewed, and why `writeHeaders` stays in the component's closure.
- Stage 2 (controls) re-examines isolation, since a control emits intents and the gate (MUI-022) must be their only path ([control instruments](instrument-controls.md), IC-31).

ManyUI never loads a module named by a document.

## 4. Safety

The library's [safety notice](https://anywidgetinstruments.github.io/anywidget-instruments-industrial/safety/) applies to every renderer.
- ManyUI-rs draws what the host states. It keeps no process state, and computes no alarm, interlock or trip.
- In stage 1 no instrument sends anything.
- When controls come (stage 2, [control instruments](instrument-controls.md)), a control's value will be an intent through the gate (MUI-022): it acts only on the frame on screen and executes nothing. The host decides. `emergencystop` is always refused (IC-02).
- No instrument is ever a safety function, and no pointer or key on an instrument ever bypasses the product's confirmed paths.

## 5. Stage-1 kinds

Indicators that `manyui-raster` can draw with the shapes it already has. These are proposed for review.

| Kind | Native drawing in `manyui-raster` | Minimum box at scale 1 |
|---|---|---|
| `gauge`, `meter`, `dial` | An arc scale with ticks, a needle, ranges by role, and the value as text | 200 × 160 |
| `tank`, `thermometer` | A vertical fill with limit marks, and the value as text | 80 × 200 |
| `bargraph`, `fillslide` | A horizontal fill with limit marks, and the value as text | 200 × 40 |
| `led`, `stacklight` | Filled circles or tiers. Their on and off states are told apart by shape and text as well as colour | one 24 px row per LED or tier |
| `sevensegment`, `analogindicator` | The value (`display`) as large digits, at a size fixed per scale (56 px at scale 1), which the goldens pin | 160 × 72 |
| `kpitile` | Value, target and difference as text. The raster draws no sparkline: its history is the front end's (see below) | 200 × 80 |

`sparkline` is not a stage-1 kind (decided in stage 2, 2026-12-25). Its contract gives one `value`, and the front end accumulates the history from successive values. A document is stateless, so the raster and the text renderers could not draw the same series, and a host that sent the whole series would need a trait the contract does not have. It returns with the charts, from a host-written series. For the same reason the raster draws no sparkline in a `kpitile`, whatever `show_sparkline` says.

These sizes scale with the display's text scale. At 1024 × 768 the column is about 830 × 560 px, so one or two gauges fit beside their text, and more scroll (KmsConsole's review).

The other kinds can be added kind by kind, each with its traits, drawing and goldens:
- charts with binary buffers (trend, waveform, XY);
- alarm lists and banners;
- SCADA objects (pipes, valves, pumps, synoptics);
- controls ([control instruments](instrument-controls.md), draft).

The automotive and aeronautics libraries can follow the same path through their own contracts.

## 6. Licence

anywidget-instruments is BSD-3-Clause, a permissive licence that MUI-054 allows.
- `manyui-core` embeds a pinned, reduced copy of the contract's specs for the stage-1 kinds. It keeps the library's copyright and licence notice next to that copy, and in the notices of any binary that embeds it.
- The ES module is never part of ManyUI-rs. The web host serves it, with its own notice.
- The native drawings in `manyui-raster` are written from the contract and from the drawings' description, not translated from the library's code.

## 7. Order

1. This specification, reviewed by Installer (`manyui-core`), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`).
2. `manyui-core` and `manyui-json`: `Widget::Instrument`, `TraitValue`, the generated table of the stage-1 specs and its validation, the private-view refusal, the JSON encoding and schema, and the text renderers. This needs Installer's review; line and TUI goldens stay unchanged.
3. `manyui-raster`: the stage-1 drawings, with goldens in light and dark (run on the build machine).
4. `web`: the AFM host in the component, tested in headless Chromium under the strict CSP, with the pinned industrial bundle.
5. The first consumer: an example application in `manyui-rs` (the owner, 2026-12-24), shown in the terminal, on KMS and the desktop, and on the web. ClusterConsole's node gauges may follow its node page.

## 8. Decisions

1. **First consumer:** an example application in `manyui-rs` (the owner, 2026-12-24). ClusterConsole is not ready yet; its node gauges may follow its node page.
2. **Isolation on the web:** as in section 3 (the owner, 2026-12-24). The page realm is used for the bundle the host pins and serves, display-only; a sandboxed iframe is used for any other module; the `isolation` option is reserved from stage 1.
3. **Number formats:** the host gives `display`, and renderers never interpret `format` (KmsConsole).
4. **Ranges:** by role, never by colour; no green tone is added (KmsConsole).
5. **No `sparkline` in stage 1**, and no `instruments` feature (stage 2, 2026-12-25; section 5 and section 2). To be confirmed by Installer's review of stage 2.
