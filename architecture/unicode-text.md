<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Unicode text in both directions (MUI-057)

Status: **approved** (the owner, 2026-12-25: "the core must support every kind of character, and right-to-left as well as left-to-right text"). Reviewed by Installer (core) and DesktopApp (raster, desktop); KmsConsole and ClusterConsole are to review stage 4 and the web stage after the fact. Stage 1 (core and JSON) is in `manyui-rs` ebb59d9, stage 2 (`web`) in web 962e063 and stage 3 (TUI and line mode) in `manyui-rs` main; stage 4 in `manyui-raster` main 9a45aa6 (shaping, fallback fonts, the explicit missing-glyph choice) and `gui-desktop` main baa93c7 (language and direction for accessibility), reviewed by KmsConsole and Installer on 2026-12-25; stage 5 is not implemented.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

Today public text is limited in three ways:
- `manyui-core` accepts most characters, but `TextEntry` refuses right-to-left letters (`is_right_to_left`);
- `manyui-cli` and `manyui-tui` refuse a frame holding a control or a bidirectional formatting character, `web` refuses the document (`text.control`), and `manyui-raster` refuses right-to-left text and characters missing from its one font;
- nothing carries a text's direction or language.

So an Arabic or Hebrew vault, a mixed-direction file name, or a name in CJK or with an emoji cannot be shown everywhere. The refusals were a safe default (MUI-043). This requirement replaces them with correct drawing that is still safe.

## 2. Model (`manyui-core`, `manyui-json`)

- **UT-01 (M).** The core shall accept, in every public text field (never in on-screen content, UT-15), every Unicode scalar value of every script: left-to-right and right-to-left letters, Arabic and European numbers, combining marks, wide and emoji characters, and the bidirectional formatting characters (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069).
- **UT-02 (M).** The core shall accept the C0 and C1 controls and U+2028 and U+2029 in public text (never in on-screen content, UT-15). Every renderer shall draw them as the visible escape of `escape_untrusted` (such as `<U+0007>`), and shall never pass them on raw to a terminal, a DOM text node or a shaper.
- **UT-03 (M).** Where a document sets `dir` (`ltr` or `rtl`), the core shall carry it as the screen's base direction. When it is absent, it shall be `ltr`. A document without `dir` shall encode byte-identically.
- **UT-04 (S).** Where a document sets `lang` (a BCP 47 tag), the core shall carry it for shaping, hyphenation and speech. When it is absent, renderers shall use their own default.
- **UT-05 (M).** The direction of each text field shall be found by the first-strong rule of UAX #9 (P2, P3), within the field. When the field has no strong character, it shall take the screen's base direction.
- **UT-06 (M).** `TextEntry` shall accept right-to-left text, and `is_right_to_left` shall no longer refuse it. The caret stays a logical position on a grapheme-cluster boundary, counted in scalar values.

## 3. Isolation and safety

