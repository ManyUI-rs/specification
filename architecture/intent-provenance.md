<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# An agent's intent is never a person's confirmation (MUI-080, draft)

Status: **draft for review, reviewed by Installer** (2026-12-31), who agrees with the design and whose review is folded in (§12). Written with the owner's approval (2026-12-31) after a comparison with TUI-SDK (vercel-labs/tui, Apache-2.0), cited only as prior art. Priority high, small. Not approved, not implemented. Requirements PV-01 to PV-17. Reviewers still to consult: ClusterConsole (`manyui-app`, `web`), DesktopApp, KmsConsole and FileManager, each for the channels of its own host.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

The specification already says this for the CLI: "A scripted invocation is not evidence that a human saw or confirmed a visual prompt." ManyUI now has other ways for an intent to arrive without a person seeing a frame:

- a `manyui-intent/1` intent that any host decodes;
- `manyui-app/1`'s `{"call": "intent"}` between a browser host and an engine;
- the playground's simulated host (MUI-067);
- test harnesses, such as a `TestBackend` or synthetic events in the browser tests;
- later, a remote control or an agent adapter.

MUI-029 and the gate guarantee that a key acts only on a frame that was presented. An intent decoded from JSON has passed through no gate. Nothing yet says that it therefore confirms nothing.

TUI-SDK's agent channel shows the failure to avoid. It injects keys, resolves a target by its label when the action runs, checks no snapshot version, and lets an agent confirm a dialog with Enter unless a hook blocks it. This draft makes the CLI rule general and keeps the wire format unchanged.

The provenance here is that of an intent: which channel delivered it. MUI-043's canonical and untrusted marks are about text, and nothing here changes them.

## 2. Principles

- **PV-01 (M).** Every intent a host receives shall come through a channel, and a channel is of one of two kinds. It is a **person's channel** when a renderer made the intent from a person's input on a frame it drew or presented (MUI-022, MUI-029, `ControllerGate::presented`). It is an **agent channel** otherwise: an automation API, a test harness, a script, a remote control, a simulated host, a future agent adapter, and any channel whose kind the host does not know (fail closed). A test harness that drives a renderer or a controller against a fake or disposable target is exempt from PV-03 and PV-04 for that target: gate and controller tests feed keys and intents by design, and nothing they confirm reaches a real backend.
- **PV-02 (M).** The host or the adapter that opens a channel shall set its kind from the transport it reads, never from the content of an intent. `manyui-intent/1` shall gain no `source`, `actor`, `channel` or similar field, since any sender could forge one, and its decoder shall keep refusing unknown keys.
- **PV-03 (M).** An intent from an agent channel shall never satisfy a MUI-007 confirmation, nor any rule that needs a frame seen by a person. Those rules are the gate's presented frame, MUI-029's drawn focus, MUI-042's confirmation screen and its refusal "from a human actor only", MUI-072's full view, and IA-15's shortcut on the presented frame (MK-03). Such an intent is no evidence that a person saw or confirmed anything.
- **PV-04 (M).** A host shall not turn an agent's intent into a person's. It shall not replay the intent through a renderer's key path, inject keys, pointer events or accessibility actions into a renderer or the gate so that the intent looks presented, or mark it as a person's afterwards. PV-01's exemption for test harnesses against a fake or disposable target applies.

## 3. What an agent channel may do

