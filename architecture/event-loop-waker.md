<!--
SPDX-FileCopyrightText: 2026 ManyUI-rs contributors
SPDX-License-Identifier: MIT
-->

# Waking the event loop from a background task (MUI-074, draft)

Status: **draft (approved as a draft by the owner, 2026-12-27)**, asked by FileManager (its request R10), reviewed by FileManager (2026-12-27) and Installer (2026-12-28, text approved). DesktopApp's review (`manyui-desktop`) is pending. Not implemented. Requirements WK-01 to WK-41, with WK-05a, WK-18a, WK-21a and WK-24a. Drafted on 2026-12-27.

Requirements use EARS. Priorities use MoSCoW: **M** must, **S** should, **C** could, **W** won't (this time).

## 1. Why

FileManager, a file manager on `manyui-core`, `manyui-tui` and `manyui-desktop`, does slow work off the loop's thread: listing a large directory, copying files with progress, decoding thumbnails (MUI-071 GV-16). When a task has something new, the host needs the loop to come back to it, so that it can show a new document. Today nothing can make it come back:

- `manyui-desktop`'s `run` waits with `ControlFlow::Wait` and calls the host only for an input, a refused draw or a poll. The only way to see background work is `Application::poll_interval`, a timer that wakes the loop whether or not anything changed, and that adds up to one interval of latency.
- `manyui-tui` has no loop: the host reads crossterm itself, through `KeyboardProtocol::read_event(timeout)` or crossterm's `poll` and `read`. A background task cannot end that wait, so the host polls with a timeout (`pump_station` waits 500 ms).

FileManager polls today: on the desktop, a `poll_interval` of 50 ms whose `poll` drains an `mpsc::Receiver` of replies, then calls its own `tick`; in the terminal, `KeyboardProtocol::read_event(100 ms)`, then the same. The replies come from tokio tasks: directory listings, file operations' state, search updates.

This draft adds a **waker**: a handle that a background task holds and calls, which carries nothing and only makes the loop return to the host.

What already exists, and is reused:

| Need | Already there | Where |
|---|---|---|
| A user event in the desktop loop | `EventLoop::<accesskit_winit::Event>::with_user_event()`, its `EventLoopProxy` given to AccessKit | `manyui-desktop` `window.rs` (`run`, `Handler::user_event`) |
| A loop that sleeps until something happens | `ControlFlow::Wait`, `WaitUntil` only for `poll_interval` | `manyui-desktop` `window.rs` (`about_to_wait`) |
| A wait on the terminal with `poll(2)` | The kitty query's `rustix::event::poll` on the terminal's descriptor, stdin or `/dev/tty` | `manyui-tui` `kitty.rs` (`negotiate`) |
| One filtered read of the terminal | `KeyboardProtocol::read_event`, which drops late kitty answers (MK-15b) | `manyui-tui` `kitty.rs` |
| Keys never queued for a secret | SI-10, SI-14 | [Secret input](secret-input.md) (MUI-073) |
| Progress is not success | MUI-005, MUI-006 | [Specification](../specification.md) |

## 2. Principles: a wake is not an input

A wake is one bit, "look again", sent from any thread. The host's data (the listing, the bytes copied, the decoded image) travels through the host's own channel or lock, never through ManyUI. When the loop returns to the host, the host reads its own state and decides whether to show a new document; ManyUI does nothing else.

