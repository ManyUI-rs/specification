# Proposal: converge ConsoleHub and ManyUI-rs

Status: **draft for decision**, not a migration or a replacement notice. Source audited: `ConsoleHub/specification` main `5f6b69eafca4f4075ea110ecfe8760e00f6ab0b6`. This document paraphrases the requirements and proposes destinations; source IDs and their original priorities remain authoritative until explicitly adopted. No ConsoleHub repository or existing product pin is changed by this note.

## Proposed shape

the owner prefers the multi-repository separation used by ConsoleHub. If the projects converge, ManyUI-rs could be the umbrella while retaining separate responsibilities and independently reviewable repositories:

| Repository, proposed name | Responsibility | Licence / status |
|---|---|---|
| `specification` | Shared requirements, profiles, schemas, compatibility, conformance and traceability. | MIT; existing ManyUI-rs repository. |
| `manyui-rs` | Toolkit-independent interaction and widget library, no sockets or privileged operations. | MIT; existing prototype, currently also hosts experimental CLI/TUI crates. |
| `core` | Local UI protocol and session, presentation state, keyboard mapping, catalogues and engine link; may use the toolkit without duplicating it. | MIT; proposed; no dependency on a product. |
| `tui` | Keyboard/serial/VT frontend, terminal and renderer adapter. | MIT; proposed. |
| `gui` | Local KMS/desktop frontend and toolkit-specific adapter. | GPL-3.0-only if using Slint under GPL; proposed, separate from MIT core. |
| `console` | Local console application and engine, profile/provider contracts and application-level orchestration. | MIT; proposed, independent of graphical toolkits. |
| `nixos` | Service and media integration, options and VM tests. | MIT; proposed. |
| `cli`, `web` | Command and browser projections when their distinct use cases and contracts are specified. | Proposed; no implementation or migration claimed. |

The listed `core`, `tui`, `gui`, `console` and `nixos` repositories have now been created and initialized with documentation only. Final ownership and migration remain **open**. Existing `manyui-rs` crates remain where they are until owners agree on extraction, pinning and migration; moving them is not required for this study. Product authority providers and privileged helpers remain outside the toolkit and keep their own access control.

## Requirement traceability: proposed destination

This is a destination table, not a renumbering or a claim that the requirements are implemented. The future adopted requirements must retain a one-to-one mapping for **each** source ID, including priority, source, rationale, tests and cross-references. Until then the IDs below point to ConsoleHub `5f6b69e`.

| ConsoleHub source IDs | Proposed destination and obligations to carry forward |
|---|---|
| ARCH-001, ARCH-002 | Engine/frontend separation; versioned local Unix-socket or stdio protocol, peer credentials. `core` and engine. |
| ARCH-003, ARCH-004, ARCH-005 | Product-independent shared core; Installer user behavior unchanged; dependencies point from products to pinned core. `core`, adapters and integration tests. |
| PROTO-001, PROTO-002, PROTO-003 | Generic framing/hello/questions and errors; product schemas extend it while preserving each wire version and existing Installer lines; reject unknown versions. `specification`, `core`. |
| UI-001, UI-002, UI-003 | Equivalent GUI/TUI choices, keyboard hints, serial/VT and 80 × 24. `tui`, `gui`, conformance tests. |
| UI-004, UI-005, UI-006, UI-007 | Offline KMS/desktop GUI, safe branding/SVG and contrast, accessible non-color cues. `gui`, profile validation. |
| UI-008, UI-009 | QR with readable fallback; light/dark branding. `core` and renderers. |
| I18N-001, I18N-002 | Translation by stable identifiers and parameters, fallback, immediate language/keymap changes and warnings. `core`, renderers. |
| LCON-001, LCON-002, LCON-003 | Local console service without a shell; minimal secret exposure; product-defined profiles and providers. `console`, `nixos`, product adapters. |
| LCON-004, LCON-005, LCON-006 | Local network and product state, hardware verdicts and next-step text/QR. `console`, product providers, renderers. |
| LCON-007, LCON-008 | Network configuration and confirm-or-restore across timeout/restart. `console`, privileged helpers, product configuration. |
| LCON-009, LCON-010, LCON-011 | Local sign-in and limits; device authorization via authority provider; role-bound audit. `console` and provider, never the renderer. |
| LCON-012, LCON-013, LCON-014 | Optional service/frontends; reversible interface selection that leaves a management path; local recovery. `console`, `nixos`, product. |
| LCON-015, LCON-016 | Complete administration including plans/digests, forms, progress and single-use confirmations; optional local passkey flow, product authority and session lifetime. `core`, `console`, providers and UI. |
| LIC-001 | MIT non-GUI repositories and separate GPL Slint GUI under the current choice. Every dependency and distribution must be reviewed. |
| ENG-001, ENG-002 | Architecture, typed errors, unit/contract/integration and VM tests; requirement IDs and attribution in commits, no deployment-specific values. All repositories. |

