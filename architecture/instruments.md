# Instruments from anywidget-instruments (MUI-056, draft)

Status: draft, not implemented. the owner asked on 2026-12-24 that ManyUI-rs documents can carry the widgets of [anywidget-instruments](https://github.com/AnywidgetInstruments/anywidget-instruments), starting with its industrial library. He chose:

- the **hybrid** integration: the same document everywhere; the web draws it with the library's own front end, the graphical renderer draws a native subset, and text renderers show a text equivalent;
- **display first**: stage 1 has only indicators, written by the host. Controls that send a value (knobs, switches, push buttons, the emergency stop drawing) come later, as their own reviewed step.

## 1. What anywidget-instruments is

The library is under BSD-3-Clause. The versions read for this draft are core `931f7a9` and industrial `aea871f`.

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
    id: String,     // stable widget ID
    kind: String,   // the contract's `_kind`, for example "gauge"
    traits: Traits, // the host-written traits, validated (below)
    text: String,   // the text equivalent, supplied by the host
}
```

**Kinds.** A closed list in `manyui-core`, from stage 1 (section 5). Any other kind is refused (`DocumentError::InstrumentKind`).

**Traits.** A map from trait name to a JSON value, validated against a pinned copy of the contract's specs for that kind.
- Every value is checked against the contract's spec: type, bounds, enumerated values and array sizes.
- These traits are refused (`DocumentError::InstrumentTrait`):
  - an unknown trait;
  - a trait whose writer is not `host`, except `value`, which the host writes in indicator mode;
  - the anywidget and ipywidgets framework traits;
  - `_session`, `_heartbeat`, `skin`, `style`, `theme`, `size`, `tooltip` and `visible`.

  Colours and the theme come from the renderer's scheme. `skin` is SVG source, so a document never carries it. Size is layout, which stays with the renderer. A tooltip would be shown on hover only.
- Non-finite numbers travel as the contract's strings `"nan"`, `"inf"` and `"-inf"`.
- `mode`, when present, must be `"indicator"` in stage 1.
- **Derived traits** (`alarm_level` and the annunciator states) are not computed by any ManyUI renderer. The host computes them and states them in `text`. A renderer draws limits as marks, never an alarm it worked out itself (see the safety notice).

**Text equivalent.** `text` is required and not empty. Example: « Niveau : 1,2 m (bas 0,5 m, haut 4,5 m) ». It is the whole widget for text renderers, the accessible name and description for graphical renderers, and the fallback when a kind cannot be drawn. The host writes it because units, number formats and alarm wording are the product's, as for MUI-055's drawing area.

**Where it may appear.** In the body only:
- never in the footer;
- never a choice;
- never in a `PrivateView`;
- never next to a `Slot` in the same group.

**Limits.**
- Traits: 16 KiB of JSON per instrument and 256 KiB per document.
- Arrays: at most the contract's `maxItems`, and never more than 4096 items. A sparkline therefore holds at most 4096 values.

**JSON.** `manyui-document/1` gains:

```json
{"type": "instrument", "id": "level", "kind": "tank",
 "traits": {"value": 1.2, "min": 0, "max": 5, "unit": "m", "lo": 0.5, "hi": 4.5, "label": "Niveau"},
 "text": "Niveau : 1,2 m (bas 0,5 m, haut 4,5 m)"}
