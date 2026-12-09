# Roadmap

## Initial prototype

1. MIT interaction core: stable identifiers, read-only view, explicit events and outcomes, no rendering or I/O.
2. A plain CLI renderer and a Ratatui renderer, checked against the same read-only choice scenario; demonstrate rejected stale and disabled choices.
3. Add explicit CLI action selection and TUI focus navigation, both producing the same core event; verify small-terminal focus visibility without a terminal.
4. Evaluate the prototype against one real CLI workflow with its owner; keep domain execution and privilege checks outside the presentation core.

## Follow-up, subject to design and adoption

- Results, structured errors, progress, capabilities and cancellation with backend-specific guarantees.
- Read-only public field and check-state projections for local product adapters; preserve absent/unknown data, outcome distinctions, locale and source ordering without embedding product protocols.
- Prototype wrapped, explicitly paged public documents with a pinned focused choice; map terminal keys through a toolkit-independent controller (MUI-022); validate full-width, serial-console, Linux-console-font and 80 × 24 behavior on real terminals before any Installer frontend adoption. The experimental Installer projection now displays every screen kind while the Installer session keeps all input, confirmation and secret handling; on-screen-only content and QR codes remain refused. Decision of 2026-12-09 (the owner): keep refusing recovery keys and QR codes; an on-screen-only content type, which would amend MUI-018, is deferred until ManyUI-rs is actually adopted as an Installer frontend, and then requires a security review and Installer agreement.
- Prototype an in-memory, fail-closed projection from a narrowly supported subset of `installer-frontend::Screen`; the Installer session and protocol remain authoritative. Coordinate any broader integration with the future ConsoleHub work.
- Localisation, accessibility and full-content visibility tests per adapter.
- Separate adapters for a graphical toolkit and the web; define any network protocol, authentication and CSRF protections before web actions.
- Prototype a small widget tree informed by the ManyUI.jl design note, with CLI/TUI projections; later explore explicit action descriptors and validate reusable forms with more than one real consumer.
- Versioning, compatibility policy, distribution and licence review of all dependencies and optional adapters.

No destructive operation, real installation, hardware qualification or ISO publication is part of the prototype.

## Open decision: relationship to ConsoleHub

ConsoleHub and ManyUI-rs overlap in their screen and renderer models. the owner is considering a single ManyUI-rs umbrella, retaining ConsoleHub’s separation into several repositories. The [convergence proposal](architecture/consolehub-convergence.md) records both the wider responsibilities and the source requirement IDs. This is an open decision, not an accepted migration: product engines, sessions, protocols, authorization and audit remain with their current owners. the owner and the owners are to decide before extraction after 2026-12-10. Until then, experiments are limited to fail-closed in-memory projection; do not modify product pins or wire protocols.