- **PV-05 (M).** An agent channel may give navigation and non-destructive intents: select, need, sort, filter, page, follow a route, back and forward on routed views, a split, an edit of a public text entry, and the activation of a choice or item, or a command, that the host itself classes as non-destructive.
- **PV-06 (M).** The host shall check every intent from an agent channel exactly as a person's: screen instance, revision, items still present and enabled (MUI-002, MUI-027), with the matching `check_*_intent`. A stale intent is refused, never re-targeted. An agent names choices and items by their stable IDs, never by label (MUI-001, MUI-014).
- **PV-07 (M).** Where the host cannot tell whether an activation, a command or an action is destructive, it shall treat that intent as needing a person and refuse it from an agent channel with an observable error (MUI-003). Choices carry no destructive mark (IF-21). The host shall never queue such an intent for a person to confirm with Enter.
- **PV-08 (M).** An agent channel shall never reach a secret entry: it gives no secret edit and no paste into one (MUI-073, SI-21), and no on-screen content is exposed to it (MUI-018 amendment).
- **PV-09 (M).** When an agent's intent on a screen that a person is using produces a new revision, the screen has changed by something other than the person's key. This covers a select that moves the focus, an edit of an entry, and every other agent intent that gives a revision (`FocusCause::Revision`). The person's next action then needs a frame that shows that revision (MUI-029), and a confirmation stays bound to its targets (MUI-027). In particular, such a revision shall never release an Enter that the person pressed and that a renderer held while the person's own edits were in flight (MUI-048). Today it can release one early: Installer found that `manyui-tui`'s `follow` counts every new revision as the answer to an edit in flight (§11). A host that checks revisions refuses that Enter as stale, and the person's key press is lost. A host that does not check revisions could act on a value the person has not seen.

## 4. The host's own authorisation

- **PV-10 (M).** A host that wants an agent to perform a destructive action shall use an explicit authorisation of its own, separate from ManyUI and outside its documents and intents. An example is the product's API with the agent's own credential, scope and audit (MUI-038, MUI-039). This is a host rule. ManyUI cannot check it, and it shall offer no flag, intent, document mark or gate option that lets an agent channel confirm.
- **PV-11 (M).** The privileged backend's independent checks stay as MUI-007 states them. A UI channel, of either kind, grants no privilege.

## 5. Adapters and documentation

- **PV-12 (M).** The host shall set the kind from its input, as PV-02 says. Line mode reading a terminal is a person's channel. Line mode reading a pipe, the CLI's arguments, and standard input whenever it is not a terminal are agent channels (the CLI rule). For example, a product CLI that reads its answers from standard input shall refuse a destructive confirmation that comes from a pipe. A documented non-interactive answers file, which the operator names explicitly, is the explicit authorisation of PV-10.
- **PV-13 (M).** The specification's CLI sentence shall be generalised to every channel (MUI-080). `manyui-gate`'s documentation shall say that an intent which did not come through `handle` on a presented frame has no presented frame, and `manyui-app`'s that `{"call": "intent"}` carries no channel and that the host knows its own.

## 6. Tests

- **PV-14 (M).** `manyui-json` shall test that a `manyui-intent/1` holding `source`, `actor` or `channel` is refused, for every intent type. Installer, by reading only, found that `manyui-intent/1` already refuses unknown members at each of its three levels, so the test should pass as the code stands.
- **PV-15 (S).** `manyui-app`'s demo engine should test a destructive action whose confirmation intent, delivered by the host as from an agent channel, is refused with an error, and whose same intent from the component is accepted.

## 7. Won't, this time

- **PV-16 (W).** Detecting automation at the input level. Keys typed into a pty by a script or a multiplexer, input that browser automation drives through the platform, and an accessibility client's actions all look like a person's to a renderer. Keeping an agent away from the person's terminal, window or browser session is the deployment's job.
- **PV-17 (W).** An agent adapter (question 1), signed intents, and a ManyUI permission that lets an agent confirm.

## 8. Alternatives considered

- **A. The kind comes from the channel (this draft).** The host already knows which transport it reads, and nothing on the wire can be forged.
- **B. A `source` field in `manyui-intent/1`.** Rejected: the sender sets it, so an untrusted sender sets it to "person".
- **C. Signed intents.** Not chosen. They need keys and a protocol, which MUI-010 keeps separate, and the product's API already authenticates its caller.
- **D. Allow by default, with hooks (TUI-SDK, prior art).** Rejected. A missing hook confirms, a label can name another item by the time the action runs, and without a version a stale target is acted on.

## 9. Order

1. This draft, reviewed by Installer (2026-12-31) and ClusterConsole, then the owner.
2. MUI-080 in the specification, the documentation of `manyui-gate` and `manyui-app` (PV-13), and the JSON test (PV-14).
3. Each host states its channels and enforces PV-07 and PV-10: Installer (its session and line frontend), ClusterConsole (the browser component and the engine), FileManager, DesktopApp and KmsConsole.
4. Later, a separate draft for an agent adapter (question 1), with this one as its prerequisite.

