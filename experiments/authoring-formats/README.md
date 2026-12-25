# YAML and TOON authoring experiment

Status: research fixtures, not a ManyUI DSL specification or product screen.
The three public synthetic examples model disk selection, plan and confirmation,
inspired by the Installer conformance session `online-success.jsonl` and the
ManyUI Installer adapter golden screens. They contain no real disk data,
secrets or QR. They are simplified examples, not exact Installer projections.

Each pair is handwritten as YAML 1.2 and TOON 4.4; both describe the same
`manyui-document/1` structure. The wrapper's `fit: whole` is an experiment in
authoring metadata: it is **not part of `manyui-document/1`**, is not passed
to the existing engine and does not prove that a renderer displays a full
plan. The product remains responsible for complete-view and confirmation
semantics. No interpolation, i18n or RTL support is implemented here.

`compare.test.mjs` parses the pairs, checks their structural equality and
passes each document to the existing WebAssembly ManyUI validation engine.
It also tests duplicate YAML keys, a truncated TOON list and refusal of a
private slot. This does not execute Installer or test rendering. The fixed
JavaScript parsers are experiment-only; no product dependency or pin changes.

For a reproducible test in an isolated directory, supply `engine.mjs` copied
from `web/js/engine.js` and `manyui_web.wasm` from a known web build, install
the package dependencies with npm, then run `npm test`. Record the WASM hash:
this experiment does not build it. Do not copy real data or secrets into it.

YAML offers familiar nested authoring and comments; this trial rejects
duplicate keys and disables alias expansion. TOON declares list lengths and
offers compact tables when objects share a shape, but the mixed widget lists
here remain verbose. Both represent the same data; byte counts are not LLM
token counts, and neither format alone implements localization or security.
Compare editing experience, diagnostics, implementations and conformance
before choosing a supported authoring syntax.

## First result (2026-12-15)

On the build machine, Node 26 ran five tests successfully after installing the two pinned
parsers (`yaml` 2.9.1, ISC; `@toon-format/toon` 4.4.0, MIT). Parsing and
validation then ran without network access. The pre-existing WASM SHA-256 was
`c966b03252dfb045cddf370b6bd0fc724b60f3d1ab5e0f8f0b080918c7db5aa6`;
`engine.mjs` copied from web commit `f330e38615700303e023ced126c83ad6f86d4e08`
had SHA-256 `a0aa403c533acbb74bceb3ec538827f40d6a9e3054b1c0701863affc4b636c10`.
The WASM was not rebuilt or independently tied to that commit in this trial.

| Fixture | YAML bytes | TOON bytes |
| --- | ---: | ---: |
| Disk | 535 | 538 |
| Plan | 617 | 620 |
| Confirmation | 556 | 559 |

These are only the sizes of these handwritten files. They do not measure
tokenization, performance, author effort or other screen shapes. The three
TOON widget lists are heterogeneous and therefore use list notation rather
than a uniform table. Both parsers rejected the malformed examples in the
test; error quality has not been evaluated with authors.

