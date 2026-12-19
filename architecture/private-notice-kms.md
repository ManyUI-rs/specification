# A private notice on KMS: the recovery key and its QR code

Status: **proposal**, 2026-12-19, not reviewed, not implemented. Asked for by Installer after the owner's decision of 2026-12-19: the KMS interface shows the LUKS recovery key itself (Installer UI-013, ASK-005). Requirement: MUI-050. Until it is implemented and qualified, nothing changes: `manyui-raster` and `manyui-cells` refuse any `Slot` (`DrawError::OnScreenOnly`), and Installer's KMS interface refuses the screen.

## Why

On DesktopApp's medium, the recovery key appears in the middle of the installation, after the disks are written. Installer's engine admits one session per connection, sends the notice exactly once (ASK-005), and never resends it, not even to a new connection. So the TUI on the second console cannot take the screen over: "refused on KMS, shown by the TUI" is a dead end. The KMS interface must draw the notice itself.

Installer UI-013 (spec.md, kms-input.md) sets the conditions:

- every copy is inventoried with its owner (process memory, layout and glyph plans, display and scanout buffers);
- every copy is overwritten before it is released, when the screen is left, and at exit;
- nothing is exported to another process: no PRIME, no flink, no external alias, by a verifiable contract;
- any error or unknown outcome fails closed.

This proposal is the ManyUI-rs half: a private canvas in `manyui-raster`, and the buffer discipline in `manyui-kms`. Installer writes the other half in its kms-input.md: the Session's copies, and the projection of the notice into a `PrivateView`.

## Scope

**One kind of private screen:** a notice with private text and optionally its QR code, as projected by `installer-manyui`'s `project_private` today:

- the text becomes `OnScreen::text` slots (`line-N`);
- the QR code becomes an `OnScreen::matrix` slot (`qr`);
- the rest of the document is public: the title, the explanation, the acknowledge button.

Not in scope:

- other private content (join strings, enrolment secrets): each would be qualified on its own;
- typed secrets, which stay masks (MUI-047);
- speech: the key is never read aloud by the GUI. Speech stays with the TUI, as Installer decided.

## The interaction (Installer, 2026-12-19)