- **WK-01 (M).** A wake shall carry no data: no document, revision, screen ID, widget ID, text, key, intent, progress value or host value. `Waker::wake` takes no argument and returns nothing.
- **WK-02 (M).** A wake shall never be an input. No renderer or controller shall deliver it as a key, an `Input`, an `Outcome`, a `RasterOutcome`, a `KeyRoute`, a `DocumentKey` or an intent, or pass it through the presented-frame gate as a person's action. It shall not act on a document, a focus, a selection, a choice, a text entry or a secret entry.
- **WK-03 (M).** When a wake is received, the front end shall only return to the host on the loop's thread (`Application::woken` on the desktop, WK-15; `Waited::Woken` in the TUI, WK-20). The host may then show a document, or nothing. A wake by itself shall not draw, present, invalidate the presented frame, run or drop a queued input, move the focus, scroll, open or close a menu, or change the input method.
- **WK-04 (M).** Wakes shall coalesce. However many wakes are made before the loop returns to the host, the front end shall return to the host at least once, and its pending state shall stay bounded: one flag, and at most one pending event (desktop) or one pending wake on the descriptor (TUI), whatever the number of wakes and wakers.
- **WK-05 (M).** A wake shall never be lost. When a wake is made while the loop runs, the front end shall return to the host at least once after it. To this end `wake` shall set the pending flag with `swap(true, Ordering::AcqRel)`, and send an event or write to the descriptor only when it was `false`; and the loop shall clear it with `swap(false, Ordering::AcqRel)`, after it has taken the pending event or drained the descriptor, and before it calls or returns to the host. A plain `store(false)` can lose a wake: the task, still seeing `true`, does not write, while the loop does not yet see the data the task published before its wake. With both swaps, a wake made before the clear is covered by this return, and the data it follows is visible to the host when it reads its state; a wake made after the clear sees `false` and sends or writes again (Installer's review). In the TUI, a wake that arrives while crossterm holds the start of a split escape sequence waits for the rest of it (WK-21a).
- **WK-05a (M).** When the host calls `wake` on the loop's thread, including during `woken` or `poll` (desktop) or between two waits (TUI), the front end shall return to the host exactly once more, after the current call has returned, coalesced with every other wake pending then. It shall never call the host again from inside the current call, never block or deadlock on the loop's thread, and never return more than once for any number of wakes made before that return. A host whose `tick` leaves work pending (FileManager starts one request per tick) wakes itself this way; one return per wake is all ManyUI adds, so a host that wakes itself on every return keeps its loop busy by its own choice, with input and frames still served between returns (WK-23) (FileManager's review).
- **WK-06 (M).** If the loop has ended (`run` returned or is returning, or the `WakeSource` and every object of the terminal were dropped), then a wake shall do nothing, from any thread, however many times: no panic, no error to the caller, no block, no write to a closed descriptor, and no allocation that grows. `wake` returns nothing, so a task has nothing to check, and a task that outlives the user interface (FileManager's tasks live on a tokio runtime owned by its composition root) may keep its waker and call it safely.
- **WK-07 (M).** A wake shall be safe from any thread, from several at once. It shall run no host code and no ManyUI code beyond the signal: no callback on the waking thread, no access to a `Surface`, a document or a controller. It shall not block beyond a lock held only for the send, and shall not panic, a poisoned lock included.
- **WK-08 (M).** A waker shall not keep the user interface alive. It holds no `Surface`, window, document, controller or terminal, only what it needs to signal, so that holding wakers never stops `run` from returning or the terminal from being restored.

## 3. The waker

```rust
// manyui-core, std only
pub trait WakeTarget: Send + Sync + 'static { fn wake(&self); }
#[derive(Clone)]
pub struct Waker(/* Arc<dyn WakeTarget> */);
impl Waker {
    pub fn new(target: Arc<dyn WakeTarget>) -> Waker;
    pub fn noop() -> Waker;
    pub fn wake(&self);
}
```

- **WK-09 (M).** `manyui-core` shall define `Waker`, which is `Clone`, `Send`, `Sync` and `'static`, with `wake(&self)`, built by a front end from an `Arc<dyn WakeTarget>`. It uses `std` only: no toolkit, no terminal and no async runtime, so that a host's task code that depends on `manyui-core` alone works with every front end. Cloning a waker clones the `Arc` and opens nothing.
- **WK-10 (M).** `Waker`'s `Debug` shall print `Waker` and nothing else. It shall implement no `PartialEq`, `Hash` or serialization: there is nothing in it to compare or to send.
- **WK-11 (M).** `Waker::noop()` shall give a waker that wakes nothing, for headless tests, line mode (WK-29) and hosts that share task code between front ends.
- **WK-12 (S).** The documentation should say that `manyui_core::Waker` is not `std::task::Waker`: it wakes a user interface's loop, not a future. A host on an async runtime calls `wake` from its tasks; ManyUI depends on no runtime.
- **WK-13 (W).** `Waker::is_closed()`, this time: FileManager does not need it, since its tasks live on a runtime its composition root owns and stops. A task stops by the host's own cancellation (MUI-006), and a late wake is harmless (WK-06).

## 4. Desktop

- **WK-14 (M).** `manyui-desktop` shall run its loop with a user event type of its own, `UserEvent`, private to the crate, with `Access(accesskit_winit::Event)` and `Wake`, and `From<accesskit_winit::Event>`, so that `accesskit_winit::Adapter::with_event_loop_proxy` keeps its proxy and accessibility events are handled as today.
- **WK-15 (M).** `Application` shall gain `fn woken(&mut self, surface: &mut Surface) -> Control`, whose default does nothing and returns `Continue`. When the handler receives `UserEvent::Wake`, it shall clear the pending flag (WK-05), call `woken`, then carry out the result as for every other call (`Handler::after`): a document the host showed asks for a frame through the gate, and `Quit` ends the loop. `woken` shall never be called before `start` has returned; a wake made earlier gives one `woken` after it.
- **WK-16 (M).** `Surface::waker() -> Waker` shall give, inside `run`, a waker over the loop's `EventLoopProxy<UserEvent>` and a shared pending flag (an `AtomicBool`): `wake` sets the flag with `swap(true, AcqRel)` and, only if it was clear, sends `UserEvent::Wake` (WK-05); an `EventLoopClosed` is dropped (WK-06). Where a platform's proxy is not `Sync` (`winit` 0.30's Windows proxy is `Send` only), the waker holds it behind a lock (WK-07). On a surface that no loop runs (headless tests), `Surface::waker` shall give a waker that wakes nothing.
- **WK-17 (M).** A wake shall leave the surface as it is (WK-03): no `request_redraw`, no `invalidate`, no `run_queued`, no new AccessKit tree, no change to the input method's allowance (SI-18) or to `KeyFilter`'s state. Assistive technology hears nothing from a wake, only from a frame that the host's `show` led to, published after its present as today.
- **WK-18 (M).** `poll_interval` and `poll` shall stay usable alongside `woken`: a host may use both, as while it migrates. A poll and a wake are independent; neither delays, replaces or cancels the other, and a wake made during `poll` follows WK-05a. In the TUI, `read_event` stays, and `read_event_or_wake` takes the same timeout, so that a host keeps its tick while it migrates. A host that polls only to see background work should then drop the poll, so that the loop sleeps with `ControlFlow::Wait` until something happens.
- **WK-18a (W).** A timer in ManyUI, this time: no timer, deadline or scheduled wake. A timed refresh, such as a date shown as "Today 09:57" that becomes "Yesterday" at midnight, is a host task that sleeps until then and calls `wake` (FileManager's review). `poll_interval` stays what it is today (WK-18).
- **WK-19 (S).** With several windows (MUI-065), a waker should wake the application's loop, not one window: `woken` is called once per batch of wakes, and the host chooses the windows it shows on.

## 5. TUI

`manyui-tui`'s `DocumentController` has no terminal dependency (MUI-022) and keeps none: the wait lives beside `KeyboardProtocol`, under the `crossterm` feature.

```rust
// manyui-tui, feature `crossterm`, Unix
pub struct WakeSource { /* wake pair, signal pair and its registration, pending flag, last returned */ }
impl WakeSource {
    pub fn new() -> io::Result<WakeSource>;
    pub fn waker(&self) -> Waker;
}
pub enum Waited { Event(Event), Woken, TimedOut }
impl KeyboardProtocol {
    // read_event's filter (LateAnswers, next_event) over a source that also polls the wake
    pub fn read_event_or_wake(&mut self, wake: &WakeSource, timeout: Option<Duration>) -> io::Result<Waited>;
}
// only for a host that never called KeyboardProtocol::enter
pub fn read_event_or_wake(wake: &WakeSource, timeout: Option<Duration>) -> io::Result<Waited>;
```

- **WK-20 (M).** `manyui-tui` shall offer, under its `crossterm` feature on Unix, `WakeSource` and `KeyboardProtocol::read_event_or_wake`, beside `KeyboardProtocol::read_event`, which FileManager uses today. A free function `read_event_or_wake` shall exist only for a host that never called `KeyboardProtocol::enter`, so that no query was sent and no late answer can arrive; its documentation shall say that a host that entered the protocol uses the method. The wait shall begin with a `poll(2)` that does not wait, on the terminal's descriptor, the wake descriptor and the signal descriptor (WK-24) together: it checks the terminal's flags (WK-24a) and sees whether a wake or a resize is already pending, and when one is, WK-23 chooses what is returned, a pending wake given its turn being returned with no crossterm call, so that a held key that keeps crossterm's buffer full never hides it. Only then shall the wait ask crossterm whether it holds an event (`event::poll(Duration::ZERO)`), so that an event crossterm has buffered is never left behind a blocked wait (that call itself reads what the terminal has, up to 1,024 bytes, into crossterm's buffer); then wait with one `poll(2)` on the terminal's descriptor (stdin when it is a terminal, else `/dev/tty`, as `negotiate` does), the wake descriptor and the signal descriptor (WK-24) together, with no timeout when `timeout` is `None`. `Waited` is not crossterm's `Event`: `Waited::Woken` cannot be given to `decode_key`, `route_key` or `handle`.
- **WK-21 (M).** `KeyboardProtocol::read_event_or_wake` shall keep `read_event`'s filter of late answers to the kitty query (MK-15b): it shall be built on the same code (`LateAnswers` and `next_event` in `kitty.rs`), with a source that polls the terminal and the wake descriptor, so that there is one filter, not two. A key the filter drops shall never become an `Event` or a `Woken`; the filter's look-ahead after an Escape (20 ms, `LOOKAHEAD`) shall watch the terminal only, so that a wake never cuts an answer in two; and a wake that arrives while the filter drops keys shall be returned once they are dropped. Each call shall take at most one event from crossterm, the one it returns. On a wake it shall take no event from crossterm (no `event::read`): what crossterm has already read into its buffer stays there for the host's next call, in order, and nothing is lost. ManyUI keeps no key of its own, and buffers or queues none (SI-10); crossterm's buffer is crossterm's, as the terminal's is the terminal's (SI-29).
- **WK-21a (M).** The documentation shall state this limit of WK-05: after an incomplete escape sequence, crossterm reads the rest from the terminal's blocking descriptor, so a wake that arrives meanwhile is returned only once the rest of the sequence has arrived. For the same reason, the timeout the host asked for can be exceeded, by as long as the rest of the sequence takes. A terminal sends a sequence in one write, so the wait is short, and the wake is delayed, never lost. Both are documented limits (Installer's approval). A test shall show it: the start of a sequence, then a wake, then the rest; the event, then `Woken` (Installer's review).
- **WK-22 (M).** When the wake descriptor is ready, the wait shall drain it (read until it would block), then clear the pending flag with `swap(false, AcqRel)`, then return `Waited::Woken`, in this order (WK-05).
- **WK-23 (M).** While terminal input and a wake are both ready, the wait shall not return `Woken` twice in a row without returning a ready event between them, and shall return a pending wake within one call after an event, so that neither a held key nor a task that wakes in a loop starves the other. Events already in crossterm's buffer count as ready input, and a pending wake is seen by the first, non-waiting `poll(2)` of WK-20, before crossterm is asked, so the choice holds even while crossterm's buffer stays full (Installer's approval). What the last call returned shall be kept inside `WakeSource`, in a field that only the loop's thread touches (a `Cell`), since both the method and the free function get only `&WakeSource`; `WakeSource` is therefore not `Sync`, and the shareable part is its `Waker` (Installer's review).
- **WK-24 (M).** When the terminal is resized, the wait shall end as for input, without waiting for a key. `manyui-tui` shall have `SIGWINCH` written to a descriptor of its own (WK-25), with `signal-hook`'s pipe registration, and shall not rely on `poll` returning `EINTR`, since with background tasks the signal may be delivered to another thread. When the signal descriptor is ready, the wait shall drain it and return `Waited::Event(Event::Resize(columns, rows))` itself, from `crossterm::terminal::size()`, and not ask crossterm for it: the signal descriptor may be ready before crossterm's own, so that `event::poll(Duration::ZERO)` still says no and the wait would sleep again with the resize lost. crossterm's own `Event::Resize` may follow; a duplicate is harmless, since the host draws again at the same size (Installer's review). If `terminal::size()` fails, its error is returned.
- **WK-24a (M).** If the terminal's descriptor reports `POLLHUP`, `POLLERR` or `POLLNVAL`, then the wait shall return an error (`io::ErrorKind::BrokenPipe`) and make no crossterm call. These flags shall be checked by a `poll(2)` before every crossterm call in the wait, the first one included: with no timeout, a hung-up terminal would make the wait spin, and crossterm's `try_read` loops for ever on a read of 0 bytes. The host then restores what it can and ends, as for any terminal error (Installer's review). Limit, documented: a terminal that goes away between this `poll(2)` and the crossterm call may still block or loop that call; the check reduces the risk without removing it (Installer's approval).
- **WK-25 (M).** `WakeSource::new` shall create two separate descriptor pairs, one for wakes and one for `SIGWINCH`, since one shared pipe cannot tell a resize from a wake: each a `std::os::unix::net::UnixStream::pair()`, set nonblocking, and close-on-exec as `std` creates it, with no `unsafe` and one code path on every Unix (no eventfd), so that a program the host starts (an editor, a viewer) inherits none. `signal-hook` shall be a direct dependency under the `crossterm` feature, 0.3 as crossterm's (0.3.18 already in `Cargo.lock`, MIT OR Apache-2.0), and the signal's registration shall be removed when the `WakeSource` is dropped, before its pair is closed. The wake pair shall be closed when the last of the source and its wakers is dropped, so that a waker never writes to a socket whose reader is gone (no `SIGPIPE`). A write that would block means a wake is already pending, and is dropped (Installer's review).
- **WK-26 (M).** While the host has suspended itself (`SIGTSTP`) or handed the terminal to another program, a wake shall set the pending flag and leave at most one pending write on the wake descriptor (WK-05), so that the next wait sees it and returns `Woken` once. ManyUI shall never read the terminal or take an event from crossterm outside a call to the wait: no reader thread.
- **WK-27 (W).** Platforms without `poll(2)` (Windows), this time: no Windows host asks (Installer's review). If one does, a bounded wait is the way: crossterm's `poll` in slices of at most 50 ms, checking the pending flag between them, never taking an event ahead (WK-21).
- **WK-28 (S).** `manyui-tui`'s example (`pump_station`, or a new one) should run a background thread that wakes the loop, and wait with no timeout instead of 500 ms.

## 6. Line mode, web and other front ends

- **WK-29 (W).** Line mode, this time. `manyui-cli` has no loop: the line front end reads its own input and prints a document when it chooses, and a document printed while the person types a line would cut into it. A line-mode host that shares task code with the TUI gives it `Waker::noop()` (WK-11), and shows the new state at its next prompt. A background task never prints. FileManager has no line-mode front end and needs none (FileManager's review).
- **WK-30 (W).** `web` and `webterminal`, this time. The browser owns the loop: a worker's `postMessage` or a settled promise already reaches the host's handler on the page's thread, which shows a document. They need no waker.
- **WK-31 (C).** `manyui-kms` and `manyui-cells` on KMS could get a `WakeSource` later, as one more descriptor in the KMS host's poll set, under the same rules (WK-01 to WK-08), with KmsConsole's review.

## 7. Private views and secrets

- **WK-32 (M).** A wake shall not change what a private view (MUI-018) withholds or reveals. It shall not draw, clear or end a `PrivateTerminal`, push the kitty mode back (MK-15), or lift the copy refusal (TC-06), and on the desktop it presents no frame. A host that shows a new document on a wake while a private view is shown leaves the private view by the same path as for any other screen change (in the TUI, `PrivateTerminal` finished or dropped, which clears the screen). Since a waker carries nothing (WK-01), no on-screen-only content can travel through it.
- **WK-33 (M).** A wake shall never read, route, drop or release a secret entry's key (SI-09, SI-10, SI-14). On the desktop, `focused_secret`, the routing of the next key and the disallowed input method (SI-18) are unchanged; in the TUI, the wait takes no event from crossterm on a wake (WK-21), so a key typed into a secret stays in crossterm's buffer or in the terminal until the host's next read, and is routed then.
- **WK-34 (S).** A host should show a new revision on a wake only when what the person sees changes, and at a bounded pace (for copy progress, at most about ten revisions a second). While a secret entry has the focus, it should not show a new revision of the same screen only for progress elsewhere: keys wait for the new frame, and a secret's keys are dropped meanwhile (SI-10), so the person would lose characters. FileManager accepts this: it shows a new revision only when its `tick` reports a change, brings progress and search counters down to ten a second or fewer on its side, and accepts that progress stays frozen while a password field (MUI-073) has the focus (FileManager's review).

## 8. Security

- **WK-35 (M).** A wake shall grant nothing. A document the host shows after a wake is checked by `manyui-core` as any document, and every intent after it is checked against the presented frame as today. A wake is not a progress report either: progress, result and error stay what the host's document says (MUI-005).
- **WK-36 (M).** Nothing about a wake shall be logged with content: `Waker`'s `Debug` prints nothing else (WK-10), and `UserEvent::Wake` and `Waited::Woken` carry nothing.
- **WK-37 (M).** A front end's pending state shall stay bounded by WK-04 whatever a task does, so that a task that wakes in a loop costs at most one return per batch and cannot grow a queue. The CPU a host spends on each return is the host's (WK-34).
- **WK-38 (M).** A waker shall stay in its process: it is not a protocol, and it never crosses a process or trust boundary (MUI-010). A helper process (GV-16's thumbnail decoder) reports to the host by the host's own channel, and the host's thread that reads it wakes the loop. The documentation shall say that `wake` is not async-signal-safe on the desktop, and that a signal handler must not call it; `manyui-tui`'s `SIGWINCH` registration (WK-24) is its only signal path.

## 9. Tests

- **WK-39 (M).** `manyui-core` shall have static assertions that `Waker` is `Clone`, `Send` and `Sync` and is not `PartialEq`; a test that its `Debug` is `Waker`; and a test that `Waker::noop()` and a counting `WakeTarget` behave when woken from several threads at once and from the thread that made them (WK-05a, WK-07).
- **WK-40 (M).** `manyui-tui` shall have headless tests, over a socket pair or a pseudo-terminal standing for the terminal (as the kitty query's tests do): a thread that wakes N times (N = 10,000) gives at least one `Woken`, then `TimedOut` on a short timeout, with at most one wake pending on the descriptor; eight threads waking at once give the same; a wake after the source and every reader are gone does not panic and raises no `SIGPIPE`; with several events already in crossterm's buffer (a held key) and a wake pending, the wait alternates, returning the wake within one call (WK-20, WK-23); after `Woken`, every input event is still returned, in order, by the next calls through crossterm (`read_event_or_wake` or `event::read`), never by reading the descriptor directly, since crossterm may already hold the bytes (WK-21); a split sequence delays a wake and does not lose it (WK-21a); a resize ends a wait with no timeout and gives `Event::Resize` even when crossterm has not yet seen the signal (WK-24); a hung-up or closed terminal gives an error at once, with no spin (WK-24a); the descriptors are close-on-exec and the signal is unregistered once the source is dropped (WK-25); a wake made on the loop's thread between two waits gives exactly one `Woken`, then `TimedOut` (WK-05a); and, through `KeyboardProtocol::read_event_or_wake`, a late kitty answer that arrives with a wake pending is still dropped, never returned as keys, while the wake is returned once (WK-21).
- **WK-41 (M).** `manyui-desktop` shall test the waker's coalescing without a display, over a fake sender: N wakes give one send; a wake made while `woken` runs gives one more; a closed loop gives no panic. A surface with a shown document, a queued input and a focused secret shall be unchanged by a `woken` that does nothing: the same frame, queued input, redraw state, accessibility tree and secret routing (WK-17, WK-33). Where a display is available (the a11y VM, or a compositor in CI), a test shall run the loop with a thread that wakes N times, see `woken` called at least once and at most N times, quit, and wake once more after `run` returned. A wake made inside `woken`, and one made inside `poll`, shall each give exactly one more `woken`, however many are made in the call, and none from inside it (WK-05a); with `poll_interval` set, polls and wakes shall both go on (WK-18).

## 10. Alternatives considered

- **A. Polling with a timeout**, as today (`poll_interval` on the desktop, `read_event(500 ms)` in the TUI). Either latency or CPU, and the loop wakes when nothing changed. Kept for work that is periodic by nature (WK-18), and as the bounded wait WK-27 describes, if a Windows host asks.
- **B. A reader thread** that reads crossterm's events into a channel, where wakes join them. Portable and simple, but it reads keys ahead of the screen: a key typed into a secret would sit in a channel, a held copy against SI-10; it would steal input from a program the host hands the terminal to, or after a suspend; and it would race the kitty query, which reads the terminal itself. Rejected (WK-26).
- **C. A wake that carries the host's message** (`UserEvent<T>`, or a channel of host values through ManyUI). It makes `Application` generic, puts host data in ManyUI's queue, and the queue grows with the task. The host already has its own channel. Rejected (WK-01, WK-04).
- **D. A wake as an `Input` variant or an intent.** Hosts match `Input` as what the person did, and the gate checks it against the presented frame; a wake is neither. A wake delivered as a key would also be a key event reported to a host, which MK-01 forbids. Rejected (WK-02).
- **E. `std::task::Waker` and an async front end.** It would bring a runtime or an executor into every front end. A host on a runtime calls `Waker::wake` from its tasks (WK-12).

## 11. Order

Each step on its own branch.

1. **Specification**: this draft, reviewed by FileManager and Installer, then by DesktopApp.
2. **`manyui-core` and `manyui-tui`** (`manyui-rs`, Installer's review): `Waker`, `WakeTarget` and `Waker::noop` (WK-05a, WK-06, WK-09 to WK-12); `WakeSource`, `read_event_or_wake`, the resize path, the terminal checks and the descriptors (WK-20 to WK-26, with WK-21a and WK-24a); the tests of WK-39 and WK-40; the example (WK-28).
3. **`manyui-desktop`** (`gui-desktop`, DesktopApp's review), after a pin bump to the core that has `Waker`: `UserEvent`, `Surface::waker`, `Application::woken`, with `poll` kept beside it (WK-05a, WK-14 to WK-19), and the tests of WK-41. Its work may run beside step 2's TUI part once the core type is merged.
4. **FileManager's pilot**: directory listing and copy progress in the TUI and on the desktop, thumbnail decoding on the desktop (GV-16), each task with its own channel and a waker, and the pace of WK-34. It first keeps its 50 ms poll and 100 ms read beside the waker (WK-18), then drops them.

## 12. Open questions

**Installer (`manyui-core`, `manyui-tui`)**

1. ~~`Waker` and `WakeTarget` in `manyui-core` (WK-09), so that task code is shared across front ends, or a waker type in each front end?~~ Answered by Installer (2026-12-28): in the core, `std` only; the same engine code that reads results can then serve several front ends.
2. ~~In the TUI, one self-pipe or socket pair for both wakes and `SIGWINCH`, or an eventfd for wakes on Linux and a second descriptor for the signal (WK-24, WK-25)? Is a direct `signal-hook` dependency acceptable under the `crossterm` feature?~~ Answered by Installer (2026-12-28): two separate descriptors, since one shared pipe cannot tell a resize from a wake; two nonblocking `UnixStream::pair()`, close-on-exec by `std` and with no `unsafe`, rather than an eventfd, for one code path on every Unix. `signal-hook` 0.3, as crossterm's, as a direct dependency under the `crossterm` feature, the signal unregistered when the `WakeSource` is dropped (WK-25).
3. ~~Windows: the bounded wait of WK-27 (**C**), or nothing until a Windows host asks (**W**)?~~ Answered by Installer (2026-12-28): **W** until someone asks; there is no Windows host (WK-27).
4. ~~Is the fairness rule of WK-23 (alternate while both are ready) right for a held key? Does any of your own loops want the wait, or does Installer keep its loop unchanged?~~ Answered by Installer (2026-12-28): alternating is right with a held key; the last returned value lives inside `WakeSource`, since the free function gets only `&WakeSource` (WK-23). Installer's TUI keeps its own loop for now: a 100 ms wait, crossterm read directly, never `KeyboardProtocol::enter`. If it changes, it will use the free function with a timeout, since its activity indicator ticks four times a second.

**FileManager**

5. ~~Is a wake that carries nothing (WK-01) enough, with your listing, progress and thumbnails in your own channels?~~ Answered by FileManager (2026-12-27): yes. Its `tick` may leave requests pending, starting one per tick, so it must be able to wake itself from the loop's thread, during `woken` or `poll` included: WK-05a, exactly one more return, coalesced.
6. ~~Do you need `Waker::is_closed()` (WK-13, **C**) to stop tasks once the window or terminal is gone, or do you cancel them yourself?~~ Answered by FileManager (2026-12-27): not needed; its tasks live on a tokio runtime owned by its composition root. WK-13 becomes **W**, and WK-06 says more strongly that a wake after the user interface has ended does nothing and never panics.
7. ~~Can you keep the pace of WK-34 (about ten revisions a second for progress, none while the Connect screen's password has the focus)?~~ Answered by FileManager (2026-12-27): yes. It shows a revision only when `tick` reports a change, brings progress and search counters to ten a second or fewer, and accepts frozen progress while a password field has the focus (WK-34).
8. ~~Your line mode: does it need a waker, or is `Waker::noop()` and the next prompt (WK-29, **W**) enough?~~ Answered by FileManager (2026-12-27): no waker; it has no line-mode front end. WK-29 stays **W**.

**DesktopApp (`manyui-desktop`)**

9. `Surface::waker()` (WK-16), or a waker handed to the application once before `start` (`Application::set_waker`)? And is `woken` the right name for WK-15's method?
10. A pending `AtomicBool` with at most one `UserEvent::Wake` in `winit`'s queue, sharing the proxy with AccessKit's events (WK-14, WK-16): any ordering issue with accessibility actions, or with a wake while the window is hidden, minimised or not yet resumed?
11. With several windows (MUI-065), one `woken` per loop (WK-19, **S**), or one per window?

## 13. References

- [Specification](../specification.md): MUI-005, MUI-006, MUI-008, MUI-010, MUI-018, MUI-022.
- [Secret input](secret-input.md) (MUI-073): SI-09, SI-10, SI-14, SI-18.
- [Modified keys and row menus](modified-keys-menu.md) (MUI-068): MK-01, MK-15, MK-15b, TC-06.
- Code (FileManager's review): `manyui-tui` `kitty.rs`, `KeyboardProtocol::read_event`, `LateAnswers`, `next_event` and `LOOKAHEAD`.
- [Row icons, thumbnails and grid views](icons-grid-views.md) (MUI-071): GV-16.
- [Desktop adopter](desktop-adopter.md): MUI-065 (multiple windows).
- Code: `gui-desktop` `manyui-desktop` `window.rs` (`run`, `Handler::user_event`, `about_to_wait`, `Application::poll_interval`); `manyui-rs` `manyui-tui` `kitty.rs` (`KeyboardProtocol::read_event`, `negotiate`) and `examples/pump_station.rs`; `winit` 0.30 `EventLoopProxy::send_event` and `EventLoopClosed`.

## 14. Review history

1. **Draft** (2026-12-27): WK-01 to WK-41, for FileManager's request R10, approved as a draft by the owner.
2. **FileManager's review** (2026-12-27), questions 5 to 8 answered. FileManager polls today (50 ms `poll_interval` on the desktop, `read_event(100 ms)` in the terminal, both draining an `mpsc` of tokio tasks' replies, §1). WK-05a: a wake from the loop's thread, during `woken` or `poll` included, gives exactly one more return, coalesced. WK-06 strengthened, and `is_closed` dropped (WK-13 now **W**). WK-18 becomes **M**: `poll` stays usable beside `woken` while a host migrates. WK-18a (**W**): no timer in ManyUI; a timed refresh is a host task that sleeps and wakes. WK-20 and WK-21: the wait is `KeyboardProtocol`'s, on the same late-answer filter as `read_event` (MK-15b), and the free function only for a host that never entered the protocol. WK-29 and WK-34 record its answers; WK-39 to WK-41 gain the tests. Installer's and DesktopApp's reviews are pending.
3. **Installer's review** (2026-12-28), agreed in principle, questions 1 to 4 answered, with five corrections before implementation. WK-05: the flag is set and cleared with `swap(…, AcqRel)`, since a plain `store(false)` can lose a wake. WK-20, WK-21, WK-33 and WK-40: `event::poll(Duration::ZERO)` already reads the terminal into crossterm's buffer, so on a wake ManyUI takes no event from crossterm, and nothing is lost; the test re-reads through crossterm. WK-24: on `SIGWINCH` the wait returns `Event::Resize` itself from `terminal::size()`, since crossterm may not have seen the signal yet; a duplicate is harmless. WK-24a (new): a hung-up, failed or invalid terminal descriptor gives an error before any crossterm call, never a spin. WK-21a (new): a wake during a split escape sequence waits for its end, a documented and tested limit. Answers: `Waker` in the core (WK-09); two `UnixStream::pair()` and a direct `signal-hook` 0.3, unregistered on drop (WK-25); Windows **W** (WK-27); alternation kept, its state inside `WakeSource` (WK-23). DesktopApp's review is pending.
4. **Installer approved the text (2026-12-28)**, with non-blocking precisions: WK-20's first `poll(2)` also looks at the wake and signal descriptors without waiting, and WK-23 chooses then, so a held key that keeps crossterm's buffer full never starves a wake, with a test that has several events in that buffer (WK-40); WK-26, a wake sets the flag and leaves at most one pending write, as WK-05 needs; WK-21a, a split sequence may also exceed the timeout; WK-24a, a terminal that goes away between the check and the crossterm call may still block it, a limit the check reduces without removing. DesktopApp's review is pending.
