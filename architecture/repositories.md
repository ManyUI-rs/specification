# Proposed repository layout

Status: planning for the ManyUI-rs umbrella, not an accepted migration of ConsoleHub. This follows the multi-repository preference expressed by the owner on 2026-12-07 and the [convergence analysis](consolehub-convergence.md). Responsibilities and ownership remain subject to coordination with KmsConsole, DesktopApp, ClusterConsole and the Installer coordinator.

## Existing repositories

| Repository | Role | Status |
|---|---|---|
| `specification` | Requirements, schemas, compatibility, conformance and roadmap. | Existing; MIT. |
| `manyui-rs` | Generic MIT widget and interaction toolkit, independent of application sessions and privileged operations. | Existing prototype; currently also contains experimental CLI and TUI renderers and a standalone Installer projection demo. |

## Repositories prepared for the ConsoleHub-shaped work

These repositories were created and initialized with documentation and licences on 2026-12-07. Their creation does not authorize moving code, retiring ConsoleHub, changing existing pins, or claiming the listed features are implemented. The exact division of code remains to be reviewed before extraction.

| Repository | Intended responsibility | Licence | Planned coordination |
|---|---|---|---|
| `core` | Product-independent local UI protocol, session, screen state, message catalogues and engine link. May consume the generic toolkit; no product engine, socket peer policy or auth decision may be delegated to a renderer. | MIT | KmsConsole and Installer coordinator. |
| `tui` | Terminal frontend: keyboard, VT/serial, 80 × 24 and rendering, using `core` and the toolkit as agreed. | MIT | KmsConsole. |
| `gui-slint` | Formerly `gui`. Archived on 2026-12-24; read-only at `c6f3072` for existing pins. No new dependency (MUI-054). | GPL-3.0-only. | None. |
| `gui-desktop` | Permissive desktop backend `manyui-desktop`: a desktop window drawing with `manyui-raster` (MUI-053). Created on 2026-12-24. | MIT | DesktopApp and DiskMap. |
| `manyui-raster` | The graphical renderer `manyui-raster`, moved out of `manyui-rs` for KMS and desktop. Created on 2026-12-24. | MIT | Installer, DesktopApp and DiskMap. |
| `console` | Local-console application and engine, profiles, orchestration, product authority and privileged-helper ports. | MIT | KmsConsole, with ClusterConsole review. |
| `nixos` | Optional service/frontend modules, media integration and VM tests. | MIT | KmsConsole and product owners. |

Their current roots are `core` 1e9b16d, `tui` 21681bf, `gui` (now `gui-slint`) c8c97ec, `console` 0691bdb and `nixos` 560390d. Use the remote pattern `https://github.com/ManyUI-rs/<repository>.git`. Initial development is directly on `main`, as requested for ManyUI-rs; protect and preserve any concurrent work, and do not force-push.

## Later, when a concrete use case is ready

- `cli`: separate CLI adapter or application, if owners decide to extract the prototype and its command contract from `manyui-rs`.
- `web`: graphical browser adapter (MUI-032 to MUI-037). The repository was created empty on 2026-12-12 for the ClusterConsole console's treemaps. It runs in the page with no network access; any remote use needs an explicit transport, authentication and authorization design first, since a browser view is not a trusted backend.
- `webterminal`: console-style browser renderer (MUI-035), created empty on 2026-12-12. It is local to the page, not remote access to a terminal.

Do not create a repository merely to imply a working feature. Additional adapters may stay in `manyui-rs` until their boundaries, owners and release needs justify extraction.

## Dependency and safety direction

```text
Installer / product engines        product authority and helpers
          │                                 ▲
          ▼                                 │
       UI core  ◄──── local console engine ──┘
          │                  │
          ▼                  ▼
  generic ManyUI-rs       NixOS integration
       ▲      ▲
       │      │
      TUI    GUI
```

This is a proposed logical relationship, not a finalized Cargo dependency graph. Applications depend on pinned shared components, never the reverse. Rendering creates no authority: engine and provider validate targets, confirmations, roles and audit. The local console service and its recovery path are application responsibilities; they are not widgets. UI transport and sessions are not to be reimplemented independently in every frontend.

Preserve `installer/1` on the wire and the single engine session. Keep the existing product revisions and their current integrations unchanged until a separately coordinated extraction after 2026-12-10 and Installer UI-010. The ConsoleHub requirement IDs, source revisions, priorities, product cross-references and owner review must be preserved through the migration. See [the full mapping](consolehub-convergence.md).