- The notice arrives once, as a `question` of kind `notice`, id `luks.recovery`. Its fields are `text` (the key, in modhex groups), `qr` (the string to encode) and `acknowledge` (the button's label).
- The GUI builds the QR matrix itself.
- The GUI keeps the key in its private memory until the acknowledgement, and redraws it from there, for example after a console switch.
- Keys while the notice is up:
  - **Enter** on the acknowledge button only, which is focused by default;
  - **Cancel** (RUN-004), which fails the step;
  - **Ctrl+Alt+Fn**.
  - There is no Back and no timeout.
- The screen is left:
  - on the acknowledgement;
  - on Cancel;
  - when the session ends;
  - at exit;
  - on a console loss, temporarily: it is redrawn on the return.

The `RasterController` already gives this: one enabled choice, focused first; Previous and Next change nothing; Activate selects it; Cancel exits. No new key is needed.

## manyui-raster: a private frame

### API

```rust
/// A private frame: pixels that may show on-screen-only content.
/// Not Clone, not Copy; Debug prints no pixel. Zeroized on wipe and drop.
pub struct PrivateFrame { /* Zeroizing<Vec<u32>>, allocated once at its final size */ }

impl PrivateFrame {
    pub fn new(width: u32, height: u32) -> Result<Self, DrawError>;
    /// Hand the pixels to the platform's private target, and nowhere else.
    pub fn copy_to(&self, target: &mut impl PrivatePixels);
    /// Overwrite every pixel (volatile writes, `zeroize`).
    pub fn wipe(&mut self);
}

/// A target that keeps the pixels' secrecy: implemented by the platform's
/// private display (`manyui-kms`), never by a public surface.
pub trait PrivatePixels { /* write rows into the mapped back buffer */ }

impl GraphicalRenderer {
    /// Draw `view` into `frame`. The gate's document must be `view.document()`.
    pub fn draw_private(
        &mut self,
        gate: &mut ControllerGate,
        view: &PrivateView,
        labels: &Labels<'_>,
        frame: &mut PrivateFrame,
    ) -> Result<FrameToken, DrawError>;
}
```

### Rules

- **The public canvas never holds a private pixel.** `draw_private` paints the whole page, public parts included, into the `PrivateFrame` only:
  - the public canvas, its scratch canvas and the damage lists are untouched;
  - a private frame has no damage: it is copied whole;
  - a test checks that `pixels()` and `damage_into` are unchanged by a private draw.
- **Layout without the shaper.** `swash`'s `ShapeContext` keeps the characters it shaped in reusable buffers that are never zeroized, so private text is not shaped:
  - it is limited to a fixed set: ASCII letters, digits, `-` and space;
  - each character maps to one glyph through the font's charmap, advanced by its horizontal metrics, without kerning;
  - lines break at spaces only;
  - the glyph IDs and positions are kept in `Zeroizing` buffers sized before they are filled;
  - any other character refuses the frame (`DrawError::PrivateText`), and the refusal fails closed (see below).
- **The glyph cache** holds coverage masks keyed by weight, glyph ID and size: renderings of the font, not of the text. The key's alphabet is fixed (modhex), so which glyphs are cached reveals nothing. The cache is shared, and it never records order or position.
- **The QR code** is drawn as squares straight from the module matrix:
  - integer module size, at least 4 px;
  - a quiet zone of 4 modules;
  - dark on white, whatever the scheme, so that phones read it.
  - When it does not fit, the matrix's public `fallback` text is drawn instead, as `manyui-tui` does.
  - No other copy of the matrix is made.
- **Errors** carry categories only, as today.

### Mismatched views

`draw_private` refuses a view whose document is not the gate's document (`DrawError::ViewMismatch`). A public `draw` on a document holding a `Slot` is refused as today (`OnScreenOnly`).

## manyui-kms: the buffer discipline

The KMS platform (`manyui-kms-platform`, branch `kmsconsole/kms-platform`) already allocates two dumb XRGB8888 buffers, maps only the back buffer, and zeroes both at open and at teardown. It has no PRIME or flink code. The changes:

1. **Wipes are real overwrites.**
   - `Buffer::zero` uses `zeroize` (volatile writes) on the mapping, instead of `fill(0)`, which the compiler may drop before an unmap.
   - Every mapping a private frame touched is unmapped after its wipe.
2. **Leaving a private screen**, a new `Display::leave_private()`. It runs in this order:
   1. present a blank frame, and wait for the flip to complete, within a bounded time. This overwrites copies made through the display path: the simpledrm shadow and the firmware framebuffer, and virtio-gpu's host resource;
   2. wipe both dumb buffers;
   3. report `Wiped` or `Unknown`.

   The host then wipes the `PrivateFrame`, drops the `PrivateView`, calls `repaint_all()` on the public renderer, and only then draws the next public frame. Otherwise a partial (damage) copy could leave key pixels in a buffer.
3. **A console loss** (VT release, master lost) during a private screen runs `leave_private()` before the release is acknowledged. The private content stays only in the host's `PrivateView`, and is redrawn on the return.
4. **Unknown outcome.** A flip that does not complete, a failed wipe, or quarantine gives `Unknown`. The host then:
   - overwrites every mapping and the `PrivateFrame` it can still reach;
   - shows nothing more;
   - sends Installer's failure;
   - exits non-zero.

   It never retries on a card in an unknown state.
5. **No export, by a checkable contract.**
   - The platform's public API returns no GEM handle, no dumb-buffer handle and no card file descriptor.
   - It never calls the PRIME or flink ioctls.
   - A test scans the platform's sources and its `drm` dependency's call sites for them.
   - The card is opened `O_CLOEXEC`.
6. **Process hygiene while a private screen exists.** Both the dumb-buffer mappings and the `PrivateFrame` get `MADV_DONTFORK` and `MADV_DONTDUMP`, and the `PrivateFrame` is `mlock`ed. The process is not dumpable (`PR_SET_DUMPABLE` 0) for its whole life. The GUI spawns no process.
7. **The medium** (Installer/nixos) should boot with `init_on_free=1`, so that pages freed by the kernel after the process (dumb buffers included) are zeroed.

## The inventory

| Copy | Owner | Overwritten | How |
|---|---|---|---|
| protocol line buffer, `Question`, `Screen` lines and `Qr` | Installer (Session, frontend) | after the acknowledgement, on cancel, at session end and exit | `Zeroizing` and drop zeroize, `ZeroAlloc` (Installer's kms-input.md) |
| `PrivateView` (`OnScreen` text and matrix) | the host | the same | `Zeroizing` in `manyui-core` |
| private layout: glyph IDs and positions | `manyui-raster` | at the end of each draw | `Zeroizing`, sized before filling |
| `PrivateFrame` | `manyui-raster`, held by the host | on leave, on console loss, at drop | `zeroize`, `mlock`, `MADV_DONTFORK`/`DONTDUMP` |
| two dumb buffers | `manyui-kms` | on leave, on console loss, at teardown | blank flip, then `zeroize` of the mapping |
| display-path copies (shadow buffers, firmware framebuffer, virtio host resource) | the driver | by the blank flip | per driver, recorded in qualification |
| glyph cache | `manyui-raster` | never needed | font renderings only, no order |
| stack temporaries, registers, CPU caches | — | not guaranteed | a stated limit, as in Installer's SEC-005 history |
| GPU-side copies of a driver that renders | — | not guaranteed | qualification lists the drivers allowed |

## Fail closed

When the notice cannot be shown whole, the GUI shows no part of the key. This covers:

- a refused frame (`PrivateText`, `TooSmall`, `ViewMismatch`);
- an `Unknown` outcome;
- a driver not on the qualified list.

The GUI then shows a public screen saying that the recovery key cannot be shown on this display. What happens next is Installer's to specify: the engine never resends the key, so the step can only be cancelled. The cells and the TUI are never a fallback here: they refuse slots too.

## Tests and qualification

**Unit tests**
- A private draw changes neither the public canvas nor the damage.
- `wipe` leaves every pixel zero.
- Private text outside the set is refused.
- The QR is drawn at a whole module size with its quiet zone, and the fallback is drawn when it does not fit.
- Keys: only Activate and Cancel act.

**The leave sequence, with a fake platform**
- The blank flip comes before the wipe, and the wipe before `repaint_all`.
- An `Unknown` stops all drawing.

**No export**
- The source scan for PRIME and flink.
- No handle or fd in the public API (a compile-time check of the exported items).

**VM test** (Installer/nixos, run by DesktopApp on the build machine), with a marker key:
1. Acknowledge, then:
   - QEMU `screendump` shows no marker glyphs;
   - a scan of the GUI process's memory (`/proc/<pid>/mem`, as root, in the test) finds neither the marker string nor its modhex groups;
   - the journal, dmesg, `/run` and `/tmp` hold none of it either.
2. The same after a Ctrl+Alt+F2 and back while the notice is up: the notice is redrawn, and the scan made while away finds no marker in the dumb buffers' mappings.

**Hardware.** A VM test is necessary, not sufficient (UI-013). Each driver used on hardware (i915, amdgpu, simpledrm…) is qualified by a review of its scanout copies, and listed. Others fail closed.

## Open

- The list of drivers to qualify first (DesktopApp's and KmsConsole's hardware).
- Whether `PrivateFrame` should be its own crate feature, off by default, so that products without private screens do not link it.
- Whether `init_on_free=1` costs too much at boot on the slowest target.
- Whether the public screen shown on failure needs a new label in `Labels`.