KmsConsole UI-024 and UI-025 currently refer to LCON-013 and LCON-016; they require explicit, reviewed cross-reference updates if identifiers move. Installer UI-001..009 and I18N-001..004 need explicit reviewed destination references if extraction changes. Installer UI-010 also references the ConsoleHub roadmap and needs a coordinated update; do not silently rewrite any of these in this proposal.

## Security and ownership boundaries

The proposed renderer must not decide authorization or audit. Protocol/session lifecycle, local and remote authority providers, privilege separation, plan-bound confirmations, FIDO2/passkeys, cancellation and recovery stay in their responsible services. Local administration must remain possible without a web UI or exposed network API and without removing the last recovery route. A CLI/GUI mock `about` view proves none of the authenticated or destructive flows.

The previously recorded allocation is KmsConsole for specification, core and TUI; DesktopApp for GUI; ClusterConsole for node actions and authority; and the Installer coordinator for agreeing the extraction. The owners need to agree on any changes. DesktopApp's existing `Installer/gui` branch `desktopapp/ginux-confirmations` at `5c73190` is separate work to preserve. Its requirements include KMS on tty1, keyboard/TUI fallback on tty2, one engine session, safe default selection, full serials, small-window choices, masked entry and recovery data never logged.

## ClusterConsole dependencies to retain

ClusterConsole/specification `bb29c55`, section 35, and its roadmap steps L1–L7 remain authoritative for ClusterConsole. A product-specific requirement is not automatically implemented or moved by renaming the shared project. The following traceability map is a review checklist, not an accepted migration:

| ClusterConsole IDs | Contract to preserve |
|---|---|
| LOCALUI-001 | ClusterConsole supplies profile, state, actions and authority to the shared local console; dependency remains from application to core. |
| LOCALUI-002 | Unauthenticated public state shows enrolment, last accepted heartbeat, phase, machine count, revisions and hardware verdicts; preserve freshness and unknown values; never include join strings, tokens or guest consoles. |
| LOCALUI-003 | Next-step provider for enrolment, approval fingerprint and management address. |
| LOCALUI-004 | Node actions use local PAM and the administrator group, work when clusterd is unreachable, and have no first-start authentication exception for ClusterConsole; workloads and reservations still retain their existing protections. |
| LOCALUI-005, LOCALUI-006 | Cluster approval belongs to clusterd: passkey-authorized, single-use, expires, bound to node and action; roles and audit refer to the real user. No long-lived password or token at the node; keep the result in memory only for that action. |
| LOCALUI-007 | Product branding and French/English presentation. |
| LOCALUI-008, LOCALUI-009 | No local console installation on infrastructure nodes or macOS; module defaults off with independent frontends, while its installer may propose enabling it by default. |
| LOCALUI-010 | Interface choices and authenticated recovery remain reversible; closing the web UI closes browser routes/sessions while preserving agent, provider and cluster APIs. |
| LOCALUI-011 | TUI and GUI eventually cover full cluster administration with the same principal, roles, plans, digests, approval and audit as the web. |
| LOCALUI-012 | Optional USB/NFC security-key sign-in requires the authority’s challenge and validation, user presence and verification, in-memory session and expiry/removal/frontend-switch termination. A synced browser passkey is not automatically a local hardware key. |

When web approval is unavailable, the locally qualified hardware-key path and recovery behavior must be evaluated before claiming full parity. Network rollback, safe SVG, 80 × 24 and secret-free logs continue to apply. Deferred system updates are a separate design (`ClusterConsole/clusterconsole-docs/src/operations/node-updates.md`): a UI state model neither implements privileged execution nor overrides NODE-035 protections or reservations.

## Possible migration sequence

1. Confirm with the owner, KmsConsole, DesktopApp, ClusterConsole and the Installer coordinator whether to converge and who owns each repository. Inventory current branches, worktrees, stashes, open changes and source requirements again at that point.
2. If approved, import and adapt the source requirements into the new authoritative specification in reviewable commits citing `5f6b69e`; build the complete per-ID table and keep existing requirement priorities and cross-project references traceable. Address repository names and any licences explicitly.
3. After 2026-12-10 and after Installer UI-010 is ready, coordinate extraction with the existing owners. Preserve `installer/1` byte-level behavior and one pinned revision for `installer-protocol` and `installer-frontend`; update the Installer and KmsConsole references in their own reviewed changes. Keep previously delivered product pins intact.
4. Prove wire and frontend compatibility with conformance, secret-redaction, serial/80 × 24, GUI/KMS, keyboard, locale, accessibility and offline tests, plus full installation and first boot in a disposable VM. Real hardware and other platforms require their own qualification.
5. Implement and qualify the separate console, product authority providers, local administration and recovery in phases. Do not equate a view-rendering prototype with those capabilities.
6. Only after an explicit replacement decision and reviewed traceability, mark the old specification as replaced. Delete no ConsoleHub repository without the owner's explicit authorization.

At the 2026-12-07 review, the KmsConsole owner also identified uncommitted CIWORK local-command and Nix integration changes, as well as local product pins, to preserve in the future inventory. The reported Manager unit tests do not establish ManyUI integration or VM qualification. Recheck their state with their owner before any migration.
