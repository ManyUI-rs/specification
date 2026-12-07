# Roadmap

## Initial prototype

1. MIT interaction core: stable identifiers, read-only view, explicit events and outcomes, no rendering or I/O.
2. A plain CLI renderer and a Ratatui renderer, checked against the same read-only choice scenario; demonstrate rejected stale and disabled choices.
3. Add explicit CLI action selection and TUI focus navigation, both producing the same core event; verify small-terminal focus visibility without a terminal.
4. Evaluate the prototype against one real CLI workflow with its owner; keep domain execution and privilege checks outside the presentation core.

## Follow-up, subject to design and adoption

- Results, structured errors, progress, capabilities and cancellation with backend-specific guarantees.
- Read-only public field and check-state projections for local product adapters; preserve absent/unknown data, outcome distinctions, locale and source ordering without embedding product protocols.
- Support wrapped and scrollable long text without losing keyboard focus before an Installer frontend can adopt the display model.
- Prototype an in-memory, fail-closed projection from a narrowly supported subset of `installer-frontend::Screen`; the Installer session and protocol remain authoritative. Coordinate any broader integration with the future ConsoleHub work.
- Localisation, accessibility and full-content visibility tests per adapter.
- Separate adapters for a graphical toolkit and the web; define any network protocol, authentication and CSRF protections before web actions.
- Prototype a small widget tree informed by the ManyUI.jl design note, with CLI/TUI projections; later explore explicit action descriptors and validate reusable forms with more than one real consumer.
- Versioning, compatibility policy, distribution and licence review of all dependencies and optional adapters.

No destructive operation, real installation, hardware qualification or ISO publication is part of the prototype.

## Open decision: relationship to ConsoleHub

ConsoleHub and ManyUI-rs overlap in their screen and renderer models. One proposed boundary is ManyUI-rs as an MIT component and rendering layer under the ConsoleHub front end; ConsoleHub would remain responsible for its protocol, sessions, authentication and audit. The products keep their own engines and authorization. This is a proposal, not an accepted dependency or migration. the owner and KmsConsole are to decide the boundary when the ConsoleHub extraction is coordinated after 2026-12-10. Until then, the experiment is limited to fail-closed in-memory projection; do not modify product pins or wire protocols.