```

The type is added to the JSON Schema. A document without an instrument encodes byte-identically, and an older decoder refuses a document that has one (`deny_unknown_fields`).

**What a document never carries:** code, a module URL, CSS, SVG, or a CSS colour.

## 3. Renderers

| Renderer | Stage 1 |
|---|---|
| `manyui-cli`, `manyui-tui`, `manyui-cells`, `webterminal` | The label trait (if any), the separator, then `text`. Line and TUI goldens do not change for documents without instruments. |
| `manyui-raster` (KMS, `manyui-desktop`) | Draws each stage-1 kind natively from its traits, as shapes like the progress bar. Ranges, limits and the value are drawn in the scheme's colours, never in a CSS colour from the traits. The value is always written as text too, so colour is never the only cue. A kind it cannot draw is shown as its text equivalent in a box, never as a refused frame. |
| `web` | Draws with the library's own front end, if the host gave it one (below). Otherwise, or on any failure, it shows the text equivalent. |

**The web host for AFM modules.** `mount(element, { …, instruments })`, where `instruments = { module, css, contract }` are URLs the **host** serves on its own origin.
- They are pinned by the host. The component checks that `contract.json` has `format` 1, its `version` equal to the one `manyui-core` pins, and the kind among its non-abstract widgets.
- For each instrument it creates an AFM model over the validated traits:
  - `get` and `on("change:…")` work;
  - `set`, `save_changes` and `send` are dropped in stage 1, so nothing leaves the widget.
- The model is given to `render({ model, el })` in a container that the component owns and removes on `unmount()`.
- The scheme reaches the widget through the library's `--awi-*` custom properties, mapped from the `--manyui-*` ones.
- The component still works under `script-src 'self' 'wasm-unsafe-eval'; style-src 'self'`. A module that needs more is not loaded, and the text equivalent is shown.

The module runs in the page's own realm, as any script the host serves. The host is responsible for serving exactly the pinned bundle; ManyUI never loads a module named by a document. Whether to isolate the module in a sandboxed iframe, as DigitalSignagix's anywidget app does, is open question 2.

## 4. Safety

The library's [safety notice](https://anywidgetinstruments.github.io/anywidget-instruments-industrial/safety/) applies to every renderer.
- ManyUI-rs draws what the host states. It keeps no process state, and computes no alarm, interlock or trip.
- In stage 1 no instrument sends anything.
- When controls come (stage 2), a control's value will be an intent through the gate (MUI-022): it acts only on the frame on screen and executes nothing. The host decides.
- No instrument is ever a safety function, and no pointer or key on an instrument ever bypasses the product's confirmed paths.

## 5. Stage-1 kinds

Indicators that `manyui-raster` can draw with the shapes it already has. These are proposed for review.

| Kind | Native drawing in `manyui-raster` |
|---|---|
| `gauge`, `meter`, `dial` | An arc scale with ticks, a needle, ranges in scheme tones, and the value as text |
| `tank`, `thermometer`, `bargraph`, `fillslide` | A vertical or horizontal fill with limit marks, and the value as text |
| `led`, `stacklight` | Filled circles or tiers. Their on and off states are told apart by shape and text as well as colour |
| `sevensegment`, `analogindicator` | The value as large text, formatted by the host's `format` subset (open question 3) |
| `sparkline` | A polyline of up to 4096 values, without axes |
| `kpitile` | Value, target and difference as text, with an optional sparkline |

The other kinds can be added kind by kind, each with its traits, drawing and goldens:
- charts with binary buffers (trend, waveform, XY);
- alarm lists and banners;
- SCADA objects (pipes, valves, pumps, synoptics);
- controls.

The automotive and aeronautics libraries can follow the same path through their own contracts.

## 6. Licence

anywidget-instruments is BSD-3-Clause, a permissive licence that MUI-054 allows.
- `manyui-core` embeds a pinned, reduced copy of the contract's specs for the stage-1 kinds. It keeps the library's copyright and licence notice next to that copy, and in the notices of any binary that embeds it.
- The ES module is never part of ManyUI-rs. The web host serves it, with its own notice.
- The native drawings in `manyui-raster` are written from the contract and from the drawings' description, not translated from the library's code.

## 7. Order

1. This specification, reviewed by Installer (`manyui-core`), KmsConsole (`manyui-raster` on KMS) and ClusterConsole (`web`).
2. `manyui-core` and `manyui-json`: `Widget::Instrument`, the pinned contract subset and its validation, the JSON encoding and schema, and the text renderers. This needs Installer's review; line and TUI goldens stay unchanged.
3. `manyui-raster`: the stage-1 drawings, with goldens in light and dark (run on the build machine).
4. `web`: the AFM host in the component, tested in headless Chromium under the strict CSP, with the pinned industrial bundle.
5. A first consumer, or an example application if none (open question 1).

## 8. Open questions

1. **First consumer.** Which product shows instruments first? Candidates are a ClusterConsole or AgentConsole console, DigitalSignagix, or an example application in `manyui-rs`.
2. **Isolation on the web.** Should the AFM module run in the page, which is simpler and the way every anywidget host does it, or in a sandboxed iframe with a message channel, which is stronger and DigitalSignagix's approach but costs a frame per instrument or per page?
3. **Number formats.** The contract's `format` is printf-like, with engineering and SI prefixes. Should `manyui-raster` implement a subset, or should the host send the formatted value in a trait of its own, keeping `text` for the equivalent?
4. **Ranges' colours.** Ranges carry CSS colours. Should native renderers map them to scheme tones by role (normal, warning, alarm) through a ManyUI trait, or ignore them?
