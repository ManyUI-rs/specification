# A private notice on KMS: the recovery key and its QR code

Status: **approved by Installer** on 2026-12-19, with its review and DesktopApp's test points folded in; not implemented. Asked for by Installer after the owner's decision of 2026-12-19: the KMS interface shows the LUKS recovery key itself (Installer UI-013, ASK-005). Requirement: MUI-050. Until it is implemented and qualified, nothing changes: `manyui-raster` and `manyui-cells` refuse any `Slot` (`DrawError::OnScreenOnly`), and Installer's KMS interface refuses the screen.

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
- **On the return from another console:**
  - before the acknowledgement, the GUI redraws the notice from the `PrivateView` it holds. The engine does not resend it, and a new acknowledgement is not asked for, since none was given yet;
  - after the acknowledgement, the `PrivateView` is gone and the GUI draws the current public screen. The key can never come back: no stale buffer is ever presented, because both buffers were wiped when the console was left.
- **If the GUI is killed** (`kill -9`) while the notice is up, none of its wipes run. The kernel and the medium then carry the guarantee (see `manyui-kms`, items 7 and 8):
  - the Session does not resurrect the notice in the TUI, which gets `session.busy` or a new session, per Installer's spec;
  - tty1 after `tty-recover` shows no part of the key.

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
- **Layout without the shaper, for the slots only.** `swash`'s `ShapeContext` keeps the characters it shaped in reusable buffers that are never zeroized, so the text of `OnScreen` slots is not shaped. The public parts of the page are shaped as usual, even though they are painted into the `PrivateFrame`: the title, the explanation and the button, French text with accents. The slot text:
  - is limited to a fixed set: ASCII letters, digits, `-` and space;
  - each character maps to one glyph through the font's charmap, advanced by its horizontal metrics, without kerning;
  - lines break at spaces only;
  - the glyph IDs and positions are kept in `Zeroizing` buffers sized before they are filled;
  - any other character refuses the frame (`DrawError::PrivateText`), and the refusal fails closed (see below).