Rust candidates to assess separately include [`yaml_serde`](https://docs.rs/yaml_serde/)
and [`toon-format`](https://github.com/toon-format/toon-rust). No Rust parser
was compiled or tested here. Versions and supported TOON specifications must
be pinned and checked against the JavaScript parser with common conformance
fixtures; they must not be assumed equivalent. Current `manyui-document/1`
JSON remains the supported web boundary until separately changed.

## Uniform widget table (2026-12-15)

The `*-table.yaml` and `*-table.toon` pairs use the same experimental
authoring structure: each row contains `type`, `id`, `text`, and `enabled`.
`table.mjs` transforms it to the existing typed `manyui-document/1` widgets:
`text` and `warning` require `enabled: null`; `choice` requires a boolean.
Extra or missing fields, unknown types and incompatible values are refused.
The engine then validates the result, including duplicate IDs. The table is a
limited authoring prototype, not a change to the typed model. Beyond its one
root group it does not handle nesting, trees, tables, localization, private
content or expressions.

On the build machine, seven tests passed: each table pair decodes identically, compiles
to the same document as the original example and is accepted by the existing
WASM engine; negative tests reject bad rows, duplicate IDs and private slots.
This checks model equivalence, not rendering or the `fit` requirement.

The following measurements count the complete handwritten files, including
their wrappers and final newlines. Tokens use `gpt-tokenizer` 4.1.2 with
`cl100k_base`; another tokenizer may give different results. `measure.mjs`
reproduces the counts. The original and uniform representations have different
authoring wrappers, while the two uniform columns contain exactly the same
data. They compile to the same output documents.

| Fixture | YAML uniform bytes / tokens | TOON uniform bytes / tokens | Token reduction |
| --- | ---: | ---: | ---: |
| Disk | 445 / 131 | 353 / 102 | 22.1% |
| Plan | 539 / 166 | 369 / 111 | 33.1% |
| Confirmation | 472 / 138 | 341 / 96 | 30.4% |

For reference, the original heterogeneous YAML files used 147, 172 and 149
tokens respectively; original TOON used 149, 174 and 151. This small, chosen
sample is not evidence that every screen or every model benefits. Review the
complexity of heterogeneous and nested widgets, translation, semantics and
diagnostics before deciding whether to adopt a table-based syntax.

## Limited Rust / JavaScript comparison (2026-12-15)

An isolated probe pins `toon-format` 0.7.0 (default features disabled) and
`serde_json` through `rust-parser/Cargo.lock`. After fetching the dependencies,
it was built on the build machine with `cargo build --locked --offline`; five differential
tests then ran offline against `@toon-format/toon` 4.4.0. The three synthetic
tables decoded to equal values and both parsers refused one truncated table.

The literal `9007199254740993` demonstrated a divergence: the Rust output
preserved that exact decimal integer, while JavaScript returned a `number`
whose exact integer value was `9007199254740992`. The Rust output was checked
as text before any JavaScript JSON parse. This is a blocker for treating
arbitrary installer `u64` values as ordinary numbers across the two runtimes.
It does not establish a numeric policy or authorize changing any protocol.

To reproduce after installing the locked npm and Cargo dependencies, build
`rust-parser` with `cargo build --locked --offline`, then run
`TOON_RUST_BIN=<absolute path to manyui-toon-parser-probe> node --test cross-runtime.test.mjs`.
The probe accepts synthetic input only and must not be used for secrets. Its
five cases do not establish parser conformance, Rust MSRV, WASM compatibility,
performance, i18n or product safety.

## Expanded synthetic corpus (2026-12-15)

`expanded-corpus.mjs` deterministically generates FR/EN plan, confirmation
and progress views and English inventory tables with 0, 1, 100 and 1,000
rows. The plans use two synthetic roles, serials `000123` and
`9007199254740993`, and tagged decimal-string sizes. These documents are
handcrafted from the general screen shapes, not exact Installer projections,
catalogue output, or a proposed protocol. Their `fit` and `bindings` metadata
remain outside the ManyUI document; no renderer or engine action consumes
them. The test checks preservation of the bindings but does not establish a
binding system or prove that a displayed target matches an engine target.

Twelve tests on the build machine passed offline using the pre-existing Rust and WASM
probes: YAML, TOON JavaScript and TOON Rust round-trip each generated wrapper;
the existing ManyUI WASM engine accepts each contained document; serial and
role strings survive; and a separate experimental JavaScript canonical-u64
function accepts `0`, 2^53−1, 2^53, 2^53+1 and 2^64−1 while rejecting
noncanonical forms and overflow. This function is not connected to any product.

`expanded-measure.mjs` records full generated wrapper sizes and `cl100k_base`
tokens for compact JSON, YAML and TOON; results are in
`expanded-measurements.csv`. For the 1,000-row nested inventory: JSON compact
is 53,081 bytes / 15,075 tokens, YAML is 81,083 / 21,085, and TOON is 60,055 /
19,080. TOON saves tokens against YAML but uses about 26.6% more than compact
JSON on this particular structure. The encoder's output and the small corpus
do not establish a general ranking; this is not a CPU, memory, ISO or runtime
measurement. No KMS/TUI rendering, actual localization, RTL, private data,
complete-view behavior or installation was tested.

After installing the locked npm dependencies and building `rust-parser` as
above, run `TOON_RUST_BIN=<absolute path> node --test expanded.test.mjs` and
`node expanded-measure.mjs` with the known `engine.mjs` and WASM. The corpus
and probes must be used only with synthetic public data.

## Typed u64 experiment (2026-12-15)

The experiment now validates the explicit wrapper `{type: "u64", decimal:
"…"}` independently in JavaScript and in the Rust probe. The accepted value
is a canonical ASCII decimal string in `0..=2^64−1`; neither implementation
converts it through a floating-point number. Other fields, including serials,
remain opaque strings: `000123` is preserved, not treated as a number.

Twenty offline tests passed on the build machine across the existing corpus, cross-runtime
decoder tests and `u64.test.mjs`. They exercise zero, 2^53−1, 2^53, 2^53+1,
u64 maximum and overflow, plus empty strings, whitespace, signs, decimals,
exponents, Unicode digits, leading zeroes, missing or extra fields and
non-string values. Typed sizes in the synthetic corpus are checked by both
implementations. This is a deliberately small experiment, not a fully shared
parser, an adopted schema, a protocol migration, or a proof that every Rust
and JavaScript decoder is equivalent.

## Public projections from Installer: comparison harness

`projection.test.mjs` accepts a directory of public synthetic JSON exports
through `PROJECTION_FIXTURES`. Each file is expected to contain exactly
`name`, `locale`, `requires_full_view`, `focused_choice` and `document`;
the last is an encoded `manyui-document/1`. It compares YAML and TOON round
trips, checks the JavaScript and Rust TOON decoders and asks the existing
WASM engine to validate each document. `projection-measure.mjs` reports the
sizes and `cl100k_base` token counts of compact JSON, YAML and TOON.

The harness requires `TOON_RUST_BIN`, the local experiment's `engine.mjs`
and WASM, and the locked npm dependencies described above. It must only read
synthetic public data. It does not construct an Installer `Session`, decide
whether the export actually represents one, validate complete visibility,
perform rendering or authorize actions.

Eight exports, not published in this repository (they come from the private installer), were provided under `examples/installer-0471832/`, so the tests that read them cannot run here: two-disk
plans, choice and phrase confirmations, and progress in FR/EN. The Installer
agent generated these from hand-built, schema-validated synthetic engine
events passed to a real Session and `project_window` at installer
`0471832deceaeba67d01e8326f405b867783c124`, with ManyUI core/JSON
`8052f3ab2196a3b7f9aea3a7850adbc3eac57747` and protocol schemas from
Installer/specification `ed932c6a9e053c3d26114472c74eb0c414617ef7`.
These are not a replay of a full engine conversation; the confirmation text
is synthetic and partly English even in FR. No real secret or QR is present.
Installer checked both synthetic roles/serials and negative omission/inversion
cases; `requires_full_view` and `focused_choice` are metadata, not proof of
display. The standalone exporter and hashes are at
`Installer/experiments/public-projections-0471832` in the shared workspace.

The comparison now requires exactly the eight named JSON files, verifies each
SHA-256 against the repository manifest and checks the manifest's own pinned
SHA-256. The eight checked-in fixtures passed this check and the complete
comparison on the build machine. Four negative tests also passed for a missing, added or
modified JSON file and a modified manifest, using temporary copies of public
fixtures. Hashes establish fixture identity, not provenance or correctness of
the underlying synthetic events.

On the build machine the eight files passed YAML/TOON JavaScript/Rust structural
round-trip checks and validation of their documents by the pre-existing WASM
engine. `projection-measurements.csv` records the generated encodings. For
example, a French two-disk plan uses 324 tokens as compact JSON, 381 as YAML
and 361 as TOON; a French phrase confirmation uses 267, 308 and 252. Counts
use `cl100k_base` and include the whole export envelope, not execution cost.
The WASM was not rebuilt in this test and was not proven to use the exporter's
core revision. Neither this result nor equal documents proves full rendering,
input behavior, security or protocol compatibility.

After installing the locked npm dependencies and building `rust-parser` as
above, set `PROJECTION_FIXTURES` to the absolute path of
`examples/installer-0471832`, set `TOON_RUST_BIN` to the probe binary, and run
`node --test projection.test.mjs` and `node projection-measure.mjs` with the
known `engine.mjs` and WASM.

## Parser robustness observations (2026-12-15)

`robustness.test.mjs` compares the pinned JavaScript TOON decoder in strict
mode and the existing Rust 0.7.0 decoder on a small public corpus. Both
round-tripped nested values, punctuation, escaped newlines, accented French,
Arabic and Hebrew text, and numeric-looking strings including the opaque
serial `000123`. Both rejected the four tested malformed inputs: a duplicate
key, a truncated table, an unterminated string and a table with excess rows.
The test now asserts these four rejection outcomes as regression checks.
Invalid UTF-8 was rejected
by a fatal JavaScript `TextDecoder` at the byte boundary and by the Rust
probe's UTF-8 input reader; this is not a test of passing bytes directly to
the JavaScript TOON parser.

Six tests passed offline on the build machine using existing binaries and cached
dependencies, one CPU, without VM or DRM/VT access. Run with
`TOON_RUST_BIN=<absolute path> node --test robustness.test.mjs` after the
setup above. These examples do not test nesting or input size limits, bidi
display, locale behavior, rendering or full-view enforcement. They do not
override the previously observed JavaScript rounding of an unquoted 2^53+1.
They are not sufficient to qualify TOON for installer protocols or to migrate
the products.

## Experimental public table compilation boundary

`compilePublicTable(bytes, validateDocument)` in `author-compiler.mjs` accepts
only UTF-8 byte arrays containing the existing `table-experiment1` subset.
It checks a 65,536-byte source limit, 256 rows and 4,096 UTF-8 bytes per
selected text field; the latter two checks occur after parsing. It strictly
decodes TOON, compiles through `compileTable`, and requires the injected,
synchronous ManyUI document validator to return `true`. Failure is reported
with a fixed message that does not contain authoring data. The caller must
supply a trustworthy validator. The compiler does not access storage or
network and does not perform product actions.

On the build machine, nine offline Node tests passed for this compiler and the cross-runtime
robustness cases, using the existing WASM and Rust probes. Tests cover UTF-8,
duplicate keys and IDs, malformed tables, unknown fields and versions, slot
refusal, numeric data in a text field, configured upper-bound failures and
validator failure. The WASM provenance caveat above still applies. These
limits are experimental and do not yet bound parser depth, execution time or
memory; selected exact limit boundaries also need dedicated tests.

The subset supports only one group and text, warning and choice rows. It does
not implement arbitrary documents, u64 bindings, nested groups, localization,
private views, intent, or renderer behavior. `fit: whole` is returned as
metadata and is not enforced. No secret, device authorization or installer
protocol is covered; this is not a production-ready compiler or migration.
Run `TOON_RUST_BIN=<probe> node --test --test-concurrency=1
author-compiler.test.mjs robustness.test.mjs` with the setup above.