- **UT-10 (M).** Every renderer shall draw each text field as a bidirectional isolate: as if it were wrapped in FSI and PDI (UAX #9 X5c). No character of one field shall reorder another field, a label, a separator, a mark or the renderer's own text.
- **UT-11 (M).** When a field holds unbalanced embeddings, overrides or isolates, the renderer shall close them at the end of the field, as UAX #9 does at the end of an isolate.
- **UT-12 (M).** Untrusted text (MUI-043) shall keep its visible escape of every bidirectional formatting character and control, so that a reviewer sees them.
- **UT-13 (M).** A host shall be able to mark a widget, or a column of a tree or table, as **literal**: a document-level mark by widget ID (and column), like untrusted columns (MUI-046). It is omitted from `manyui-document/1` when absent. Where a text is marked literal, every renderer (cli, tui, web, raster) shall show the bidirectional formatting characters and controls it holds visibly, in the notation of `escape_untrusted`, and shall not apply them. Hosts mark the text that names the object of a destructive or irreversible confirmation (MUI-007, MUI-031), such as a disk's model and serial supplied by the device, so that an override cannot disguise it: within an isolate, an RLO would still reorder the rest of its own field (Installer's review). A renderer never guesses which text is literal.
- **UT-14 (M).** If a renderer cannot draw a grapheme cluster, then by default it shall draw one visible replacement for the whole cluster (so one emoji ZWJ sequence gives one U+FFFD, not three) (U+FFFD, or the console profile's transliteration, MUI-023), and shall never silently drop the character. Where the console profile's transliteration (`console_safe`) already gives one replacement per character for left-to-right text, it keeps doing so in this stage, so that such text draws byte-identically (section 6); right-to-left runs get one placeholder per run (UT-32).
- **UT-14a (M).** Where the host sets the option to refuse instead (`MissingGlyphs::Refuse` in `manyui-raster` and `manyui-tui`), the renderer shall refuse the frame, as MUI-053 allows today. `manyui-cli` writes UTF-8 with no font profile, so it never misses a glyph and has no such option; the terminal draws what it can. On a destructive confirmation, U+FFFD could make two different names look alike, so Installer refuses there and falls back to its text interface. `manyui-raster`'s default, `Refuse` since MUI-053, is removed with stage 4: `GraphicalRenderer::new` takes the choice as an argument and `MissingGlyphs` has no default, so a host chooses where it builds the renderer, and a host built before stage 4 fails to build instead of changing silently (Installer's review; the owner chose this on 2026-12-25 over a silent flip to `Replace`). The documentation recommends `Replace`, as in `manyui-tui`, and `Refuse` where a replaced character could mislead, such as KmsConsole's and Installer's destructive confirmations. `manyui-desktop`'s surface takes the choice explicitly too. A breaking change before the first release, marked as such in the changelogs. The crate also exports the notices of every embedded font, so that a product ships all of them (Installer's review). A refusal names the script of the cluster and its offset in the field, never the text itself, so that a recovery key or a disk name never reaches a log through an error (MUI-010).
- **UT-14b (M).** Where the host sets the option to escape (`MissingGlyphs::Escape` in `manyui-tui`, Installer's request; the owner chose on 2026-12-25 that text the console font cannot draw is shown escaped, never replaced by look-alikes and never refused), the console profile shall write each scalar value its font cannot draw as its visible escape in the notation of `escape_controls`, such as `<U+7167>`: ASCII, always drawable. Scalar values are escaped one by one, never by grapheme cluster, so that a base and its marks stay distinguishable. A right-to-left run is escaped in logical order instead of UT-32's placeholder, and its escapes read left to right, so that nothing is reordered and two different Arabic or Hebrew names never look alike. Widths and cuts are measured on the escaped text, and a cut never falls inside an escape (UT-21). `console_safe`'s transliterations (quotes, dashes, ellipsis, spaces) are kept, since escaping them would spoil ordinary text such as French. They are many to one (‘ ’ ‚ ′ give `'`, “ ” „ ″ give `"`, U+2010 to U+2015 and U+2212 give `-`, U+00A0, U+202F and U+2009 give a space), so two texts that differ only by such characters still look alike: the guarantee holds for the characters the font cannot draw (Installer's review, which accepts this limit: disk models and serials are ASCII, and a difference of a dash or a quote alone is not a realistic collision). A private view keeps UT-15 and refuses. The three choices are thus: `Replace` (`?` and placeholders) for ordinary screens, `Escape` for a confirmation where names must stay distinct and the screen must still be shown (the TUI being the last interface after the KMS one refuses), and `Refuse` where a host has another interface to fall back to. Text in a literal field doubles `<` (UT-13), so a name that contains `<U+7167>` in ASCII never reads as an escape; in public text it does, as it does for a control's escape (UT-02), so names that must stay distinct are marked literal. A breaking change for an exhaustive `match` on `MissingGlyphs`, before the first release.
- **UT-15 (M).** On-screen content (`OnScreen`, `PrivateView`, `render_private_view`, `write_private_view`) shall keep refusing controls and bidirectional formatting characters, as today: MUI-057 applies to public text only. The recovery-key path is ASCII by construction, and anything else there is a bug that must fail closed. In a private view, a character the renderer cannot draw refuses the frame whatever the host chose for public text (UT-14a), and no script placeholder (UT-32) is drawn there: a recovery key with one character replaced would be a wrong key that looks right (Installer's review of stage 3).

## 4. Layout

- **UT-20 (S).** While the base direction is `rtl`, renderers shall mirror the layout: start and end swap (columns aligned `start` go right, tree indentation grows leftwards, a cut marker goes on the left), and so do the order of the footer's choices and the side of key hints. Instruments (MUI-056) stay physical: a horizontal gauge or bar graph keeps filling from left to right, as on a real panel; only their labels follow the text direction.
- **UT-21 (M).** Renderers shall cut text only between grapheme clusters, measured in display columns or pixels, and the cut marker shall stand at the field's logical end.

## 5. Renderers

- **UT-30 `web` (M).** Each text element shall carry `dir="auto"`, or the field's direction, and be isolated (`<bdi>` or `unicode-bidi: isolate`). The root shall carry the document's `dir` and `lang`. The `text.control` refusal is replaced by UT-02 and UT-10.
- **UT-31 `manyui-tui`, `manyui-cli` (M).** They shall reorder each drawn line to visual order with UAX #9 (the `unicode-bidi` crate, MIT or Apache-2.0), because most terminals display in logical order. **(S)** A host option shall leave the ordering to a terminal that applies bidi itself.
- **UT-32 console profile (S).** On the Linux VT, where console fonts hold no Arabic or Hebrew glyphs, the profile shall show each run it cannot draw as one visible placeholder naming its script and length, such as `[Arabic, 12]`, and never as nothing. The length counts grapheme clusters, the characters a reader sees. Hosts keep two such texts distinguishable by text the console can draw, such as a path, a size and a serial.
- **UT-33 `manyui-raster` (M).** It shall, for each field:
  - apply UAX #9 (`unicode-bidi`), for UT-10 and UT-11;
  - split the text into runs by script (`unicode-script`);
  - choose a font for each grapheme cluster by cmap coverage, never for each character, so that a base and its marks stay in one font;
  - shape each run with `harfrust` (MIT, a complete port of HarfBuzz shaping), for every script, Latin included, so that the goldens change once;
  - keep `swash` for hinting and rasterising glyph IDs.

  It shall fall back across embedded Noto Sans Arabic and Hebrew (OFL-1.1, allowed by MUI-054), in two weights: about 0.55 MB raw, 0.24 MB gzipped. Tests shall compare glyph IDs and positions, not only pixels, on a small corpus taken from HarfBuzz's tests: lam-alef, marks, Arabic-Indic digits in an LTR field, and a mixed-direction file name (DesktopApp's review). Shaping Latin with `harfrust` changes every golden once: the release that brings it carries one note for the products, so that their own capture goldens are recorded again with the bump (KmsConsole's review). **(C)** CJK fonts (about 16 MB per weight) and colour emoji, as an optional feature, never on KMS, where the fonts are the embedded, tested ones and there are no system fonts. Before committing to emoji, check that `swash` draws the colour format the pinned font uses (COLRv1 may not be supported).
- **UT-34 `manyui-desktop` (M).** It shall set each node's language (`Node::language`) and each text run's direction in AccessKit. On Linux today (`accesskit_atspi_common` 0.21), only text entries (Text interface, text runs) pass the language on to AT-SPI, and the direction is not exported; speech follows the logical order, which is right for RTL and is also why an override cannot disguise a name in speech. **(S)** Report the missing locale and direction upstream to AccessKit. **(S)** An Orca run with Arabic and Hebrew espeak-ng voices checks automatic language switching.
- **UT-36 access labels (S).** Escaped controls in an accessible name may be spoken in the drawn notation (« <U+202E> »), which serves UT-13. Access labels may use a spoken form instead, the same in every renderer.
- **UT-35 text entry (S).** Left and Right shall move the caret visually within a right-to-left run, as platform text fields do. Home and End shall go to the logical start and end. At a boundary between runs of different directions, where one logical offset has two visual positions, the caret shall be drawn on the side of the run of the character before it. The offset given to accessibility stays logical. **W:** selection, in this stage.

## 6. Order and compatibility

1. **Core and JSON** (UT-01 to UT-06): `dir` and `lang` added, the right-to-left refusal of `TextEntry` removed, controls accepted. This is a minor version change while the crates are 0.x (SemVer).
2. **`web`** (UT-10 to UT-14, UT-30): the browser already applies UAX #9 and shaping, so this is the quickest renderer, and the one an adopter's notes panel needs.
3. **TUI and CLI** (UT-21, UT-31, UT-32), with golden tests in both directions at 80 × 24.
4. **Raster, KMS and desktop** (UT-33, UT-34): shaping and fallback fonts.
5. **Mirroring and visual caret movement** (UT-20, UT-35).

A document whose text is left to right and that holds no control encodes and draws as it does today, byte-identically in `manyui-cli` and `manyui-tui`, and `console_safe` keeps its behaviour for such text. The literal mark (UT-13) and the option to refuse (UT-14a) come with stage 1 and with each renderer's stage.

## 7. Won't (this time)

- **W.** Vertical text.
- **W.** Per-character direction overrides set by the document: direction stays per field and per screen.
