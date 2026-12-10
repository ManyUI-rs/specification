# ManyUI-rs: initial draft

Status: proposal, version 0.1. Requirements below guide the prototype; none imply a completed implementation. `MUST` describes the intended contract, not a feature already delivered.

## Goal and boundaries

ManyUI-rs represents interaction state, user intent and outcomes without requiring a terminal, graphical toolkit, browser, async runtime, operating-system privilege or network. A program supplies its domain logic; an adapter renders a view and translates its own inputs into explicit events. Adapters may have different capabilities and licences. The MIT core MUST NOT depend on Slint, Ratatui or a web toolkit.

```text
 domain / operation backend
            ↕ intent, result, error, progress
       interaction model (MIT)
        ↙      ↓       ↘
      CLI     TUI     GUI / web
```

The CLI must support machine-oriented use independently of an interactive screen. A scripted invocation is not evidence that a human saw or confirmed a visual prompt. GUI and web are planned adapters, not implemented backends.

## Interaction contract

- MUI-001: A view MUST identify its screen and expose text and choices in a form adapters can inspect, with stable identifiers distinct from display labels.
- MUI-002: Events MUST identify the current screen instance and action; screen instance IDs MUST NOT be reused while a stale event can still arrive. Stale events, unknown actions and disabled choices MUST be rejected without advancing state or invoking a backend.
- MUI-003: Adapters MUST distinguish an invalid event from a valid event whose operation subsequently fails. They MUST NOT silently select a substitute for an invalid choice.
- MUI-004: A successful choice produces a domain intent. It MUST NOT itself be represented as successful execution of the operation.
- MUI-005: Result, error and progress are separate concepts. Unknown progress totals and failures MUST be representable without implying success. Concrete encoding and transport remain to be designed.
- MUI-006: Cancellation, interruption and resumption MUST reflect capabilities the backend actually provides. A request to cancel is not confirmation of cancellation. Unknown status MUST NOT be presented as completion.
- MUI-007: A destructive operation requires an explicit confirmation bound to the exact operation and targets. The privileged backend independently validates identity, authorization, freshness and confirmation before writing. A UI decision alone grants no privilege.
- MUI-008: Secrets MUST NOT appear in debug output, logs, command-line arguments or persistence by default. Secret handling and privilege boundaries belong to their dedicated components. The prototype MUST NOT accept secrets.
- MUI-009: Applications MUST be able to provide localized text; each adapter is responsible for accessible presentation and keyboard operation where applicable. A small display MUST NOT silently hide information required to make a destructive decision.
- MUI-010: Adapters MUST make unsupported required interactions explicit rather than pretending to perform them. State and events crossing a process or trust boundary require an independently specified, versioned protocol and backend authentication; an in-process Rust type is not such a protocol.
- MUI-011: A CLI action maps an explicit identifier to the same selection event used by other adapters. Help does not select or execute an action. Invalid arguments and rejected selections are observable errors.
- MUI-012: TUI navigation skips disabled choices and never activates one. When the focused choice does not fit on screen, a size-aware renderer must make it visible; a zero-sized area must be safe.
- MUI-013: A document MAY describe nested groups, text and choices. Widget IDs MUST be non-empty and unique within the document, including across widget kinds; invalid documents MUST be rejected before interaction.
- MUI-014: Adapters MUST observe document order and preserve the relationship between displayed choices and their stable choice IDs. Projecting a document to a choice interaction MUST preserve enabled states, labels and screen-instance identity.
- MUI-015: Selecting text or a group is not an action. A document projection MUST NOT execute a domain operation or infer destructive authorization.
- MUI-016: Read-only fields MUST distinguish a known value from an unknown value and an absent value. Applications provide localized labels for those states; adapters MUST NOT infer missing domain values.
- MUI-017: A displayed check MUST distinguish passed, failed, skipped and pending. A skipped check is not success. Applications provide localized labels for these states.
- MUI-018: The exportable view is for public presentation data only. The product adapter MUST exclude secrets, recovery keys shown once and other sensitive content before constructing it, including from debug, logs and history. This does not replace the source product's own secret handling.
  - Proposed amendment, pending Installer security review (ASK-005, SEC-003) before implementation: a single explicit exception for content that must be shown on screen only, such as a one-time recovery key and its QR code. It is a separate type, never a public node: zeroized on drop, not `Clone`, no `Display`, no serialization, and `Debug` prints only a placeholder; tests MUST prove that `Document` is neither `Clone` nor `Serialize` while it can hold such content and that `Debug` of a whole document does not reveal it. Access is only through an explicitly named, searchable `expose_for_display()`; adopters SHOULD forbid it outside renderer crates, for example with Clippy `disallowed-methods`. Text renderers that return a string MUST refuse such a document. A TUI MUST show it only in a complete, unpaged view, and MUST clear and fully redraw before the next screen, on exit, on panic and on interruption, through a guard rather than the happy path only. QR codes are drawn as half blocks with a two-module quiet zone, light modules as blocks, centred, or replaced by a dimmed public fallback when they do not fit. Acknowledgement stays with the product session. Documented limits: a Linux virtual console has no alternate screen; serial and remote terminals keep their own scrollback; toolkit buffers and terminal cell copies are not zeroized.