## 10. Open questions

1. **The owner.** Should there be a later agent adapter? It would publish the public `manyui-document/1`, accept only revalidated `manyui-intent/1` (PV-06), inject no keys, resolve no target by label, and be bound to a session named explicitly, never "the latest". *Recommendation:* a separate, later draft, after this one is approved and once a first consumer asks. Every intent it gives is an agent's (PV-03). Installer has no objection; open for the owner.
2. **ClusterConsole.** Should `manyui-app` carry the channel's kind in its Rust API, as an argument the host sets beside the intent, so that an engine can apply PV-07 itself? *Recommendation:* yes, in a later step, as a required argument with no default, so that no host becomes fail-open by omission. Never inside the intent (PV-02). Installer has no objection; open for ClusterConsole.
3. **ClusterConsole.** Should `web` and `webterminal` ignore DOM events whose `isTrusted` is false, which page scripts make? *Recommendation:* a should, after the browser tests move from `dispatchEvent` to trusted input. Until then, PV-16 applies. Installer has no objection; open for ClusterConsole.
4. ~~**Installer.** Is standard input that is not a terminal an agent channel by itself in line mode (PV-12)?~~ Answered by Installer (2026-12-31): yes. A product CLI that reads its answers from standard input refuses destructive confirmations from a pipe, and a documented non-interactive answers file is the explicit authorisation of PV-10 (PV-12).

## 11. References

- [Specification](../specification.md): the CLI sentence under "Goal and boundaries"; MUI-001, MUI-002, MUI-003, MUI-007, MUI-010, MUI-014, MUI-018, MUI-022, MUI-027, MUI-029, MUI-038, MUI-039, MUI-042, MUI-043, MUI-067, MUI-072, MUI-073.
- [Initial focus](initial-focus.md): IF-20, IF-21. [Modified keys and row menus](modified-keys-menu.md): MK-03. [Desktop adopter](desktop-adopter.md): IA-15. [Secret input](secret-input.md): SI-21. MUI-079, pasted text never acts (draft, branch `paste-guard`).
- Related, with its own ticket: Installer found that `manyui-tui`'s `follow` counts every new revision as the answer to an edit in flight, so an unrelated revision, such as a clock or an agent's intent, releases a held Enter early. MUI-048 ([text entry](text-entry.md) §4, "Other revisions while edits are unanswered") describes this case. A host that applies edits in order and checks revisions refuses that Enter as stale, and the person's key press is lost. Only a host that does not check revisions could act on a value the person has not seen. An explicit count of answered edits is still worth doing, as a comfort fix rather than a safety fix. (PV-09)
- Code: `manyui-rs` main `3a34943`, `manyui-tui` `input.rs` (`follow`, `edits_in_flight`, `held`), `manyui-gate` (`ControllerGate::handle`, `presented`, `FocusCause`), `manyui-json` `schema/manyui-intent-1.schema.json`, `manyui-app` `src/json.rs`.
- Prior art: TUI-SDK (vercel-labs/tui, Apache-2.0), compared on 2026-12-31. Nothing is taken from it.

## 12. Review history

1. **Draft** (2026-12-31): PV-01 to PV-17, written with the owner's approval.
2. **Installer's review** (2026-12-31): Installer agrees with the design.
   - PV-01 and PV-04: test harnesses that drive a renderer or controller against a fake or disposable target are exempt.
   - PV-12: the host sets the kind from its input. Line mode reading a pipe is an agent channel, with the example of a product CLI and its answers file.
   - PV-09: covers edits and every agent intent that gives a revision, and cites the held-Enter bug in `follow`.
   - PV-14: `manyui-intent/1` already refuses unknown members at its three levels, by reading.
   - Question 4 answered yes. No objection to questions 1 to 3, which stay open for the owner and ClusterConsole.
3. **Installer's correction** (2026-12-31): Installer withdrew two claims about the held-Enter bug in `follow`: that it submits the form without the typed value, and that the contract does not cover the case. PV-09's citation and §11's reference now match: an agent intent's revision can release a person's held Enter early, a host that checks revisions refuses it as stale and the key press is lost, and only a host that does not check revisions could act on a value the person has not seen. PV-09's rule stays.
