# ManyUI-rs specification

ManyUI-rs explores a small, MIT-licensed Rust core for describing interactions once and presenting them through multiple interfaces. It is inspired by the separation of models and renderers in [ManyUI.jl](https://github.com/JuliaTryIt/ManyUI.jl), not a claim of API or implementation compatibility.

This repository contains a **draft**, not a released protocol or a promise of implementation. See [the specification](specification.md) and [the roadmap](ROADMAP.md). The implementation lives in the separate `manyui-rs` repository.

The [ManyUI.jl design note](architecture/manyui-jl-inspiration.md) records the ideas examined and their intended Rust boundaries.
The [proposed repository layout](architecture/repositories.md) lists the separate components and their responsibilities.

The first example is deliberately read-only. KmsConsole is a prospective adopter; no KmsConsole integration or deployment-specific configuration is part of this repository.