- **The glyph cache** holds coverage masks keyed by weight, glyph ID and size: renderings of the font, not of the text. The cache is shared, and it never records order or position. `draw_private` renders the whole private alphabet (ASCII letters, digits, `-` and space, bold, at the heading size) before the first slot, so that what the cache holds does not depend on the key, not even on its set of characters (Installer's review, 2026-12-19).
- **Whole or not at all.** A private page that would scroll is refused (`DrawError::TooSmall`): the key and its QR code are never shown in part (Installer's review: the notice requires the full view).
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
3. **A console loss** (VT release, master lost) during a private screen wipes at once, in the console owner's release, under the card's lock and before master is dropped: both dumb buffers are overwritten, then a full mode set puts one of them, now blank, on the CRTC, confirmed when it returns. Overwriting the front first is safe: it shows black. Any failure quarantines the display and fails the release (`Unknown`, item 4). After that wipe the platform draws and presents nothing until the host calls `leave_private()`, and never redraws the private screen: the host wipes its `PrivateFrame` on the loss event and decides what to show on the return (before the acknowledgement, the notice again from its `PrivateView`).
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
   - **Who does it.** The platform does it, not `manyui-raster`, which stays free of `unsafe` and system calls. This is a deviation from the first text, agreed with Installer on 2026-12-19.
   - **What the frame gives.** `PrivateFrame::memory()` gives the frame's whole 4 KiB pages: an address and a length, both multiples of 4096. The frame's pixels start on a page boundary, inside an allocation one page larger, so these pages belong to the frame alone. An `madvise` or `mlock` on them never touches another allocation, even under a zeroing allocator that packs small blocks.
   - **What the platform SHALL do.** Before the first private draw, the platform (`manyui-kms`, or the host through it) SHALL apply `mlock`, `MADV_DONTFORK` and `MADV_DONTDUMP` to exactly that range, and fail closed if any call fails.
   - **At the end.** After the frame's last wipe, the platform SHALL undo the flags before the frame's memory goes back to the allocator: `munlock`, then `MADV_DOFORK` and `MADV_DODUMP`. Otherwise the freed pages, still locked and excluded from forks, would be reused by other allocations. A frame kept for the whole process is undone at exit.
   - **How it is tested.** `manyui-kms`'s test checks that the range is `Locked` in `/proc/self/smaps` and that its `VmFlags` include `dd` and `dc`, and that the flags are gone after the frame is released.
   - **The memlock limit.** The GUI runs unprivileged, and systemd's default `LimitMEMLOCK` is 8 MiB, less than one 1920×1080 XRGB8888 frame (about 8.3 MB). The medium (Installer/nixos) SHALL set `LimitMEMLOCK=` on the GUI's service whenever `gui.kms.enable` is on, to at least one frame of the largest display it supports, width × height × 4 rounded up to whole pages (8K: about 133 MB). A limit too low fails closed at the first private draw: `mlock` gives `ENOMEM` (`io::ErrorKind::OutOfMemory`), which the GUI reports as the category "memlock limit". A VM test at 1024×768 does not exercise this limit; a 1080p run does.
   - **No swap.** The dumb buffers of shmem-backed drivers (virtio-gpu, i915) are swappable, and `mlock` covers only the `PrivateFrame`. The medium SHALL have no swap, zram included, whenever `gui.kms.enable` is on, and SHALL assert it at build time. Swap can still be turned on after boot (a root shell, a disk layout that runs `swapon`), so the platform also checks at the private draw: `Display::enter_private()` reads `/proc/swaps` and fails closed ("swap active") if any device is listed (Installer, 2026-12-19).
7. **Before dropping master,** at a console loss and at exit, the GUI has presented a blank frame and wiped both buffers (item 2). This also holds at a normal exit with no private screen, so that the next DRM client (fbcon, another program) never receives a buffer or a scanout that held the key.
8. **When the process dies without running its wipes** (`kill -9`, a crash):
   - the kernel releases master and frees the dumb buffers;
   - the medium (Installer/nixos) SHALL boot with `init_on_free=1` whenever `gui.kms.enable` is on (Installer, 2026-12-19: the boot cost is acceptable on an installer medium), so that freed system-memory pages, the dumb buffers of shmem-backed drivers (virtio-gpu, simpledrm, i915 on shared memory) included, are zeroed before reuse;
   - the next DRM client, `tty-recover` and fbcon, then draws over the scanout.
   - Dumb buffers in video memory (amdgpu, nouveau on VRAM) are not covered by `init_on_free`. Whether their driver clears a new allocation is a point of each driver's qualification; a driver that does not is not qualified.

## The inventory

| Copy | Owner | Overwritten | How |
|---|---|---|---|
| protocol line buffer, `Question`, `Screen` lines and `Qr`, transient copies of the protocol decode (`serde_json::Value`) | Installer (Session, frontend) | after the acknowledgement, on cancel, at session end and exit; transient copies when freed | `Zeroizing` and drop zeroize, the zeroing allocator for transient copies (Installer's kms-input.md §8, checked by the VM memory scan) |
| `PrivateView` (`OnScreen` text and matrix) | the host | the same | `Zeroizing` in `manyui-core` |
| private layout: glyph IDs and positions | `manyui-raster` | at the end of each draw | `Zeroizing`, sized before filling |
| `PrivateFrame` | `manyui-raster`, held by the host | on leave, on console loss, at drop | `zeroize` of the whole allocation; `mlock`, `MADV_DONTFORK`/`DONTDUMP` on its whole pages, applied by the platform from `memory()` (item 6) |
| two dumb buffers | `manyui-kms` | on leave, on console loss, at teardown | blank flip, then `zeroize` of the mapping (on loss: `zeroize` of both, then a blank mode set); never swapped, since the medium has no swap (item 6) |
| the same pages after a `kill -9` | the kernel | when freed | `init_on_free=1` (system memory); per-driver qualification (video memory) |
| display-path copies (shadow buffers, firmware framebuffer, virtio host resource) | the driver | by the blank flip | per driver, recorded in qualification. On virtio-gpu, zeroing a buffer that is not scanned out changes guest memory only: its host resource keeps the last pixels flushed to it until that buffer is flushed or flipped again. `leave_private()` shows the blank on each buffer in turn; on a loss, only the buffer set blank is flushed. That is host memory, outside this threat model |
| glyph cache | `manyui-raster` | never needed | font renderings only, no order |
| stack temporaries, registers, CPU caches | — | not guaranteed | a stated limit, as in Installer's SEC-005 history |
| GPU-side copies of a driver that renders | — | not guaranteed | qualification lists the drivers allowed |

## Fail closed

When the notice cannot be shown whole, the GUI shows no part of the key. This covers:

- a refused frame (`PrivateText`, `TooSmall`, `ViewMismatch`);
- an `Unknown` outcome;
- a driver not on the qualified list.

What follows is Installer's (kms-input.md), not ManyUI's, and needs no new `Labels` field:
- the GUI sends `cancel`;
- it shows a public screen projected by `installer-frontend` in the session's language. In French: « La clé de récupération ne peut pas s'afficher sur cet écran. L'installation est arrêtée et ce disque ne démarrera pas. Recommencez l'installation avec l'interface texte : Ctrl+Alt+F2. »;
- after the result, it ends its session, so that the TUI can start a new one.

The cells and the TUI are never a fallback for the notice itself: they refuse slots too.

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

**VM test** (Installer/nixos, `installerKmsInstall`, run by DesktopApp on the build machine). With DesktopApp's points of 2026-12-19:

1. **The key shown is the key enrolled.** The engine generates the key, and no product hook seeds it. So the test:
   - reads it from the screen: decodes the QR in a `screendump` (zbar), and checks it against the OCR of the printed text;
   - opens the LUKS recovery slot with it (`cryptsetup open --test-passphrase`, the key on stdin, never in argv);
   - uses it, once proved, as the marker of every scan below.
2. **After the acknowledgement**, nothing holds it:
   - a `screendump` shows neither the QR nor the text, also after a forced redraw;
   - `/proc/<pid>/mem` scans of the GUI, the engine and the TUI if running find neither the key nor its modhex groups;
   - `/dev/vcs1`…`12` and `/dev/vcsa*` do not hold it;
   - the journal, dmesg, `session.log`, and files under `/run`, `/tmp`, `/var` and `/etc` (DesktopApp's SEC-003 sweep) do not hold it;
   - the softsynth has not spoken it: the GUI never speaks it (speech of the key stays with the TUI, if the person chose it, UI-012);
   - `/run/installer/keys/luks.key` is gone, already before the notice (Installer 7a60d92).
3. **Ctrl+Alt+F2 and back while the notice is up:**
   - on tty2, a `screendump` and `/dev/vcs2` show no key;
   - the `EVIOCGRAB` probe is free while away and `EBUSY` once back;
   - the memory scan made while away finds the key only in the `PrivateView` and in Installer's Session copies, and never in a dumb-buffer mapping or the `PrivateFrame`;
   - on return, the notice is redrawn from the GUI's `PrivateView` with no new acknowledgement asked for;
   - after the acknowledgement, a second round trip shows the public screen, never the notice.
4. **`kill -9` of the GUI while the notice is up.** No `leave_private()` runs, so the guarantees are the kernel's: the DRM fd closes, its framebuffers are removed and the CRTC is restored, and `init_on_free` zeroes the freed pages. Then Installer/nixos's `tty-recover` restores the console, and the test checks that:
   - QEMU's `screendump`, taken after the restart, and `/dev/vcs1` show no key;
   - the engine's step failed: the session ended without the acknowledgement (RUN-004);
   - the TUI gets `session.busy` or a new session, never the notice.
5. **The next DRM client:** after the GUI ends, by a normal exit and by `kill -9`, a second DRM client starts, and its first frame and a new dumb buffer hold no key.

**Hardware.** A VM test is necessary, not sufficient (UI-013). Each driver used on hardware is qualified by a review of its scanout copies, and listed. First: virtio-gpu (every VM test) and i915 (DesktopApp's Dell OptiPlex 9020, Haswell). KmsConsole names its real-hardware drivers (ClusterConsole, the build machine and ENZ candidates). Every other driver fails closed.

**Feature.** The private frame is behind a `private` feature of `manyui-raster`, off by default; `installer-gui` enables it (Installer, 2026-12-19).

## Open

- KmsConsole's real-hardware drivers, beyond virtio-gpu and i915.
- Whether a `private` feature in `manyui-kms` should match the one in `manyui-raster`.
