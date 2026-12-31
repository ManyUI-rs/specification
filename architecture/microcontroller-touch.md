<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Microcontroller target and touch input (MUI-076, draft)

Status: **draft**, asked by the owner via Temporix (2026-12-28); not approved. Reviewed by Installer, who agreed with the core, gate, presentation and touch rules (2026-12-28; questions 10 and 11 answered yes; board facts and timings unconfirmed by anyone) and amended with Temporix's answers on the board (2026-12-28). KmsConsole (`manyui-raster`), DesktopApp (`manyui-desktop`, touch on the desktop) and ClusterConsole (`web`, touch agreement) still to review. Not implemented. The read-only check of esp-hal that MC-46 asks for is done (2026-12-28, §9). The owner decided question 7 (2026-12-28): Temporix is the reference integration on the S31 (§11a, informative), not a requirement; the requirements keep `no_std` with `alloc` and no operating system imposed. Requirements MC-01 to MC-55, with MC-04a, MC-15a, MC-33a and MC-34a (the target), and TI-01 to TI-30, with TI-06a, TI-12a, TI-19a and TI-29a (touch input).

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

This draft builds on a read-only audit of `manyui-rs` main `8249789` and `manyui-raster` main `671aa46` (2026-12-28). File and line references below are to those revisions.

## 1. Why

Temporix, a `no_std` Rust microkernel project, targets a microcontroller board with a 7-inch touch panel, and the owner wants the same ManyUI document shown there, on a Linux KMS panel and on the web, with MUI-056's instruments. Today no ManyUI crate builds without `std`, and touch on `manyui-raster` is a mouse click and nothing more (KMS design §6.2: "Touch: a tap is a click; there are no gestures").

| What exists | Where | What is missing for the panel |
|---|---|---|
| `manyui-core`: no time, thread or I/O; dependencies that can build without `std` | `manyui-rs` | `#![no_std]`; `HashSet` in validation; `unicode-bidi`'s default features; one `fract()` |
| `manyui-json`: serde and serde_json | `manyui-rs` | serde_json without `std`; `core::error::Error`; one `fract()` |
| `manyui-gate`: the audited frame rules; `Clicks` takes `now_ms` from the caller | `manyui-rs` | `static GATES: AtomicU64` (`lib.rs:70`, `lib.rs:74`) does not compile on a target without 64-bit atomics |
| `manyui-raster`: XRGB8888 canvas, full redraw into `scratch` and a line diff, a display list (`Op`) replayed by `paint_plan` and `paint_op` | `manyui-raster` | `resvg` (logo), `manyui-cli::bidi` (`std::io`), an unbounded glyph cache, `RandomState` and `DefaultHasher` in `drawing.rs`, about sixty float calls from `std`; no RGB565 output |
| All twelve stage-1 instrument kinds drawn natively | `manyui-raster` main | trigonometry from `std`; trend charts and stage-2 controls are not specified |
| Touch: `Targets::hit` on the presented frame, `Clicks::press` and `release` (400 ms double click), `Clicks::secondary`; KMS maps `BTN_TOUCH` to the primary button | `manyui-raster`, `manyui-kms` | long press, drag scrolling, a movement threshold, a cursor that a touch screen does not draw |

## 2. The target

From Temporix's hardware notes (`docs/m0/esp32s31-hardware.md` and `docs/m0/guition-jc1060f570c.md` in Temporix's specification). The board is **not yet in hand**: these facts come from the manufacturer's preliminary documents (datasheet pre-release v0.6, technical reference manual pre-release v0.2) and are to be checked on the board. Nothing in this section has been verified on hardware.

