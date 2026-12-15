# Cross-product review: TOON authoring and installer migration

Status: investigation in progress, not an accepted migration. the owner asked
ManyUI, Installer, DesktopApp, KmsConsole and ClusterConsole to evaluate the hypothesis
and, if verified, move the installers to TOON. Product owners' findings and
cross-runtime tests are required before deciding what can migrate.

## What is actually measured

The seven JavaScript/WASM tests at `ed9e710` compare three simplified public
Installer-inspired screens. They validate equivalent documents and selected
malformed cases, not the full product flows. For those three chosen fixtures,
uniform TOON tables use fewer `cl100k_base` tokens than equivalent uniform
YAML (22.1–33.1%). This does not measure product startup, ISO size, RAM, actual
editing, lossless large integers, cross-language interoperability, RTL,
rendering, private views or any install.

## Different boundaries to assess

| Boundary | Current contract / evidence | What a migration would require |
| --- | --- | --- |
| Public UI source / test fixtures | Experimental `*-table.toon`, only text, warnings and choices. | A versioned authoring contract, real representative views, typed bindings after parsing and equivalent validated output. |
| Web renderer's public documents | `manyui-document/1` JSON is specified by MUI-033; `manyui-json` enforces limits and refuses private slots. | Compatibility and versioning for existing hosts; equivalent validation and interaction for old and new representations. |
| Installer engine/frontend protocol | Installer `PROTO-001` specifies `installer/1`, one JSON object per line, with schemas and conformance. | An independently designed, versioned transport migration and full cross-version replay; an authoring-format result alone cannot establish equivalence. |
| Installer profile / media | Installer currently specifies a schema-validated JSON profile (`PROF-001`, `PROF-005`); media are built offline. | An explicit profile-format design, reproducible packaged tools, product and media qualification. |
| Private display and secret input | Public document encoding refuses private slots; `PrivateView` carries display-only values separately. | No secrets in serialized DSL, logs, examples, snapshots or parser diagnostics. Existing engine/session owns authorization and confirmations. |

Check requirement IDs against the current authoritative product specifications
before changing any contract. The proposed public table is intentionally not
a transport format or a private-data channel.

## Shared evaluation

Use the same synthetic semantic cases in Rust and JavaScript with pinned
parsers/specification versions. Include nested structures and heterogeneous
widgets, long FR/EN text, mixed-direction strings, quoting and delimiters,
numeric-looking identifiers, duplicate IDs and keys, truncation, invalid
types, limits and diagnostics. Verify exact integer behavior explicitly:
Installer has `u64` quantities, while the existing ManyUI JSON boundary
restricts integers to the JavaScript safe-integer range. Do not silently round
or conflate absent, null, false and empty values.

Compare decoded typed documents, focus and intents, all visible text, disabled
states and complete-or-refused plans and confirmations. Test every affected
backend and real transport separately; a successful parse is not a displayed
or authorized action. Measure bytes and tokens for named tokenizers as well as
parser size, memory, offline builds and authoring experience; do not infer
ISO or runtime gains from LLM-token measurements.

## Product reviews

DesktopApp reviewed `ed9e710` read-only and supports an optional public fixture
syntax as a first step. It identified the live checklist, synthetic disk
inventory, plan and confirmations as representative, including Ginux's two
roles, full serials, owner, key count and digest. It asks for CI equivalence
against typed public documents, pinned reproducible tooling outside the boot
path, existing FR/EN catalogue, validation of complete visibility or refusal,
surface loss and zero product sends in a demo. Its review did not rerun tests
or qualify a product or medium. KmsConsole human review and subsequent product
qualification remain necessary.

KmsConsole and Installer also recommend an optional public authoring experiment
first. They identify disk inventories, multi-disk plans and confirmations,
hardware state, failure/reconnection and FR/EN as missing representative
cases. Installer's disk sizes and progress counters are `u64`; the JavaScript
and Rust TOON implementations have different documented number handling
outside the JavaScript safe-integer range. A limited differential test on
the build machine confirmed that the literal `9007199254740993` remains exact in Rust
`toon-format` 0.7.0 but becomes `9007199254740992` in JavaScript
`@toon-format/toon` 4.4.0. The Rust output was checked as decimal text before
any JavaScript conversion. A proposed authoring representation
is typed canonical decimal strings, validated without floats; no format or
product policy has yet been adopted or tested for this.

ClusterConsole distinguishes its existing YAML multidocument editor, Rust SDK and
GitOps formats from the ManyUI public document boundary. It reports nested
manifests and multiline cloud-init as representative cases. Flattening the
simple widget table must not be assumed to preserve these structures or YAML
comments and other authoring information. Its existing administrator setup
screen contains a one-time code that must remain out of public documents and
logs. No conversion or product equivalence was demonstrated by the review.

All four reviews support investigating TOON for public authoring but do not
find the present evidence, including the limited differential test, sufficient
for an installer-wide migration. No
installer, product pin, engine, protocol, media or existing private-data
boundary has been changed by this investigation.

The subsequent deterministic expanded corpus adds public synthetic FR/EN
two-disk plans and confirmations, progress and inventory tables of 0, 1, 100
and 1,000 rows. Twelve tests passed on the build machine; see the experiment README for
the exact scope. An additional experiment validates explicitly typed canonical
decimal `u64` strings in both Rust and JavaScript and exercises them on the
synthetic bindings; serials remain opaque. Twenty tests passed across the
corpus, numeric and cross-runtime cases. Neither validator is integrated into
a product or specifies a complete authoring format. For the generated
1,000-row inventory, TOON was smaller than
YAML but larger in bytes and `cl100k_base` tokens than compact JSON. This
narrows the evidence rather than proving a universal format ranking; real
product projections, rendering, session behavior, localization, RTL and
security qualification remain open.

Eight more synthetic exports were produced from schema-validated, manually
constructed events passed through a real Installer Session and projection at
installer `0471832`. They cover two-disk plans, two types of confirmation and
progress in FR/EN. They are not a complete engine replay; some synthetic
confirmation text remains English in FR. Eight JS/Rust TOON and YAML
round-trip checks passed and the contained documents were accepted by the
pre-existing WASM validator. Metadata including full-view requirement and
focus was preserved as data, not enforced in a renderer. Counts vary by
screen: for the FR plan JSON/YAML/TOON uses 324/381/361 `cl100k_base` tokens;
for the FR phrase confirmation 267/308/252. See `projection-measurements.csv`
and README for provenance and limits. These results still do not establish
installation behavior or justify switching the installers or their protocols.
