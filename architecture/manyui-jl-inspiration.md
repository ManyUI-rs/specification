# Design note: learning from ManyUI.jl

Status: design direction, not a claim that the Rust prototype implements these features. The Julia repositories inspected on 2026-12-07 were ManyUI.jl `97158e208b13cf1d09a4d7717e7205b74279d25a`, ManyUITUI.jl `c6ed176b5565de7f4e6db69b6a6ea23fc15011fb`, and ManyUICLI.jl `268977cf45dea0cb368033ff59887080c403831a`.

## Observations

- ManyUI.jl represents a hierarchy of widgets, events and application actions. Its reactive state distinguishes changes affecting paint, layout and style. Event routing includes capture, target and bubble. These are ideas to evaluate, not an API to copy.
- ManyUITUI.jl separates a backend description from live driver instances and reports capabilities. Its headless driver makes event and rendering behavior testable without a terminal. A web target can require separate sessions: a renderer is not automatically a session manager.
- ManyUICLI.jl's README describes projection from a widget tree, while its current `@project_cli` implementation takes explicit typed action signatures and forwards the resulting action to the model. The useful idea is a command projection of application actions; automatic inference from arbitrary visual widgets is not established by that code.

See the upstream [core](https://github.com/JuliaTryIt/ManyUI.jl), [TUI](https://github.com/JuliaTryIt/ManyUITUI.jl) and [CLI](https://github.com/JuliaTryIt/ManyUICLI.jl). This repository specifies an independent Rust design; no Julia source code is required or incorporated.

## Rust direction

1. A toolkit-independent MIT core owns semantic interaction data: stable screen and widget IDs, hierarchical presentation nodes, semantic actions and input events. It emits intents; applications and their backends own execution and authorization.
2. A target adapter translates between this model and its own capabilities. CLI exposes action identifiers and returns explicit errors; TUI adds focus, navigation and size-aware display. GUI and web require their own adapters and security review. Unsupported required interactions must fail explicitly.
3. A headless test path exercises the same model and renderer contracts without requiring a physical terminal. Tests must cover stale events, unavailable actions, terminal resizing and content visibility as those capabilities land.
4. Reactive invalidation, event propagation, widget libraries and incremental painting are later design candidates. Add them when a concrete use case and tests justify their semantics; do not imply they exist in the first Rust prototype.
5. A CLI has scripting, help, arguments, exit codes and explicit confirmation requirements independent of a screen's visual arrangement. A button label or a hidden widget is not an authorization or a stable command-line contract.

The initial `Screen`/`Choice` prototype is flat and single-shot. It is not yet a hierarchical widget tree, a CLI generator, an interactive TUI, a web UI or a port of ManyUI.jl. Keep these limitations visible until the code and tests demonstrate otherwise.