| | |
|---|---|
| Board | GUITION JC1060F570C, a 7-inch display kit, with an ESP32-S31-WROOM-3-N16R16V module (16 MB PSRAM) and a JD9165 panel on 16-bit RGB565 (CNX Software, 2026-11-20; Temporix's notes add that the vendor schematic's symbol reads WROOM-1(U), so the module's marking is to read on the board) |
| SoC | ESP32-S31 (ESP32-S31NRV16): two RISC-V RV32IMAFC application cores up to 320 MHz; the second core is held in reset at power-up until the firmware releases it |
| Rust target | `riscv32imafc-unknown-none-elf` (tier 2), no operating system |
| Atomics | the A extension: 32-bit atomics with compare-exchange; **no 64-bit atomics** |
| Floats | the F extension: `f32` in hardware; **`f64` emulated in software** |
| Memory | 512 KiB SRAM (446,384 bytes usable by an esp-hal application), 16 MiB PSRAM in the package (octal, 250 MHz DDR), 16 MiB flash (executed and read in place) |
| Display | 7 inches, 1024 × 600, RGB565 over a 16-bit parallel RGB interface, JD9165 controller, about 173 dots per inch; the backlight is driven by GPIO52 (`LCD_PWM`, to the enable of its MP3202 driver, pulled low: off by default; Temporix's board notes). esp-hal supports this chip's RGB display peripheral partly, from 1.3.0 (§9, MC-46); ESP-IDF 6.1 supports it fully. Whether the JD9165 needs an initialisation sequence over SPI is unverified. LEDC and MCPWM are not supported on the S31, so dimming the backlight needs GPIO, SDM or RMT; switching it on and off with a plain GPIO is enough for MC-33 |
| Touch | GT911 capacitive controller on I2C (GPIO2 and GPIO3, a bus shared with the ES8389 audio codec, the RX8025T clock and an I2C connector), reset on GPIO60. Its interrupt line is **not wired to a GPIO** (Temporix's board notes; to confirm on the vendor schematic), so the controller is polled (TI-27) |
| Firmware | Rust, `no_std` with `alloc`; ManyUI-rs imposes no operating system. Reference integration: Temporix, with its own drivers (§11a; the owner's decision, 2026-12-28) |

## 3. Principles

- **MC-01 (M).** The microcontroller target shall draw the same `manyui_core::Document` as KMS, the desktop and `web`, with `manyui-raster` and the rules of `manyui-gate` unchanged: no second renderer, no second widget set, no document variant for the device. What the device cannot do (typing without a keyboard, TI-22) is the host's to avoid, not a document format.
- **MC-02 (M).** With the same document, size, scale, fonts and labels, the XRGB8888 canvas drawn on the microcontroller shall be byte-identical to the one drawn on Linux by the no-`std` build (MC-08), before the conversion to RGB565 (MC-26), so that goldens made on the build machine stand for the device.
- **MC-03 (M).** ManyUI-rs code shall run only in the firmware's user interface task: never in an interrupt handler and never in a real-time task. It assumes no operating system, thread, file, clock, network or I/O: the firmware gives it the time (`now_ms`), the input and a buffer.
- **MC-04 (M).** The renderer shall be callable with a bounded per-frame budget: one call handles the input given and draws at most one frame, its work bounded by the canvas size and the document's limits (MUI-026's 4,096 rows held, MUI-056's counted traits), and it never waits for input, time, another task or a lock. It shall not require a thread of its own or any operating-system service (timer, scheduler, file, lock, blocking call). The bound is measured on the board (MC-37) and recorded; ManyUI-rs claims no hard real-time bound.
- **MC-04a (M).** Where the firmware has real-time tasks, it shall run the user interface task at a priority below all of them, so that a slow frame delays only the next frame. The reference integration's placement is described in §11a, for information.
- **MC-05 (M).** The microcontroller target shall show public documents only: `manyui-raster` is built there without its `private` feature, and the firmware refuses a `PrivateView` and any `Slot`, as `manyui-desktop` does (MUI-053). MUI-050's wipe of buffers is qualified on KMS only.
- **MC-06 (M).** No ManyUI-rs crate shall depend on a hardware abstraction layer, a kernel, an allocator or a panic handler. The firmware provides them, on the base the owner chooses (an RTOS, or esp-hal alone), and the drivers of the panel and the touch controller are the firmware's.

## 4. Crates without `std`

| Crate | Build | Changes from the audit |
|---|---|---|
| `manyui-core` | `#![no_std]` with `alloc`, always; no `std` feature | `unicode-bidi` with `default-features = false, features = ["hardcoded-data"]`; `HashSet` → `BTreeSet` (`lib.rs`, `document.rs`, `collections.rs`); `HashMap` → `BTreeMap` in `layout.rs` (line 5 at `manyui-rs` `e1687ec`, the icon markers of MUI-071); `std::error::Error` → `core::error::Error`; the `fract()` of `instrument/mod.rs:384`; the `bidi` module of `manyui-cli` (MC-12) |
| `manyui-gate` | `#![no_std]` with `alloc`, always; no `std` feature | `core::sync::atomic`; `AtomicU64` → MC-14 |
| `manyui-json` | default feature `std`; without it, `no_std` with `alloc` | serde_json with `default-features = false, features = ["alloc"]`; `core::error::Error`; the `fract()` of `lib.rs:826` |
| `manyui-raster` | default feature `std`; without it, `no_std` with `alloc` | §5 to §8 |
| `manyui-cli`, `manyui-tui`, `manyui-cells`, `manyui-desktop`, `manyui-kms`, `manyui-template` | unchanged, with `std` | not built for the microcontroller |

- **MC-07 (M).** `manyui-core` and `manyui-gate` shall be `#![no_std]` with `extern crate alloc`, unconditionally, with no `std` feature. Their public API shall not change: a program with `std` sees the same types, since `alloc`'s `String`, `Vec` and `BTreeMap` are `std`'s. The workspace's minimum Rust version, 1.85, already has `core::error::Error` (stable since 1.81).
- **MC-08 (M).** `manyui-json` and `manyui-raster` shall have a default feature `std`. With it, their API and output shall be those of today; without it (`default-features = false`), they shall build with `core` and `alloc` only. What exists only with `std` (a reader or writer over `std::io`) shall be listed in each crate's documentation.
- **MC-09 (M).** The no-`std` build shall not depend on the `std` feature of any dependency. The check of MC-10 is the proof, and a dependency that needs `std` blocks the step that adds it.
- **MC-10 (M).** The tests of `manyui-rs` and `manyui-raster`, run on the build machine, shall include `cargo check --target riscv32imafc-unknown-none-elf` for `manyui-core`, `manyui-gate`, `manyui-json --no-default-features` and `manyui-raster --no-default-features`, with the target installed by rustup, and shall fail on any error. Each crate shall be checked by its own `cargo check` (one package per invocation, never a workspace check), so that features another package turns on cannot hide one that is missing (Installer's review). The checks of `manyui-rs`'s crates come with step 2 of §16, and `manyui-raster`'s check is added with step 3.
- **MC-11 (S).** A small `no_std` binary, with a stub allocator and panic handler, should also be linked for that target in the same tests, so that a missing symbol (a float routine, an atomic) is found before the firmware meets it.
- **MC-12 (M).** The text preparation that `manyui-raster` takes from `manyui-cli` (its `bidi` module: controls escaped, each field in a bidirectional isolate, MUI-057) shall move to `manyui-core`, and `manyui-cli` shall re-export it at the same path, so that `manyui-raster` no longer depends on `manyui-cli`, whose `std::io` cannot build without `std`. The output shall stay byte-identical (line, TUI and raster goldens).
- **MC-13 (M).** The licence check (MUI-054, `cargo deny check licenses`) shall also run on the no-`std` feature sets. The crates this draft adds, `libm` (0.2.16, MIT) and `core_maths` (MIT), pass it.

## 5. Atomics in the gate

The gate's process-wide counter gives each `ControllerGate` an ID that is never reused within a process, so that a token from one gate never passes another. It is the one thing in `manyui-gate` that depends on the target.

- **MC-14 (M).** The counter `GATES` shall be a `core::sync::atomic::AtomicU32` on every target, with today's rule: a compare-exchange loop that never wraps, and `GateError::Exhausted` once it is exhausted. The counter starts at 1 and `u32::MAX` is never issued, so a process makes at most 2^32 − 2 gates, 4,294,967,294. Gate IDs shall be `u32` everywhere, in the gate and in `FrameToken`'s private field alike, as `manyui-rs` branch `no-std` (`5dae1aa`) has them; `FrameToken`'s fields are private, so its public API does not change. The per-gate frame numbers and epochs stay plain `u64` fields behind `&mut self` and need no atomic (Installer's code review of `no-std`).
- **MC-15 (M).** Installer reviewed the change (2026-12-28), since the gate is the shared audited implementation of the epoch, frame, `presented` and `can_act` rules (KMS design §3.1), and accepted it: the lower bound (a firmware building one gate per screen, ten screens a second, would take about thirteen years to reach it; Installer builds a few per session), the "Identity scope" documentation (`lib.rs`, never reused within a process, never across processes, closed on exhaustion), the exhaustion test moved from `u64::MAX - 1` to `u32::MAX - 1` (`tests.rs:222`), and `Relaxed` ordering, which stays sufficient because the ID is only compared for equality.
- **MC-15a (M).** A host shall keep its gate and replace documents in it (`replace_document`, `replace_document_focused`), rather than build a gate per screen, and so shall a firmware that receives documents from a remote host (MC-43). After `GateError::Exhausted` the process can make no new gate: the firmware shall treat it as fatal and restart (Installer's review).
- **MC-16 (W).** Keeping `AtomicU64` where the target has it (`cfg(target_has_atomic = "64")`), this time: it puts two code paths in the audited gate, the 32-bit one tested only for a target the build machine does not run. `portable-atomic` (W): a dependency and, on a dual-core part, a critical section in the audited crate, for a range no host needs. An ID given by the host (W): the host would vouch for a uniqueness the gate guarantees today.

**Writable statics.** A protected integration, where the interface task runs in user mode, places every writable static in the task's own data region, and its checks flag any static that the task's code writes (the reference integration's reachability check, §11a). Integrators must therefore know each one.

- **MC-53 (M).** The no-`std` crates of ManyUI-rs (`manyui-core`, `manyui-gate`, `manyui-json`, `manyui-raster`) shall list every writable static they define (a `static` with interior mutability, an atomic, a `static mut`) in their documentation and in this section. Today there is exactly one: the gate's ID counter `GATES`, an `AtomicU32` (MC-14).
- **MC-54 (M).** A change that adds a writable static to one of these crates shall be called out in that crate's CHANGELOG as a change for integrators, and added to this section's list.

## 6. Floats, hashing and caches

- **MC-17 (M).** The float functions that `core` does not provide (`sqrt`, `sin`, `cos`, `atan2`, `powf`, `floor`, `round`, `trunc`, `fract` and the others the audit counted, about sixty calls in `manyui-raster`) shall come from one pure-Rust implementation, `libm`, directly or through `core_maths`, on every target, `std` included, so that the build machine's goldens and the device's frames agree (MC-02). Nothing that reaches a pixel, a layout or a validation result shall call the platform's own mathematics library. Where the change moves a pixel, the owner reviews the image diff, as for KG-09; since it may move pixels of Installer's KMS interface, those image diffs are also sent to Installer when they exist (Installer's review).
- **MC-18 (M).** The two `fract()` calls (`manyui-core` `instrument/mod.rs:384`, `manyui-json` `lib.rs:826`), which decide whether a number is whole, shall give the same answer as today for every `f64`, NaN and infinities included, written with `core` operations or `libm::trunc`.
- **MC-19 (S).** Drawing should compute in `f32` where it now computes in `f64`, since the panel's cores emulate `f64`. A change of precision that moves a pixel is reviewed as in MC-17. Validation keeps `f64` where the contract defines a number so (instrument values, JSON numbers): it runs once per document, not per pixel.
- **MC-20 (M).** No output, iteration order or allocation pattern shall depend on a random seed: `manyui-raster` (`drawing.rs`) and `manyui-core` shall use ordered maps or a fixed hasher without a seed, never `RandomState` or `DefaultHasher`, and nothing in ManyUI-rs shall need an entropy source.
- **MC-21 (M).** The glyph cache shall be bounded by a byte budget that the host may set, and shall evict entries rather than exceed it. Eviction shall change no pixel: an evicted glyph is rasterised again identically. Proposed defaults: 1 MiB without `std`, and with `std` a budget large enough that today's goldens and timings do not change. Any other cache of the renderer (the stroke cache of MUI-055, thumbnails) shall be bounded the same way.

## 7. Text, fonts and the logo

- **MC-22 (M).** Shaping shall stay `harfrust` and rasterisation `swash` on the microcontroller (MUI-057, UT-20, UT-33), so that Arabic and Hebrew are drawn there as everywhere else. A smaller rasteriser without shaping (`fontdue`) is rejected (§15).
- **MC-23 (M).** The embedded fonts (Noto Sans, Noto Sans Arabic and the others UT-33 embeds, about 1.8 MB) shall be read in place from flash as `&'static [u8]`, never copied to RAM. They fit the 16 MiB flash. Subsets or per-language builds are an open question (§17, question 5); until it is decided, every font is embedded.
- **MC-24 (M).** `resvg` shall be behind a feature of `manyui-raster` (proposed name `svg-logo`), on by default with `std` so that KMS and the desktop are unchanged, and off without `std`. Without it, a product's logo shall be either an image rasterised at build time for each scale the device uses, drawn pixel-identical to the SVG path at that scale (a golden compares them), or absent: the page is then laid out without a logo, never with a placeholder. The owner chooses (§17, question 4).

## 8. Pixels

**Step A, first.**

- **MC-25 (M).** `manyui-raster` shall keep drawing into its XRGB8888 canvas without `std` (MC-02), with its full redraw into `scratch` and its line diff, and give the firmware the damaged rectangles, as it gives them to KMS (KMS design §3.2).
- **MC-26 (M).** `manyui-raster` shall provide one function that copies a damaged rectangle of the canvas into an RGB565 buffer (proposed `copy_rect_rgb565`), used by the firmware and by the simulator (MC-38), so that both convert alike. Each channel shall be rounded to the nearest value, `(c × 31 + 127) / 255` for red and blue and `(c × 63 + 127) / 255` for green, with no dithering, into a little-endian `u16` laid out `RRRRRGGGGGGBBBBB`. A panel that wants the bytes swapped is the firmware's copy.
- **MC-27 (M).** With two buffers, the rectangle copied into the back buffer shall be the union of this frame's damage and the previous frame's, as on KMS, and the whole buffer after the first frame, a size change or a buffer the firmware lost.
- **MC-28 (W).** Dithering, this time: the renderer draws flat fills and antialiased edges, no gradient, and a dither pattern would have to be anchored to display coordinates so that a damaged rectangle and a full frame agree.

**Step B, only if measurements ask for it** (MC-37).

- **MC-29 (C).** If step A is too slow or too large on the board, `manyui-raster` could gain a canvas trait over pixel formats (filling a span and blending a coverage mask, in the manner of `embedded-graphics`' `DrawTarget`) and band rendering: the frame's display list (`Op`) replayed by `paint_plan` and `paint_op` once per horizontal band, into a band buffer in SRAM (for example 1024 × 32 XRGB8888, 128 KiB), converted to RGB565 band by band, with no full canvas in PSRAM. Blending stays in XRGB8888, so that a frame drawn by bands shall be byte-identical to step A's RGB565 output (a golden test for each fixture).
- **MC-30 (C).** A glyph atlas in SRAM, measured first.

## 9. Presentation on a scan-out display

The gate admits an action only on a frame the person has seen (MUI-022, `presented`). A compositor reports that a frame was presented (MUI-053, MUI-064) and KMS reports a page flip; an RGB panel reports neither. It reads a frame buffer in memory continuously, and the firmware changes the buffer's address, which the peripheral takes at a vertical sync.

- **MC-31 (M).** On a display scanned out continuously from a frame buffer, a frame shall count as presented, for `ControllerGate::presented(token)`, only at the end of the first complete scan-out of its buffer after the new address took effect at a vertical sync: never when the swap is requested, and never at the sync that latches it, while part of the panel still shows the previous frame. The firmware shall apply it conservatively: it writes the buffer's address, then reads the vertical-sync counter, `c`, and acknowledges the frame only once the counter has reached `c + 2`. Whether the peripheral prefetches lines from the old address after the sync is to be checked on the board; if it does, the margin grows accordingly (Installer's review).
- **MC-32 (M).** The vertical-sync interrupt handler's whole part in this shall be to increment a 32-bit counter (an `AtomicU32` that wraps), and, where the peripheral reports underruns, a second atomic counter of underruns, which MC-33 reads. It shall touch no gate, document, allocator or lock. The user interface task reads the counters, compares them with wrapping arithmetic, and calls `presented(token)` itself once MC-31's condition holds. Where the peripheral gives no interrupt at the vertical sync, the user interface task may read a frame-end status bit instead. A bit is not a count, and one already set before the address was written would pass for a scan-out, so the sequence shall be: write the address; clear the status; acknowledge only after seeing the bit set twice, clearing it in between. A frame end missed between two reads only delays the acknowledgement, which is safe (Installer's review). Only the user interface task owns the gate: `ControllerGate` is `Sync` when its controller is, and what protects it is `&mut self`, not the type.
- **MC-33 (M).** While the backlight is off, while the panel is not yet initialised, or when the firmware knows the scan-out was disturbed (the underrun counter of MC-32 moved during it), no frame shall be acknowledged as presented. The firmware acknowledges a later clean scan-out of the same buffer, or draws again. A dark or torn screen is not a frame the person has seen. Switching the backlight with a plain GPIO is enough for this rule; dimming (GPIO, SDM or RMT, since LEDC and MCPWM are not supported on the S31) is the firmware's. When the backlight goes off, or the panel is lost or reset, after a frame was acknowledged, the firmware shall call `ControllerGate::invalidate()` at once, since `can_act` would otherwise stay true and a tap on a dark screen would act, and shall present a new frame, by MC-31, before anything acts again (Installer's review).
- **MC-33a (M).** The contact that wakes the screen (lights the backlight again) shall act on nothing, from its touch-down to its lift, whatever it touches and however long it lasts.
- **MC-34 (M).** The firmware shall not write into a buffer while it is scanned out: after requesting a swap, it writes the other buffer only once the swap is latched. Latching has MC-31's uncertainty: with `c` read after the address was written, the other buffer may be written only once the counter has reached `c + 1`, plus the same prefetch margin as MC-31 (with a status bit, once the bit was seen set after being cleared) (Installer's review).
- **MC-34a (M).** Where the frame buffers are in cached PSRAM, the firmware shall write the damaged area back from the data cache before it requests the swap, so that the peripheral scans out what was drawn (Installer's review).
- **MC-35 (S).** Where the panel needs bounce buffers (lines copied from PSRAM to SRAM by the CPU in an interrupt), that copy is the firmware's; MC-32 constrains only ManyUI's part of the interrupt handler.

**Risk: the display peripheral, partly supported; the missing parts exist as example code.** A read-only check of esp-hal (2026-12-28), not verified on hardware:

| esp-hal | RGB display on the S31 |
|---|---|
| 1.2.3 | none: LCD_CAM is absent, and esp-metadata says `rgb_display = not_supported` |
| 1.3.0 (2026-12-07) | LCD_CAM on the S31 (#6186), `rgb_display = partial` (issue 6744), an unstable API. The driver has continuous refresh, 16-bit RGB565 at 1024 × 600 timings, and `DpiInterrupt::Vsync`. It lacks a swap of two buffers at the vertical sync, bounce buffers, a frame-done callback and a ready-made frame buffer type in PSRAM |

esp-hal's own S31 examples write the missing parts in user code: `touch_paint` draws into an 800 × 480 frame buffer in PSRAM, with a touch controller of the GT class polled every 15 ms; `selfie_cam` and `voice_assistant` add bounce buffers. They run the pixel clock at 14 MHz, because a faster clock underruns while the CPU uses PSRAM: about 20 frames a second at 1024 × 600 read straight from PSRAM. 60 Hz needs about 50 MHz, and so bounce buffers. The internal RAM, about 512 KiB, cannot hold a frame buffer, which is therefore in PSRAM, whose support in esp-hal is itself `partial`. Whether the JD9165 needs an initialisation sequence over SPI is unverified.

ESP-IDF v6.1.1 drives the S31's RGB panel fully, with three frame buffers, bounce buffers and vertical-sync and frame-complete callbacks; it is reachable from Rust through `esp-idf-sys` 0.39 and `esp-idf-hal` 0.48 (raw bindings to `esp_lcd_new_rgb_panel`), at the cost of a `std` stack on ESP-IDF. Since the owner's decision (§11a), these findings are information: esp-hal 1.3.0 and ESP-IDF's `esp_lcd` are references and witness firmware for the reference integration's own drivers, not dependencies.

- **MC-46 (M).** The board step (§16, step 4) started with a read-only check of esp-hal's support for the chip's RGB display peripheral, done on 2026-12-28 and recorded above as information. Whatever drivers drive the panel shall provide the swap at the vertical sync, the frame buffers in PSRAM and, for a higher rate, bounce buffers, and shall meet MC-31 to MC-35; esp-hal's examples and ESP-IDF's `esp_lcd` show how. Where the stack has an interrupt at the vertical sync (`DpiInterrupt::Vsync` in esp-hal), MC-32's counter is incremented there.
- **MC-47 (S).** At step A, with the frame buffers read straight from PSRAM, the panel should refresh at about 20 frames a second (a pixel clock of about 14 MHz, as esp-hal's examples run it), and the firmware should not raise the clock until underruns are measured (MC-37). A higher rate, up to 60 Hz (about 50 MHz), needs bounce buffers (MC-35). This is guidance, not a requirement on the renderer.

## 10. Memory and measurements

Guidance for 1024 × 600 with step A; measurements on the board replace it.

| Item | Size | Where |
|---|---|---|
| XRGB8888 canvas | 2.34 MiB | PSRAM |
| `scratch` (full redraw, line diff) | 2.34 MiB | PSRAM |
| RGB565 front and back buffers | 2 × 1.17 MiB | PSRAM |
| Glyph cache | at most 1 MiB (MC-21) | PSRAM |
| Document, layout, display list, other heap | to measure | PSRAM |
| **Total** | about 7 MiB, plus the cache and the heap, of 16 MiB | |
| Fonts | about 1.8 MB | flash, in place (MC-23) |
| Step B's band buffer, if built | 128 KiB | SRAM |

- **MC-36 (S).** The firmware should keep the canvas, `scratch` and the panel's buffers in PSRAM, and the SRAM for stacks, real-time tasks and the peripheral's descriptors.
- **MC-37 (M).** Before step B or an atlas is started, the following shall be measured on the board and recorded in this draft: the time to draw a full frame, a focus move, a scroll step and an instrument update; the time of the RGB565 copy; peak heap per scenario; the display peripheral's underruns while drawing (PSRAM is shared by the scan-out, about 25 MB/s at 20 frames a second and 74 MB/s at 60 Hz, and the drawing); the time of one touch poll on the shared I2C bus and its effect on the bus's other devices (TI-27, TI-28). A focus move drawn and presented within 100 ms of a touch is a target at 60 Hz (S), so that a tap acts at once (TI-05); at step A's 20 frames a second, MC-31's two syncs alone take 100 to 150 ms, so the target there is about 200 ms, and a quick tap on a button may only focus it (TI-05, TI-06a).
- **MC-38 (S).** A test on the board should draw the fixture documents of the goldens and compare a checksum of each XRGB8888 canvas with the build machine's (MC-02).

**Measurements from the reference integration** (informative; Temporix tests evidence series `emu-hmi-manyui-2026-12-28-ae`, 2026-12-28). `manyui-rs` `9d38ab3` (core, gate and json without `std`) ran in the reference integration's interface task (§11a), in Temporix's emulator: an S31 at 320 MHz, the task in user mode. These are emulator figures, not board measurements; the renderer was a provisional one, not `manyui-raster`.

| Item | Measured |
|---|---|
| `manyui_json::decode`, a 985-byte document | at most 115,628 cycles (0.36 ms) |
| Stack used by the task | 7.8 KiB; one decode frame is about 2 KiB, and a 4 KiB task stack overflowed |
| `decode`'s stack against nesting (series `emu-hmi-manyui-2026-12-28-ai`, tests `0fbad99`, Rust 1.100) | 6,112 bytes plus 424 bytes per JSON level (each `{` or `[`; 848 bytes a group), within 32 bytes on 11 points from 8 to 126 levels: 19,680 bytes at 32 levels, 34,064 bytes for a text in 32 groups (66 levels), 59,536 bytes at 126 levels; about 35.8 KB at 70 levels by the fit. Other leaves in 32 groups cost more than a text (on x86-64, Installer measured up to about 1.2 KB more, an instrument), but every leaf stayed below the group line extended to 70 levels, in a default release build and with `opt-level=s` and fat LTO: size from the 70-level figure, not from 32 groups. The reference integration confirmed it on `riscv32imafc` (series `emu-hmi-manyui-2026-12-28-ak`, shape GI, emulator `0a9c47f`): in 32 groups, a text (66 levels) took 34,064 bytes against 34,096 by the line, a gauge with one range and three traits (68 levels) 34,568 bytes against 34,944, a drawing with one stroke and one point (70 levels) 34,464 bytes against 35,792; an instrument costs 504 bytes more than a text there. In an unknown member of a widget, about 240 bytes per level of arrays and 144 per level of objects; an unknown member of the document stays at 6,880 bytes. A refusal by depth costs 2,944 bytes in all |
| `f64` helpers (`__adddf3` and the others) | resolved to the S31's ROM: no flash added |
| Image size (`llvm-size`), core, gate and json together with the allocator and the provisional renderer and controller, so not ManyUI-rs alone | `.text` 82,610 → 458,284 bytes (+375,674, 367 KiB); `.rodata` 17,152 → 104,564 bytes (+87,412, 85 KiB) |
| The gate | 9 presented acknowledgements, 0 stale, 1 key refused before its revision was on screen (correct); `invalidate()` wired but not exercised, since the kernel does not yet report a lost panel (MC-33) |

**With the depth bound** (informative; Temporix tests evidence series `emu-hmi-manyui-2026-12-31-an`, tests `8940ac3`, `manyui-rs` `3a34943`, the reference integration calling `manyui_json::decode` alone). Measured on the emulated S31:
- Stack for JSON deeper than 70 levels: every form is refused as `json.depth` with 2,528 bytes of stack, the decoder included.
- Stack for 32 groups (66 levels): 34,096 bytes, exactly the fit.
- Worst case: 35,824 bytes, for 34 groups at 70 levels refused as `too-deep` after parsing.
- Stack for leaves in 32 groups: a drawing takes 34,496 bytes and 288,372 cycles; an instrument (68 levels) takes 34,600 bytes.
- Change from `9d38ab3` at the same input: 32 bytes more stack at every depth.
- Cycles: a successful decode costs 10.7 to 11.7 % more for groups. The 982-byte interface document goes from 125,972 to 130,958 cycles (+4 %), which the reference integration finds acceptable.
- Cost of the depth scan: it tracks line and column, so it costs about 40 % more per byte than a scan without positions. A refusal stops at the first level too deep, about 28,200 cycles for a document of groups.

- **MC-55 (S).** A task that decodes documents should size its stack for the deepest document it accepts, not for the documents it usually shows, since decoding recurses once per JSON level. It should either accept every valid document, up to `manyui_json::MAX_JSON_DEPTH` (70 levels, `manyui-rs` branch `json-depth`, not merged yet), with a stack measured at that depth (about 36 KB for decoding alone on the reference integration, which gives its task 64 KiB), or refuse deeper documents by name before decoding, with `check_depth_within` and a depth of its own, sized from its own measurement. The drawing is measured again once `manyui-raster` runs in the task; the task's stack covers the larger of the two, plus what the task itself holds, since `decode` has returned before the drawing starts. The figures above are indicative, measured on an emulated ESP32-S31: another target, compiler or optimisation level gives others.

## 11. Simulator

- **MC-39 (M).** A Linux simulator of the panel shall let the work go on without the board: 1024 × 600, drawn by `manyui-raster` built with `default-features = false` (the no-`std` code path), converted with MC-26, shown in a window after conversion back to XRGB8888, so that RGB565's banding is visible. The mouse is a single touch contact (press, move, release), sampled at a polling rate between 60 and 100 Hz as the panel's controller is read (TI-27), through the touch recogniser of §13, with no cursor drawn and no hover. Presentation follows MC-31 to MC-33 with a simulated vertical-sync counter at a chosen rate (20 frames a second by default, as at step A, MC-47, and 60 Hz), with switches for a slow frame, a dark backlight and an underrun, so that the gate's rule can be watched.
- **MC-40 (M).** The simulator shall have a headless mode for tests: timestamped contacts in, RGB565 frames and intents out, compared with goldens on the build machine.
- **MC-41 (S).** The headless part should live in `manyui-raster`'s tests and examples, with no window dependency; the window should be an example in `gui-desktop`, over `winit` and `softbuffer`, so that `manyui-raster` gains no window crate.

- **MC-48 (S).** Once an emulator of the board's display produces frame dumps (§11a), the Linux simulator (MC-39) and the ManyUI firmware run in that emulator should be checked against the same 1024 × 600 RGB565 goldens, so that a frame drawn on Linux, in the emulator and on the board is one image. The goldens are written in the frame-dump format below (§17, question 20, answered).

**Frame dumps.** The format was defined by the emulator of §11a (Temporix emulator main `1524459`: `crates/tpx-s31/src/frame.rs`, `crates/tpx-png`, the README's section "ESP32-S31 display machine") and accepted for ManyUI-rs on 2026-12-28; the `stable` flag and list follow in emulator main `574140c` (the same README section and `frame.rs`, with the unit test `stable_frames_are_listed_once`).

| Item | Content |
|---|---|
| `frames.jsonl` | one line per vertical sync, with `frame`, `vsync_cycle`, `vsync_ns`, `start_cycle`, `cpu_hz`, `width`, `height`, `format` (`"rgb565le"`), `buffer_addr` (a hexadecimal string), `rgb565_sha256`, `underrun_lines`, `backlight`, `pclk_hz`, `h_total`, `v_total`, `changed`, and `"stable": true` when the frame has the same `rgb565_sha256` and the same `buffer_addr` as the previous one and neither has an underrun line (MC-51) |
| `frame-NNNNNN.rgb565` | for each frame that differs from the last one written: raw RGB565, little-endian, R in bits 15 to 11, G in 10 to 5 and B in 4 to 0, rows from top to bottom, no header; 1,228,800 bytes at 1024 × 600 |
| `frame-NNNNNN.png` | the same frame for human reading only: 8-bit RGB by bit replication, encoded deterministically |
| `frame-NNNNNN.json` | the frame's own record, without `stable`: the next frame is not known when it is written, so stability is read from the index or the list below |
| `stable.sha256` | written at the end of a run: each stable content once, in `sha256sum` format (`<sha>  frame-NNNNNN.rgb565`, NNNNNN being the first frame of its run), so that `sha256sum -c stable.sha256` checks the candidates directly |

The image is the 16-bit data bus as written: the panel's BGR element order is not applied, in the dump or in the golden.

- **MC-49 (M).** The Linux simulator (MC-39) shall dump its frames in this format, with the frame buffer's bytes exactly as the firmware writes them (MC-26's layout, which is the dump's), and the simulator and the firmware shall convert with the same function of `manyui-raster` (MC-26, step A), so that a pixel that differs between the simulator and the emulator or the board points at the firmware's driver or its DMA path, not at the conversion.
- **MC-50 (M).** A golden shall be the SHA-256 of a frame's `.rgb565` file. Comparisons shall use that hash, or compare the `.rgb565` files, or decode the PNG; never `vsync_cycle`, `vsync_ns` or another timing field, which mean something only in the emulator. The PNG is never the reference.
- **MC-51 (S, agreed with Temporix, 2026-12-28).** A frame should be a golden candidate only when the same hash is seen at two consecutive vertical syncs, with the same `buffer_addr` and `underrun_lines` equal to 0: the frame then was scanned out whole and steady, as MC-31 and MC-32 require of a presented frame, and a torn frame is never taken. The emulator marks such frames with `stable` in `frames.jsonl` and lists them in `stable.sha256` (emulator main `574140c`).
- **MC-52 (S).** The Linux simulator should write the same `stable` field in its index and the same `stable.sha256` list, by MC-51's rule, so that the simulator and the emulator select goldens the same way.

The first real dump, for reference only: Temporix tests main `4cbe202`, `tests/evidence/emu-hmi-2026-12-28-w`. In Temporix tests main `809f846`, its `frames/stable.sha256` holds five candidates from esp-hal's `touch_paint` witness, all passing `sha256sum -c`; the rule rejected the torn frames 16, 32 and 38 without knowing anything of the firmware.

## 11a. Reference integration: Temporix on the S31 (informative)

This section is information, not requirements: MUI-076 requires `no_std` with `alloc` and imposes no operating system (MC-04, MC-06). The owner decided §17's question 7 on 2026-12-28, in Temporix's specification decision 0009 (`docs/decisions/0009-s31-hmi-on-temporix.md`, Temporix main `9aa1354`).

- **Base.** Temporix is the reference base of the user interface on the ESP32-S31. The renderer runs in a Temporix task of low priority, below the real-time tasks, with a bounded budget per frame (MC-04, MC-04a), and talks to the application over Temporix channels. The interface task is to be confined by the PMP (Temporix's milestone M3, its decision 0006), so that a fault in the renderer does not reach the control tasks. The placement on a core is decided later (Temporix runs on the first core today).
- **Drivers.** Temporix writes its own display, DMA and I2C drivers; its kernel does not depend on esp-hal. esp-hal 1.3.0 (its `touch_paint` example and its bounce-buffer handlers) and ESP-IDF 6.1.1's `esp_lcd` are references and witness firmware (§9), not dependencies. MC-31 to MC-35, MC-46, MC-47 and TI-27 to TI-30 bind those drivers as they would bind any others.
- **Emulator.** The owner wants a display model close to the JC1060F570C in Temporix's emulator (`tpx-s31`), so that the work can start without the board. Work has started on: PSRAM behind the cache for the frame buffers, LCD_CAM in DPI mode (16-bit RGB565, the vendor demo's timings, an interrupt at the vertical sync, continuous refresh), AXI-GDMA, I2C0 with a GT911 model fed by a touch script and the shared bus's other devices as stubs, the backlight on GPIO52, and a frame dump at each vertical sync, usable as goldens. Bandwidth and underruns are parameters, to be calibrated on the board. The first witness is esp-hal 1.3.0's `touch_paint` adapted to 1024 × 600, then an ESP-IDF `esp_lcd` witness, then Temporix's own driver against the same model. Its frame dumps (MC-48 to MC-51) are the format the Linux simulator writes too.

## 12. Encoding and hosts

- **MC-42 (M).** A host in the same binary as the renderer (the firmware builds its documents in the user interface task) shall pass the `Document` value directly and receive intents and outcomes as Rust values. No encoding is involved, and `manyui-json` need not be linked.
- **MC-43 (M).** A remote host (a Linux machine sending screens to the panel over Ethernet or RS-485) shall use `manyui-document/1` in JSON, decoded by `manyui-json` without `std` and checked by `manyui-core` as everywhere, with intents back in `manyui-intent/1`. The transport, its framing, its authentication and its integrity are the host's and the firmware's, outside ManyUI-rs. The firmware should bound the bytes it accepts for one document before decoding (S).
- **MC-44 (W, pending the owner).** CBOR, this time. It would be a second form of the `manyui-document/1` contract, with its own round trips and refusals to keep identical to JSON's; if the owner wants it (§17, question 3), a later draft specifies it as one contract in two forms, and it becomes a could.
- **MC-45 (W).** `postcard`: it cannot carry the contract's internally tagged and untagged enums, nor anything that needs `deserialize_any`.

## 13. Touch input

### 13.1 Where it is specified

In this draft, not as an amendment of MUI-052. MUI-052 is the approved model of Back and OK; its design (KMS design §6.2) says that a tap is a click and that there are no gestures, which is enough where a mouse and a keyboard are present. A panel with touch only needs what a mouse never needed: a long press for the secondary click, scrolling by dragging, and a threshold so that a drag never activates. The panel is the first device with touch only, so these rules are reviewed with it. They are rules of `manyui-raster` on every platform with a touch screen: the microcontroller, KMS touch screens and the desktop's touch events. Once approved, §6.2's line points here (§18). `web` keeps the browser's touch (MUI-034, IA-20, IA-27); TI-24 says where it agrees.

A **contact** is one finger from touch-down to lift. The **movement threshold** is the distance from the contact's start beyond which it is a drag. The **long-press duration** is how long a contact must stay within the threshold to be a long press.

### 13.2 Recognising a contact

- **TI-01 (M).** Each contact shall be resolved as exactly one of a tap, a long press or a drag, or cancelled. Until it is resolved, it shall give the host no intent.
- **TI-02 (M).** The recogniser shall follow one contact at a time. While a contact is down, other contacts shall be ignored; when a second contact comes down before the first is resolved, the first shall be cancelled and act on nothing. A new contact is followed only once every contact has lifted. A palm or a second finger never completes a tap.
- **TI-03 (M).** The recogniser shall have no clock. It shall be a state machine in `manyui-raster`, built without `std`, fed with contact down, move, up and cancel (position in display pixels, the contact's ID) and with `now_ms` from a monotonic clock in milliseconds, as `Clicks` is. Cancel means the contact is lost: it acts on nothing (TI-01). A helper turns successive readings of a polled controller (TI-27) into those events, and failed polls into cancel by TI-29's rule (TI-29a). The recogniser never cancels a contact for lack of readings (TI-29). This input contract (down, move, up, cancel and `now_ms`, never a made-up up) was confirmed by Temporix (2026-12-28). It shall give the host its next deadline (the end of the long-press duration), so that the host's loop wakes then and calls it with the time. It keeps no history beyond the current contact and the last tap, for a double tap.
- **TI-04 (M).** The movement threshold shall be given in logical pixels and converted with the renderer's `Scale`; the long-press duration and the double-tap interval in milliseconds. Proposed defaults: 8 logical pixels, 500 ms and `DOUBLE_CLICK_MS` (400 ms). The owner decides them (§17, question 6). A host should be able to set them within bounds (4 to 32 logical pixels, 300 to 1,500 ms), for people who press slowly or tremble (S).

### 13.3 Tap

- **TI-05 (M).** A contact that lifts on the target it went down on, within the movement threshold, shall be a click on that target, through `Clicks` and the gate, hit-tested against the presented frame: a button, an expander, OK and Back act on release; a choice, a row or a tile is focused by a tap and activated by a double tap (two taps on the same target within the double-tap interval), or by one tap where the host chose single-click activation for tiles (MUI-034). Acting needs the frame showing the focus presented (the gate's rule): a tap released before that frame is presented only focuses, and the person taps again. Acting on that release later, once the frame is presented, was considered and not chosen (§15).
- **TI-06 (M).** On a row of a tree or table, a tile, or a choice drawn as a list row, the press (`RasterKey::Point`) shall be given only once the contact is resolved as a tap or a long press, and the row or choice acts only on a second tap (TI-05), so that a drag that starts on it neither focuses nor selects it. A focus on a row or tile gives the host a select (MUI-029, LR-22), and a host that owns the selection selects a choice on `Point` (Installer's KMS interface selects a disk there, with `FocusCause::Person`): scrolling with a finger would otherwise select the disk under it, and OK would then take it without KG-08d's confirming press (Installer's review).
- **TI-06a (M).** On a button, OK, Back or an expander, the press may be given when the contact goes down, as a mouse press is, so that the frame showing the focus is presented by the time the finger lifts. When that contact then becomes a drag or is cancelled, the focus it moved shall be restored to where it was before the touch-down, together with its KG-08d state: where a revision had moved the focus and the person had not confirmed it, it is restored unconfirmed, so that a contact cancelled by a second finger never counts as that confirmation. Where the focus cannot be restored (a revision removed that target), the new focus needs a confirming press, as KG-08d's moved cursor does (Installer's review).
- **TI-07 (S).** While a contact on a row, a tile or a choice drawn as a list row is not yet resolved, the renderer should draw a pressed state on it, renderer state as MUI-062 allows, which gives no intent and ends when the contact becomes a drag or is cancelled.
- **TI-08 (M).** When a contact lifts on another target than the one it went down on, or on no target, it shall act on nothing, even within the movement threshold, as `Clicks::release` does today.

### 13.4 Long press

- **TI-09 (M).** When a contact stays within the movement threshold for the long-press duration on a row of a tree or table, or a tile, that has a row menu (item commands, MUI-061; standard commands, MUI-068), the renderer shall treat it as a secondary click there (`Clicks::secondary`, `RasterKey::MenuAt`): it focuses and selects the item and opens its menu (IA-20) when the duration ends, while the finger is still down. It starts no selection mode (MS-20).
- **TI-10 (M).** The lift that ends such a long press shall act on nothing, wherever it comes up. The menu's entries act only on a later tap, once a frame showing the menu is presented (IA-20). A tap outside the menu closes it and gives no intent.
- **TI-11 (M).** Where the target has no row menu (a button, a choice, OK, Back, a row without commands), a long press shall be a tap: its lift on the same target, within the threshold, is the click of TI-05. A slow tap is still a tap.

### 13.5 Drag

- **TI-12 (M).** When a contact moves farther than the movement threshold from where it went down, it shall become a drag for good: it shall never activate, select or open a menu, even when it comes back to its target or lifts on it. A focus that TI-06a gave at touch-down is restored (TI-06a).
- **TI-12a (M).** The recogniser shall give every key it makes (a press, a restored focus, a scroll, a menu) to the host, which sends it to the gate, never to the controller alone, so that a selection the host owns (KG-08c) follows the focus, its restoring included. A restored focus is a distinct event, so that the host can tell it from the person's new choice (Installer's review).
- **TI-13 (M).** A drag shall scroll the innermost scrollable area under the point where the contact went down (a tree, a table, the list, a region's content, the page's content column), the content following the finger, clamped to its bounds. Like the wheel, it moves no focus and selects nothing (KG-02, MS-21), and it acknowledges a cursor a revision moved, as the wheel does (KG-08d). A drag that starts where nothing scrolls (tiles, an instrument) does nothing.
- **TI-14 (M).** When a drag in a windowed tree or table (MUI-026) reaches beyond the rows held, the controller shall emit `need` with the absolute range, as the page keys do (MUI-026), and never focus or activate a row it does not hold.
- **TI-15 (M).** A drag that starts on a splitter (LR-26) or on a scrollbar's thumb (KMS design §6.2) shall move it, as the pointer's drag does, instead of scrolling; a splitter sends its one `SplitIntent` when the drag ends (LR-27).
- **TI-16 (W).** Kinetic scrolling, this time: the content stops where the finger lifts, so that every frame follows an input and the presented frame is the one the person stopped on.

### 13.6 What touch never does

- **TI-17 (M).** A touch contact shall draw no cursor and give no hover, on the microcontroller, on a KMS touch screen (a device that reports `BTN_TOUCH` and `INPUT_PROP_DIRECT`) and in `manyui-desktop`. KMS design §6.2's cursor stays for mice and tablets. Nothing is reachable by hover alone (hover already gives nothing).
- **TI-18 (W).** Pinch, two-finger scrolling, rotation, swipe commands (IA-25 stays a could) and every other gesture with more than one contact, this time. They are later work, in their own draft.
- **TI-19 (M).** A touch shall never enter text, and never into a secret entry (KMS design §6.2).

### 13.7 Devices with touch only, and accessibility

- **TI-19a (M).** A device has touch only when its host declares it to the renderer (a renderer option, proposed `TouchOnly`), never because the renderer detects a touch screen or misses a keyboard. TI-20 to TI-23 apply only where the host declared it. On a PC with a touch screen, the host cannot know whether a keyboard is present, and a passphrase needs one: without this rule, TI-22 would forbid Installer's screens on KMS (Installer's review).

- **TI-20 (M).** On a device declared touch-only (TI-19a), every step of a screen shall be possible by taps alone, as KMS design §6.2 requires of the pointer. OK and Back (MUI-052) stand for Enter and Escape: a host for such a device marks `with_ok()` and `with_back()` wherever a screen needs those keys.
- **TI-21 (M).** Everything a drag or a long press does shall also be possible by taps (WCAG 2.5.1 and 2.5.7): a tap on a scrollbar's track scrolls by a page; and on a device declared touch-only, a row with a menu shall show, at its end, a button that opens the same menu with one tap, drawn by the renderer and not a widget of the document, as MS-20's mark area is. Its form is KmsConsole's and the owner's (§17, question 6).
- **TI-22 (M).** There is no on-screen keyboard (W, this time). A host that declares touch only shall not show a screen whose only way on is typing (a text entry or a secret entry). A firmware with a keyboard attached is not this case.
- **TI-23 (S).** On a device declared touch-only, each touch target should measure at least 7 mm each way on the panel (about 48 physical pixels at 173 dots per inch), as WCAG 2.5.5's 44 × 44 CSS pixels intend; the scale (§17, question 1) is chosen with this in mind, and `manyui-raster`'s row and button heights are measured at that scale.
- **Accessibility note.** The panel has no assistive technology: no screen reader and no AccessKit. The document's text equivalents (an instrument's `text`, an image's `alt`) stay, so the same screen is accessible where it is also shown on the desktop or the web. Contrast and colour rules are unchanged (KMS design §5.3), and colour is never the only sign of a state.

### 13.7a Reading the touch controller

The board's GT911 has no interrupt line wired to a GPIO (§2), and its I2C bus is shared with the audio codec, the clock and a connector. Its driver is the firmware's (MC-06); these rules bind what the firmware gives the recogniser and how it shares the bus.

- **TI-27 (M).** Touch shall not require an interrupt. The firmware shall poll the controller's status register over I2C at 60 to 100 Hz and, when it reports a reading, read the points and clear the status; each reading is timestamped with `now_ms` and given to the recogniser (TI-03).
- **TI-28 (M).** Each poll shall be a bounded I2C transaction (bounded in bytes and in time, with a timeout) and shall not hold the bus across a frame or between polls, so that the codec, the clock and the connector's devices get the bus between them.
- **TI-29 (M).** A poll that fails (no acknowledgement, a timeout, the bus busy) shall be dropped and the next one tried; nothing infers movement from it. The recogniser shall have no failure timer, and the absence of readings shall never cancel a contact: a controller that reports only on change makes silence indistinguishable from a finger held still, and such a timer would cancel a long press held still. The component that sees the failures, the firmware's polling adapter or TI-03's helper when it is told that a poll failed, shall emit cancel at the latest when polls have failed for the long-press duration while a contact is down; after that cancel, readings shall be ignored until the next real up. A shorter outage shall emit nothing: the contact survives, and a tap without movement is still accepted (the coordinator's decision, 2026-12-28, Temporix's option (a)).
- **TI-29a (M, confirmed by Temporix, 2026-12-28).** A firmware that loses the touch controller's bus while a contact is down shall send cancel, never a made-up up: an up is a lift and may be a tap (TI-05), and the recogniser looks no further ahead.

*Reference integration (informative).* Temporix's bus task reports `BusDown` after 12 consecutive failed polls, about 110 ms, below the long-press duration, so TI-29 holds by construction; its adapter turns `BusDown` into cancel while a contact is down.
- **TI-30 (C).** Where a board wires the controller's interrupt line, the firmware could wait on it instead of polling, as an optimisation only: what the recogniser receives, and so every gesture, is the same.

### 13.8 Other renderers

- **TI-24 (S).** `web` should agree with these rules where the browser lets it: a tap focuses, a double tap activates (MUI-034), a long press opens the menu (IA-20, IA-27), a drag scrolls natively and activates nothing. No change to `web` is required by this draft.
- **TI-25 (S).** `manyui-desktop` should feed `winit`'s touch events to the same recogniser.

### 13.9 Tests

- **TI-26 (M).** The recogniser's tests shall cover: a tap on a button and on a row, a double tap, a slow tap on a button (TI-11), a long press with and without a menu, a lift after a long press acting on nothing, a drag past the threshold never activating even when it comes back, a lift on another target, a second contact cancelling, the deadline and its call, and the threshold at each scale; a drag that starts on a choice drawn as a list row neither focuses nor selects it, and a host that owns the selection sees nothing (TI-06); a drag that starts on a button restores the earlier focus and reports it to the host (TI-06a, TI-12a); readings from a polled controller, failed polls and a contact cancelled by them (TI-27, TI-29); a cancel right after a short contact gives no tap, and the helper turns failed polls during a contact into cancel (TI-03, TI-29a); a long press held still with no readings is not cancelled and opens its menu; a short outage (about 80 ms) during a tap still gives the tap; a cancel, then readings until the up, gives nothing (TI-29). `manyui-raster`'s tests shall show that a drag moves no focus, emits `need` on a windowed table and moves a splitter, and that no cursor is drawn for touch. The simulator's headless goldens replay scripted gestures (MC-40).

## 14. Non-goals

- **Slint**, excluded by the owner (MUI-053: `gui-slint` is archived).
- **LVGL**, as a renderer or beside one: considered and not chosen (§15).
- **Running `web` on the microcontroller**: there is no browser. The library's AFM front end for instruments stays the web's; the panel draws instruments natively (MUI-056).
- An on-screen keyboard, gestures with several contacts, kinetic scrolling (W, this time).
- Drivers, a hardware abstraction layer or a kernel interface in ManyUI-rs (MC-06).
- Private views on the microcontroller (MC-05), and speech or other assistive technology there.

## 15. Alternatives considered

- **LVGL** (the manufacturer's demos use it). Not chosen: a second engine with its own widgets and focus model, goldens that would differ from `manyui-raster`'s, and basic Arabic and bidirectional support only, against MUI-057. The point is one document and one renderer on every graphical target (MC-01).
- **`fontdue` instead of `harfrust` and `swash`.** Rejected: it does not shape, so Arabic would be wrong and the panel's frames would differ from KMS's (MC-02, MC-22).
- **`postcard`** for remote hosts. Rejected (MC-45). **CBOR**: pending the owner (MC-44).
- **`AtomicU64` kept where available, `portable-atomic`, an ID given by the host.** Not chosen (MC-16).
- **A canvas in RGB565 from the start.** Not chosen: blending in RGB565 would give other pixels than KMS and the desktop, and the goldens would split. Step A converts on copy; step B keeps XRGB8888 blending per band (MC-29).
- **Acting on a tap's release later, once the frame showing the focus is presented.** Not chosen: the person lifted the finger before seeing the focus, and the gate's rule is that nothing acts on a frame the person has not seen (TI-05).
- **Focus at touch-down on every target**, as a mouse press. Not chosen for rows, tiles and choices drawn as list rows: a drag that starts on one, the commonest way to scroll a list, would select it and tell the host, or move a selection the host owns (TI-06). Kept for buttons, OK, Back and expanders, with the focus restored after a drag (TI-06a).

## 16. Order

Effort figures are rough indications from the read-only audit, for one person, not commitments.

1. The owner's decisions (§17) and this draft, reviewed by Installer (core, gate), KmsConsole (raster), DesktopApp and ClusterConsole.
2. `manyui-core` and `manyui-gate` without `std`, `manyui-json`'s `std` feature, the gate's `AtomicU32` with `u32` IDs, and the checks of MC-10 for these crates (MC-07 to MC-11, MC-13 to MC-18; `manyui-rs` branch `no-std`): two to three days, Installer's review.
2a. The move of `bidi` from `manyui-cli` into `manyui-core` (MC-12), a separate step from the `no-std` branch, with its own review by Installer. It shall land before step 3, since `manyui-raster` cannot build without `std` while it depends on `manyui-cli`.
3. `manyui-raster` without `std`: `libm`, the hasher, the bounded glyph cache, the logo feature, the RGB565 copy of step A, its own check of MC-10, goldens reviewed by the owner (and sent to Installer, MC-17); then the simulator (MC-39 to MC-41): one and a half to two and a half weeks, KmsConsole's review.
4. The board step, on the reference integration the owner chose (§11a): Temporix's own display, DMA and I2C drivers, with esp-hal 1.3.0 and ESP-IDF's `esp_lcd` as references and witness firmware, first in Temporix's emulator, then on the board. The read-only check of esp-hal is done and kept as information (MC-46, §9). First, whether the JD9165 needs an initialisation sequence over SPI, then the panel at about 20 frames a second from PSRAM (MC-47), with two buffers swapped at the vertical sync, the vertical-sync counter and the acknowledgement (MC-31 to MC-35), the backlight and `invalidate()` (MC-33), the GT911 polled over the shared bus (TI-27 to TI-29), and the user interface task (MC-04, MC-04a): two to three weeks, plus bounce buffers if a higher rate is wanted (MC-35, MC-47). The Linux simulator's and the emulator's goldens are then compared (MC-48).
5. The touch recogniser and its rules (§13) in `manyui-raster`, the simulator and KMS touch screens: about a week.
6. The measurements on the board (MC-37, MC-38); then, only if they ask for it, band rendering (MC-29, one to two weeks) and an atlas (MC-30, days).
7. Trend charts and the stage-2 controls of MUI-056, each specified first in its own draft, then implemented; their effort is estimated by those drafts.

## 17. Open questions

**The owner**
1. The 7-inch panel's scale. At about 173 dots per inch, `Scale::for_display` picks 2×, a logical 512 × 300: MUI-044's compact class, regions one at a time, room for one gauge (200 × 160 at scale 1, MUI-056 §5) and a few rows. Forced 1× gives 1024 × 600 (expanded class) with small text; 1.25× gives 819 × 480 and 1.5× gives 683 × 400 (medium class). Keep 2× from the dots per inch, or force a scale for this panel? Captures in the simulator at the panel's physical size would help decide.
2. The split without `std` as proposed: `manyui-core` and `manyui-gate` always without `std`, `manyui-json` and `manyui-raster` with a default `std` feature (§4)?
3. Hosts: in the same binary only, remote, or both? CBOR yes or no (MC-44)?
4. The logo on the panel: rasterised at build time, or absent (MC-24)?
5. Arabic and Hebrew fonts: always embedded (about 1.8 MB of 16 MiB of flash), or subsets or builds per language? The conditions of the OFL for subsets, and any reserved font names, are to be verified first.
6. Touch: the long-press duration (500 ms proposed), the movement threshold (8 logical pixels proposed), a double tap for rows or single-tap activation on a device with touch only (MUI-034 keeps the double tap for rows and lets a host choose single-click activation for tiles), and the menu button at the end of a row (TI-21).
7. ~~The firmware base: an RTOS, esp-hal alone, or the ESP-IDF stack?~~ Answered by the owner (2026-12-28, Temporix decision 0009): Temporix is the reference integration, with its own drivers, the renderer in a low-priority task with a bounded budget per frame, channels to the application and PMP confinement; esp-hal and ESP-IDF's `esp_lcd` are references and witnesses (§11a). The requirements still impose no operating system.
8. ~~The priority of trend charts and of the stage-2 controls of MUI-056, each specified first.~~ Decided by the owner (2026-12-31, on the coordinator's recommendation): trend charts first, specified in MUI-078 ([multichannel trends](trends.md), branch `trends`, draft), then the stage-2 controls.
9. MUI-056's status: `instruments.md` (line 3) and `specification.md` (MUI-056) say "not implemented", while the twelve stage-1 kinds are drawn on `manyui-raster` main. This draft only notes it and does not change MUI-056.

**Installer (`manyui-core`, `manyui-gate`)**
10. ~~Is `AtomicU32` with the gate closed on exhaustion (MC-14, MC-15) acceptable in the audited gate, rather than `AtomicU64` kept where the target has it (MC-16)?~~ Answered by Installer (2026-12-28): yes, with 2^32 − 2 gates (MC-14), `Relaxed` enough, the host keeping its gate and `Exhausted` fatal for a firmware (MC-15a).
11. ~~Is `manyui-core` without `std` unconditionally (MC-07), with `BTreeSet` in validation and `manyui-cli`'s `bidi` moved into it (MC-12), acceptable for Installer's builds?~~ Answered by Installer (2026-12-28): yes, with `layout.rs`'s `HashMap` also replaced (§4) and one `cargo check` per crate (MC-10).

**KmsConsole (`manyui-raster`)**
12. The changes shared with KMS: `libm` with `std` too (goldens may move by a pixel, MC-17), the bounded glyph cache (MC-21), `resvg` behind a default feature (MC-24), the RGB565 copy (MC-26) and the touch recogniser (§13). Acceptable on `manyui-raster` main?
13. Should KMS take MC-31's rule (presented at the end of the first complete scan-out after the flip, not at the flip event)? Is a touch device recognised by `BTN_TOUCH` with `INPUT_PROP_DIRECT` (TI-17)? What form for the menu button of TI-21?

**DesktopApp (`manyui-desktop`)**
14. `winit`'s touch events through the same recogniser (TI-25), and the simulator's window as an example in `gui-desktop` (MC-41)?

**ClusterConsole (`web`)**
15. Does `web`'s touch agree with TI-24 as it stands (the browser's long press for `contextmenu`, native drag scrolling), or is something to align?

**Board points not verified on hardware** (Temporix's answers of 2026-12-28; the board has not arrived)
16. ~~Is the GT911's interrupt line wired?~~ Answered by Temporix: not to a GPIO (only its reset, GPIO60, and the shared I2C bus); to confirm on the vendor schematic. Touch is polled (TI-27 to TI-30).
17. ~~esp-hal's support of the RGB display peripheral?~~ Checked read-only (2026-12-28, §9, MC-46): partly supported from esp-hal 1.3.0 (continuous refresh, RGB565 at 1024 × 600, `DpiInterrupt::Vsync`); the swap at the vertical sync, bounce buffers, a frame-done callback and PSRAM frame buffers are written in user code, as esp-hal's examples do. Still to verify on the board: the refresh rate without underruns (MC-47), and whether the JD9165 needs an initialisation sequence over SPI.
18. Whether the peripheral prefetches lines from the old address after the sync (MC-31), whether the frame buffers are in cached PSRAM (MC-34a), and the pixel clock reachable before bounce buffers are needed (MC-35, MC-47): to measure on the board. The module's marking (WROOM-3 per the press, WROOM-1(U) per the schematic's symbol): to read.
19. ~~Could Temporix's emulator model the panel and the touch controller?~~ Answered by the owner's decision (2026-12-28): a display model close to the JC1060F570C is being built in `tpx-s31` (§11a).
20. ~~The emulator's frame-dump format (image layout, pixel order, the cycle stamp of each vertical sync), so that the Linux simulator's goldens and the emulator's dumps compare directly (MC-48): to agree with Temporix.~~ Answered (2026-12-28): the emulator's format, accepted for ManyUI-rs (§11, MC-48 to MC-51); the golden is the SHA-256 of the `.rgb565`, the bus order as written. The golden-candidate rule and the `stable` flag and list were then agreed with Temporix (emulator main `574140c`, MC-51, MC-52); nothing remains open on the format.

## 18. Changes to other drafts, once approved

- KMS graphical renderer §6.2: "Touch: a tap is a click; there are no gestures" becomes "Touch: MUI-076 §13 (tap, long press, drag; no cursor)".
- `manyui-gate`, "Identity scope": `u32` IDs from a 32-bit counter, at most 2^32 − 2 gates per process, `Exhausted` fatal for a firmware (MC-14, MC-15a).
- KMS graphical renderer §6.2, "One click": on a touch screen, a press on a choice drawn as a list row waits for the tap (TI-06), and a button's early focus is restored after a drag (TI-06a).
- `manyui-cli`: `bidi` re-exported from `manyui-core` (MC-12).
- MUI-056's status is the owner's to update (§17, question 9); not changed here.

## 19. References

- [KMS graphical renderer](kms-graphical-renderer.md): §3.1, §3.2, §4.3, §5.3, §6.2 (MUI-052), §6.4 (KG-01, KG-02, KG-08d, KG-09).
- [Instruments](instruments.md) (MUI-056): §5. [Unicode text](unicode-text.md) (MUI-057): UT-20, UT-33.
- [Desktop backend](desktop-backend.md) (MUI-053). [Desktop adopter](desktop-adopter.md): MUI-061 IA-20, IA-25, IA-27, MUI-062, MUI-064.
- [Layout regions](layout-regions.md) (MUI-070): LR-22, LR-26, LR-27. [Multi-selection](collection-multiselect.md) (MUI-069): MS-20, MS-21. [Modified keys and row menus](modified-keys-menu.md) (MUI-068).
- [Specification](../specification.md): MUI-022, MUI-026, MUI-029, MUI-034, MUI-044, MUI-050, MUI-054.
- Temporix's emulator main `1524459` (`crates/tpx-s31/src/frame.rs`, `crates/tpx-png`, README "ESP32-S31 display machine"); Temporix tests main `4cbe202` (`tests/evidence/emu-hmi-2026-12-28-w`); emulator main `574140c` and tests main `809f846` (`stable.sha256`).
- Temporix's specification: `docs/m0/esp32s31-hardware.md`, `docs/m0/guition-jc1060f570c.md`, `docs/decisions/0009-s31-hmi-on-temporix.md` (main `9aa1354`), `docs/decisions/0006-m3-task-confinement.md`.
- `manyui-rs` main `8249789`: `manyui-gate/src/lib.rs` (70, 74), `manyui-core/src/instrument/mod.rs` (384), `manyui-json/src/lib.rs` (826). `manyui-raster` main `671aa46`: `Clicks`, `Targets::hit`, `Scale::for_display` (`src/layout.rs`), `Cargo.toml`.

## 20. Review history

1. **Draft** (2026-12-28): MC-01 to MC-45 and TI-01 to TI-26, asked by the owner via Temporix, from the read-only audit of `manyui-rs` `8249789` and `manyui-raster` `671aa46`. Submitted to the owner, Installer, KmsConsole, DesktopApp and ClusterConsole.
2. **Installer's review** (2026-12-28): questions 10 and 11 answered yes. MC-14: at most 2^32 − 2 gates, the counter starting at 1 and never issuing `u32::MAX`. MC-15, MC-15a: `Relaxed` enough; a host keeps its gate and replaces documents, a remote host's included; `Exhausted` is fatal for a firmware, which restarts. §4: `layout.rs`'s `HashMap` (MUI-071's icon markers) becomes a `BTreeMap`. MC-10: one `cargo check` per crate, `manyui-raster`'s added in step 3. MC-13: `libm` 0.2.16 is MIT. MC-17: image diffs also sent to Installer. TI-06, TI-06a, TI-12a: choices drawn as list rows wait for the tap as rows do, since a host that owns the selection selects on `Point`; a button's early focus is restored after a drag or a cancel; every key, a restored focus included, reaches the host; TI-26 tests both. MC-33, MC-33a: `invalidate()` when the backlight goes off or the panel is lost or reset, and the waking contact acts on nothing. MC-31, MC-32, MC-34a: acknowledged from `c + 2`, a counter of underruns, the cache written back before the swap, and only the interface task owns the gate (`ControllerGate` is `Sync` when its controller is). TI-19a: touch only is declared by the host, never detected. Memory and timing figures, hardware facts and the raster parts were not reviewed in depth (KmsConsole's).
3. **Temporix's answers** (2026-12-28, from its board notes, nothing verified on hardware): the GT911's interrupt line is not wired to a GPIO, so touch is polled over the shared I2C bus at 60 to 100 Hz with bounded transactions, an interrupt being only an optimisation (TI-27 to TI-30, TI-03, MC-37, MC-39); esp-hal's support of the RGB display peripheral is an open risk, checked first (MC-46, §16 step 4); its emulator is future work after the Linux simulator (§11). The firmware base is the owner's decision: MC-04 now requires a bounded per-frame budget and no thread or operating-system service of the renderer's own, MC-04a the interface below real-time tasks, and MC-06 imposes no operating system.
4. **esp-hal checked** (2026-12-28, read-only, not on hardware): esp-hal 1.2.3 has no RGB display on the S31; 1.3.0 has it partly (LCD_CAM, `rgb_display = partial`, an unstable API, `DpiInterrupt::Vsync`), and its examples write the swap, PSRAM frame buffers and bounce buffers in user code, at a 14 MHz pixel clock (about 20 frames a second). The risk is now "partly supported; the missing parts exist as example code" (§9). MC-46 records the check and builds on esp-hal 1.3.0 or later; MC-47 (S) gives about 20 frames a second from PSRAM at step A, more with bounce buffers; MC-33: a GPIO backlight is enough (no LEDC or MCPWM on the S31); MC-37 and MC-39 follow the rate. The ESP-IDF fallback is an option for the owner (§17, question 7). §2: the module and the panel per CNX Software; the JD9165's SPI initialisation is unverified.
5. **Installer's agreement** (2026-12-28): Installer re-read the amended draft and agreed with its core, gate, presentation and touch rules, with three precisions: MC-32, a frame-end status bit is cleared after the address is written and must be seen set twice, cleared in between; MC-34, the other buffer is written only from `c + 1` plus MC-31's prefetch margin; TI-06a, the focus is restored with its KG-08d state, so a cancelled contact never confirms a moved focus. Board facts and timings remain unconfirmed by anyone. Installer needs no re-read after these.
6. **Installer's code review of `no-std`** (`manyui-rs` `5dae1aa`, 2026-12-28): gate IDs are `u32` everywhere, `FrameToken`'s private field included, and frame numbers and epochs stay `u64`; the draft follows the code (MC-14, §18). The `bidi` move (MC-12) is a step of its own (§16, step 2a), reviewed by Installer, before `manyui-raster` builds without `std`.
7. **The owner's decision on question 7** (2026-12-28, Temporix decision 0009): Temporix is the reference integration on the S31, described in §11a as information; no MC or TI requirement names it, and MUI-076 still imposes no operating system. Temporix writes its own display, DMA and I2C drivers, with esp-hal 1.3.0 and ESP-IDF's `esp_lcd` as references and witnesses (§9, MC-46, MC-04a reworded); a JC1060F570C-like display model is being built in its emulator, whose goldens the Linux simulator should share (MC-48, question 20, the dump format, open). §2: the backlight on GPIO52. §16, step 4, rewritten. The other questions to the owner stay open.
8. **Frame dumps** (2026-12-28): question 20 answered. The emulator's format (Temporix emulator main `1524459`) is accepted for ManyUI-rs: `frames.jsonl` with one line per vertical sync, and `.rgb565` (raw little-endian, no header), `.png` (for reading only) and `.json` files for each changed frame; the bus order as written, the panel's BGR order not applied. MC-48 refers to it; MC-49: the Linux simulator dumps in it, with the same conversion as the firmware; MC-50: the golden is the SHA-256 of the `.rgb565`, never a timing field; MC-51 (S, proposed to Temporix): a golden candidate is the same hash at two consecutive syncs, same buffer, no underrun, and a `stable` flag is requested. First dump for reference: Temporix tests `4cbe202`.
9. **Golden selection agreed** (2026-12-28): Temporix adopted MC-51's rule as written (emulator main `574140c`): `"stable": true` in `frames.jsonl`, never in a frame's own JSON, and `stable.sha256` at the end of a run, in `sha256sum` format. MC-51 is agreed; MC-52 (S): the Linux simulator writes the same flag and list. In tests main `809f846`, five candidates from the `touch_paint` witness pass `sha256sum -c`, and the torn frames 16, 32 and 38 were rejected.
10. **Measurements from the reference integration** (2026-12-28, Temporix tests evidence series `emu-hmi-manyui-2026-12-28-ae`): `manyui-rs` `9d38ab3` in Temporix's interface task on its emulator (S31 at 320 MHz, user mode). Recorded in §10 as information: decoding a 985-byte document in at most 115,628 cycles, a 7.8 KiB stack, `f64` helpers from the ROM, the image's growth, and the gate's acknowledgements, with `invalidate()` wired but not exercised. MC-55 (S): at least 8 KiB of stack for a task that decodes and draws. MC-53, MC-54: every writable static of the no-`std` crates is listed (today only `GATES`) and a new one is called out to integrators. TI-03, TI-29, TI-29a: an explicit cancel input, sent by a firmware that loses the bus mid-contact instead of a made-up up, proposed to Temporix and awaiting its confirmation; TI-26 tests it.
11. **Touch contract confirmed, TI-29 corrected** (2026-12-28): Temporix confirmed down, move, up, cancel and `now_ms`, with no made-up up (TI-03, TI-29a). Temporix found that a recogniser timer on missing readings cancels a long press held still, since a controller that reports only on change is silent under a still finger; the coordinator chose its option (a): TI-29, no failure timer in the recogniser, the component that sees the failures cancels at the latest after the long-press duration, readings ignored after a cancel until the next up, a shorter outage emitting nothing. Temporix's `BusDown` after 12 failed polls (about 110 ms) noted as information. TI-26 gains three tests. §10: the image sizes in exact `llvm-size` bytes, which include the allocator and the provisional renderer and controller.
12. **Stack against nesting** (2026-12-28, series `emu-hmi-manyui-2026-12-28-ai`): the reference integration measured `decode` at 6,112 bytes plus 424 bytes per JSON level, not per group (§10). MC-55 now sizes the stack for the deepest document accepted, `MAX_JSON_DEPTH` or a lower depth refused by name with `check_depth_within`, instead of a fixed 8 KiB. `MAX_JSON_DEPTH`'s documentation in `manyui-rs` `json-depth` (`d8ea7be`) gives the same figures.
13. **Installer's agreement on MC-55** (2026-12-28): the new rule agreed. The drawing's stack is not added to decoding's: the task covers the larger of the two, since `decode` has returned before the drawing starts. Installer checked the figures' arithmetic, and on x86-64 (default release, and `opt-level=s` with fat LTO) that every leaf in 32 groups (text, drawing, instrument, untrusted, tiles, table, tree) stays below the group line extended to 70 levels, an instrument costing up to about 1.2 KB more than a text (§10).
14. **Leaves in 32 groups on `riscv32imafc`** (2026-12-28, series `emu-hmi-manyui-2026-12-28-ak`): the reference integration measured a text, an instrument and a drawing in 32 groups; each stays below the group line at its own depth, and the 70-level figure, 35,792 bytes for `decode` alone, remains the one to size from (§10).
15. **The owner's decision on question 8** (2026-12-31): trend charts before MUI-056's stage-2 controls; the trends are drafted as MUI-078 (branch `trends`), reviewed by Installer.
16. **The depth bound adopted by the reference integration** (2026-12-31, series `emu-hmi-manyui-2026-12-31-an`): `manyui-rs` `3a34943` pinned, its own scan removed and `MAX_JSON_DEPTH` asserted at 70; the measurements with the bound are recorded in §10. The worst case, 35,824 bytes at 70 levels, matches MC-55's sizing.