- MUI-019: A product's in-memory adapter MUST NOT open another engine session or replace its execution, confirmation, authorization or privilege boundary. Long content requires wrapping and scrolling, preserving visible focus; until supported, an adapter MUST report inability to display required content rather than claiming conformance.
- MUI-020: An experimental Installer screen projection is display-only: it may project every screen kind, but the Installer session MUST remain the only input path, with no mapping from ManyUI events to Installer keys or answers, and focus MUST be derived from the session's current list selection on every frame. It MUST reject lines shown on screen only (such as recovery keys), QR codes, unmasked secret fields, a missing or disabled selection and any data it cannot faithfully represent. Warnings MUST remain distinguishable without colour. A plan, a confirmation phrase or any screen with warnings MUST be shown completely or refused; paging MUST NOT hide its lines. Refusal MUST be a typed result that does not contain screen data; no partial document may be returned. Chrome added by ManyUI MUST stay within the Linux console font. Following the owner's decision of 2026-12-10 that ManyUI-rs renders all Installer installer views, the Installer-specific projection is to move to an Installer-owned crate next to `installer-frontend`, depending only on `manyui-core`; ManyUI-rs keeps generic widgets, renderers and a conformance replay against a pinned installer revision.
- MUI-021: A paged TUI document MUST expose its scroll position and bounds, preserve grapheme clusters when wrapping, and make all public content reachable. When a choice is focused, it MUST stay visible while the remaining content scrolls. A viewport that cannot show the focus or content MUST return an explicit error; scrolling MUST NOT accept or execute a choice.
- MUI-022: A TUI document controller MUST map abstract keys to focus, scroll, activation and cancellation without terminal or toolkit dependencies. Focus keys skip disabled choices; scroll and page keys only change the reported offset, clamped to the last rendered bounds; activation returns the same selection event as other adapters and executes nothing. Cancellation and interruption are distinct outcomes that select no choice and leave the decision to the application. A terminal key decoder MUST ignore key releases and unmapped keys, and MUST NOT treat printable characters as activation, cancellation or focus movement. Because virtual and serial consoles may not deliver Page Up/Down, Home or End, a decoder SHOULD offer printable fallbacks limited to scrolling.
- MUI-023: A console text profile MUST transliterate all drawn text to the Linux console font: typographic single quotes and primes to `'`, double quotes to `"`, U+2010 to U+2015 and U+2212 to `-`, U+2026 to `...`, no-break and thin spaces to a space, and any other character from U+0100 upward to `?`. Only the block characters of an on-screen QR code are exempt. Selection MUST be readable without colour (a `> ` marker and reverse video); disabled choices are dim; warnings are bold as well as coloured. Application colour tokens are mapped to the nearest of the 16 VGA console colours; colour MUST NOT be the only cue. Footer content such as an input field, refused-answer feedback and key hints MUST remain visible while the body scrolls.


## First vertical slice

The reference interaction lists two labelled read-only choices, one enabled and one disabled. It exposes a stable screen and choice identifier. A valid enabled choice produces an intent; invalid, stale or disabled choices leave state unchanged. A frontend cannot execute the intent by itself.

This slice exercises the shared model and two renderers without disks, credentials, privilege, network, authorization or durable state. The target CLI and TUI implementations should be tested independently against the same behavior; the TUI can initially expose a pure rendering function before an interactive runner exists.

The next slice adds a minimal declarative widget tree: groups contain ordered children, text contributes no action, and choices retain the existing selection semantics. The CLI and TUI project the same document. Styling, reactive state, layout engines, mouse routing and general forms remain outside this slice.

A read-only information projection adds labelled fields and check statuses. A consumer owns the mapping from its own typed models, locales and optional data; the model here is not a versioned KmsConsole or Installer protocol. In particular, no recovery key or other secret may be copied into an exportable document.

## Prospective integration

KmsConsole local commands and Manager API operations have different transports, credentials and authorization. Integrating either requires a product-owned adapter and stable domain contracts; the current local CLI draft is not assumed to be stable. Installer owns its installation protocol and backend: ManyUI-rs MUST NOT replace their safety decisions. No adopter integration is claimed by this draft.
