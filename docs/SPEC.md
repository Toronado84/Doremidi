# SECOND EAR: MASTER SPEC v5

Written 20 Dec 2026 for Second Ear (repo `toronado84/Doremidi`, live at https://toronado84.github.io/Doremidi/). One file, one set of instructions. It replaces `AMENDMENT_4_TEACHER.md` and `AMENDMENT_5_SHELL_AND_DESIGN.md`, which are folded in below, and it records every decision Alex has made.

| Part | Contents |
|---|---|
| **0 to 2** | How to apply this file, decisions, the rules |
| **M** | MIDI capture: every message, losslessly |
| **A** | The Teacher: takes, metrics, diagnosis, debrief, student model, pieces and photos, blocks, Project instructions |
| **B** | Shell and Design System v3: navigation, tokens, components, screens |
| **C** | Stages, done-criteria, acceptance |

---

## 0. Instruction to Claude Code

1. **Read this whole file before writing code.** Then read `docs/BRIEF.md` v4, `docs/AMENDMENT_2.md` and `docs/AMENDMENT_3.md` for background. Where they disagree with this file, this file wins (section 2 lists the changes).
2. **Housekeeping, first commit.** Save this file as `docs/SPEC.md`. Move `docs/AMENDMENT_4_TEACHER.md` and `docs/AMENDMENT_5_SHELL_AND_DESIGN.md`, if present, to `docs/archive/`. Replace `docs/COACH_PROJECT.md` with the text of Part A section A10. Update the README's rule list and "Honest limits" (A11). Regenerate `docs/coach-formats.md` from `core/formats.ts` after any block change.
3. **Build Stage 4 only** (Part C), then stop and report with the stage deliverables. Alex decides when Stage 5 starts. Do not read ahead and build ahead.
4. **Keep what works.** Everything in `core/`, the 72 tests, IndexedDB with `idb`, the hash router, the Web Audio band, the importer and the coach contract stay. Never edit a shipped migration; add one.
5. **Conventions stay as in the handover.** Commit messages end with the `Co-Authored-By` and `Claude-Session` trailers. Do not open a PR unless asked. Each stage ends with: a changelog in the README, a test checklist, the `[T]` items, screenshots in both orientations (412×915 and 915×412), a frame rate, a 10 s recording of Resolve and the thread, and the deployed URL (push, poll `gh api repos/toronado84/Doremidi/actions/runs` for the "Deploy" run, wait about 45 s, load the live site).
6. **Dependencies.** Approved: VexFlow (MIT, confirm the licence line in `package.json` at install, one line to Alex). Nothing else without asking first, with the licence in one line.
7. **Mark unknowns.** Anything untested on the real phone or piano is `[T]` in code comments and the README, with a fallback.
8. **If this file and the code conflict,** or something here is ambiguous or unsafe, stop and ask Alex in one short message. Do not guess.
9. **Amendment 1.** Alex has never supplied it and this build does not depend on it. If a copy exists anywhere in the repo or its history, list every rule in it that this file does not cover or contradicts, in one list, and wait for Alex. Do not silently apply or ignore it.

---

## 1. Decisions (all confirmed by Alex, 20 Dec 2026)

| # | Question | Decision |
|---|---|---|
| 1 | Melody rule (A3 rule 7) | **Removed.** The app may store a piece's melody, chords and form, read from Alex's own score and confirmed by him. The **book-content rule stays**: nothing copied from Levine or any book. |
| 2 | VexFlow staff view | **Yes**, Stage 7, lazy-loaded. |
| 3 | Arc mode (synth loops into finished tracks) | **Cut.** Remove it from the brief's stage table, the README and any stub routes or stores. It is not parked. |
| 4 | MusicXML import | **Yes**, Stage 7, no new dependency (A8.6). |
| 5 | Amendment 1 | Not part of this spec (section 0, item 9). |
| 6 | Raw take retention | **Yes**: 90 days or 200 takes, whichever is longer, with a 40 MB cap on raw events (M8). Summaries are kept forever. |
| 7 | Name | The product is **Second Ear**. The repo and URL stay `Doremidi`, because changing the URL would break the installed PWA. The manifest name and every screen say Second Ear. |
| 8 | Framework | Stay with plain DOM. Preact (MIT, about 3 KB) only if sheets, panel state and the kit become unwieldy, and only with Alex's yes. |
| 9 | Light theme | **Dark only.** Low-stimulation mode covers the sensory need. |
| 10 | Bridge folded into the voicing deck (Stage 8); lesson player moved into Stage 3 | **Confirmed.** |
| 11 | Stage 4 Songs, Stage 5 Chunks, old Stage 6 to 8 | **Renumbered and merged** into Part C. The reserved SONG block is superseded by PIECE with `kind: "chart"`; SONG stays reserved, not built. |
| 12 | Pitch-preserving slow-down library for the Phrase Lab (Stage 9) | **Still needs Alex's yes at Stage 9** (first choice Signalsmith Stretch, MIT; fallback SoundTouchJS, LGPL-2.1). |

---

## 2. The rules

The original eight rules plus what this spec changes. "Unchanged" means exactly as the handover states it.

| # | Rule | Now |
|---|---|---|
| 1 | **Listen-only.** No MIDI output, no SysEx, ever. `requestMIDIAccess({ sysex: false })`, inputs only. `tests/listen-only.test.ts` stays. | **Unchanged.** Part M captures input only. "Hear it back" is Web Audio on the phone. |
| 2 | **No book content.** Nothing from Levine or any book. Chapters by number and title; tunes by title. | **Unchanged.** Teaching text is written fresh from general jazz theory and practice method. |
| 3 | **Small and dependable.** `idb` at runtime; `vite` and `typescript` for development. Ask before adding anything. | **One approval:** VexFlow. Nothing else. |
| 4 | **Phone-first.** Nothing needed to use the app may require a computer. Touch targets 56 px or more. | **Unchanged.** |
| 5 | **Honest feedback.** Never praise what was not measured. Every Win carries its number. | **Extended.** Every sentence the engine writes maps to a finding with numbers, sample size and confidence. Wording scales with confidence (A5.3). The engine never comments on what MIDI cannot see (A4.9). |
| 6 | **Mark unknowns** `[T]` with a fallback. | **Unchanged.** |
| 7 | **Copyright and privacy.** (Was: never store or show written melodies.) | **Changed.** Melodies may be stored, from Alex's own scores, confirmed by him. Pieces and scans live only in IndexedDB on his phone, never in the repo or `dist/`. `scans` and `audioRefs` are excluded from export and import; `pieces` and raw takes are included (his own backup). A test checks both exclusions. Test fixtures use public-domain works or synthetic bars only; a test fails if a fixture file holds a piece with `source: "photo"` or `"musicxml"`. The app never publishes, uploads or shares a piece or scan except when Alex taps a share action. |
| 8 | **No notes from Claude in LESSON blocks.** Steps with `notes`, `midi`, `note_names` or `pitches` are refused; degrees must belong to their chord. | **Unchanged for LESSON blocks.** PIECE blocks may carry pitches but are never trusted: every bar is validated by arithmetic, then confirmed by Alex (A8). |
| 9 | **No network after first load.** The app never calls an API. AI help is Alex's Claude Project, by share sheet, link or paste. | **Unchanged.** |
| 10 | **Lossless capture** (new). | Every MIDI message the player input sends is stored exactly as received. Filtering happens only at read time (Part M). |
| 11 | **One thing at a time** (new). | The engine may measure dozens of things; the debrief says one Fix. Everything else is behind "More". |
| 12 | **Calm** (new). | No streaks, no countdowns, no red, no flashing, no scolding. Amber marks the one thing that matters now. |

**Design constants (unchanged):** Ink `#0B1114`, Deep `#10292C`, Line `#1F3A3D`, Teal `#2BC4B4`, Teal Bright `#7FF0E1`, Amber `#F5A524` (at most one amber focus per screen), Paper `#EEF3F1`, Soft `#A9B8B5`, Mute `#6F8481`. No red. No pure white or black. No drop shadows. Fonts, self-hosted: Space Grotesk 600, Inter, JetBrains Mono 500. British spelling in all copy.

---

# PART M: MIDI CAPTURE, EVERYTHING

**Principle: lossless capture, selective analysis.** The piano's MIDI is the teacher's only evidence of what Alex played, and it can never be re-created. So the recorder keeps every message the player input sends, exactly as received, and all interpretation happens later, when a take is read. A better metric next month can then be run over takes recorded today.

Capture is input only. Rule 1 (listen-only) is untouched.

## M1. What is captured

| Message | Captured | Used for |
|---|---|---|
| Note On (velocity 1-127) | Raw | Everything |
| Note On with velocity 0 | Raw, as sent | Treated as a Note Off when notes are derived (M5) |
| Note Off, with release velocity | Raw, both data bytes | Finger length, legato. Release velocity analysed only if the capability test (M7) sees real values |
| Polyphonic key pressure | Raw | Logged. Analysed only if the capability test sees it |
| Control Change, **every** controller number | Raw | CC64 sustain, CC66 sostenuto and CC67 soft are measured (A4.6). All others (modulation, volume, expression, pan, effects, bank select and so on) are logged and shown in the raw view |
| Channel mode, CC120-127 | Raw | All Sound Off (120), Reset Controllers (121) and All Notes Off (123) close sounding notes in the derived model and flag the take |
| Program Change | Raw | Logged and labelled as now. Never acted on |
| Channel pressure (aftertouch) | Raw | Logged. Analysed only if seen |
| Pitch bend | Raw, both data bytes | Logged. Analysed only if seen |
| Clock (`F8`) | One timestamp per beat (every 24th tick) plus a running tempo estimate | Timing against the Digitakt or the band. Per-tick storage would be 48 events a second for no gain |
| Start, Continue, Stop (`FA FB FC`) | Raw | Transport. Band sync as now |
| Song position, song select, tune request (`F2 F3 F6`) | Raw | Logged |
| Active sensing (`FE`) | **Counted, not stored.** The count and the longest gap between messages are kept in the take summary | A cable or hub dropout shows up as a gap |
| System reset (`FF`) | Raw | Logged and flagged |
| SysEx (`F0`) | **Never requested.** If the browser delivers one anyway it is dropped and counted, never stored | Listen-only |

All channels from the chosen player input are kept. A different channel from the same piano is still Alex.

## M2. The event record

A take's `events` is a `Uint32Array`, four words per event, 16 bytes:

| Word | Content |
|---|---|
| `w0` | Time since the previous event, in 0.1 ms units, from `MIDIMessageEvent.timeStamp`. The first event is relative to `t0` |
| `w1` | Status byte (including channel) in bits 0-7, port index in bits 8-15, flags in bits 16-23 |
| `w2` | Data byte 1, raw |
| `w3` | Data byte 2, raw (zero if the message has one data byte) |

- Flags: bit 0 = from a clock or transport port, bit 1 = counted-only (reserved).
- Pitch bend is stored as its two raw data bytes; combine them at read time.
- Running status is expanded by `core/midi-parse` before storage, so every record carries its own status byte.
- App events (count-in clicks, take start and stop, bar lines, aim) are **not** MIDI and never enter this array. They go in `markers`.
- Timestamps use the event's own `timeStamp` (the driver's time), not the time the handler ran, so main-thread delay does not corrupt timing `[T]`.

## M3. Ports

- `ports[]` records `{ i, id, name }` for each input recorded, so a take with a piano on one port and a Digitakt clock on another stays readable.
- The player input is the chosen one (the NV10S, channel 1 as the player, as now). A clock source is a separate input and its events carry flag bit 0, so they are never analysed as playing.
- The L6max "Mixer Control" and "L6 Editor" ports are never recorded.

## M4. Reliability

- Events accumulate in a preallocated typed array in memory and are **flushed to IndexedDB every 5 seconds** and on `visibilitychange` and `pagehide`. A crash or a phone call loses at most 5 s.
- On the next boot, an unfinished take is offered in Takes as "Recovered", never silently discarded.
- The wake lock (existing) is held for the length of a take.
- A take is closed with a count of dropped or malformed messages. Zero is expected.

## M5. The derived note model

Built at read time by `core/teacher/notes.ts` (pure, no DOM, heavily tested). The raw array is never modified.

```ts
type Note = {
  pitch: number; channel: number; port: number;
  onVel: number; offVel?: number;           // release velocity only if sent and non-trivial
  tOn: number;                              // ms from take start
  tOffFinger: number;                       // key release
  tOffSounding: number;                     // with sustain and sostenuto
  pedalAtOn: { sustain: number; sostenuto: number; soft: number };
  stuck?: boolean;                          // never released; closed at take end
  retriggered?: boolean;                    // same pitch struck while still sounding
  hand?: 'L' | 'R';                         // assigned by the heuristic in A8.5, never at capture
}
```

Rules:
- Note On with velocity 0 is a Note Off. A Note Off with no matching Note On is counted and ignored.
- A Note On for a pitch that is already down closes the previous note at that instant and marks the new one `retriggered`.
- Sustain (CC64): a note's sounding end is its release or the pedal-up, whichever is later. Continuous values are kept; "down" is a value of 64 or more. Sostenuto (CC66) holds only notes already down when it was pressed.
- CC120, CC121 and CC123 close all sounding notes and flag the take.
- Notes still open at the end of a take are closed there and marked `stuck`.
- Onset clusters (A3.4) and everything in Part A are computed from this model.

## M6. Aggregates and the note ledger

Per take, computed once and stored forever (the raw events may expire, the summary never does):
- counts per message type; velocity histogram (128 bins, with notes below the jitter-safe floor flagged); pitch histogram over all 128 notes; number of onset clusters; pedal share; the min, max and number of changes per controller seen; pitch bend and aftertouch ranges; active-sensing count and longest gap; dropped and malformed counts.

Across takes, the **note ledger** (`noteLedger` store, one row per MIDI note 21-108): onsets, mean and spread of velocity, errors against reference, and the last time played. This is every note Alex has ever played, kept for good. It powers:
- **You → Takes → Every note:** a keyboard heat map of where he plays, how hard, and where he errs.
- Register findings (A4.5 `register`): "your right hand lives between G4 and D6; nothing above E6 in 30 takes".
- Planner hints (leaps to unfamiliar registers).

## M7. Capability test ("What does my piano send?")

In Diagnostics, next to the Timing test. Alex plays for 20 seconds: soft and hard notes, held and released slowly, the sustain pedal pressed halfway if he can, sostenuto and soft pedals, pitch-bend and mod controls if the piano has them. The report lists:
- message types seen, with counts;
- velocity resolution (how many distinct values) and whether release velocity is real;
- whether the sustain pedal sends on/off or continuous values;
- whether aftertouch, pitch bend, CC67 and CC66 appear;
- whether a clock arrives and at what BPM;
- any port or channel surprises.

The result is stored in settings. The engine skips analyses the piano cannot feed and says why in one line, in Diagnostics and in You → Learning. The report is copyable. `[T]`

## M8. Storage, retention, backup

- **Raw events** are kept for 90 days or the last 200 takes, whichever is longer, with a **40 MB cap** on raw events in total. When the cap is hit, the oldest raw events go first. Summaries and the note ledger stay forever.
- A typical 5-minute take is about 150-300 KB; a pedal-heavy one with continuous controllers can be several times that. Budget accordingly and show usage in Settings → Data.
- Request `navigator.storage.persist()` once (Settings → Data explains why, in one line) and show the result. `[T]`
- Export includes raw takes (base64 of the typed array), summaries, the note ledger, pieces and everything else except `scans` and `audioRefs`.

## M9. Replay and sharing

- **Hear it back** replays the stored events exactly, with velocity and pedal, through the Web Audio piano-like voice. It never sends MIDI.
- **Share as .mid** (Stage 6): a hand-written Standard MIDI File writer (format 0, 480 ticks per quarter, tempo from the take). No dependency. Shared only on Alex's tap.
- **Raw view** in the take: the log as hex and names, filterable by message type, for debugging and curiosity.

## M10. Tests

1. **Round trip:** a synthetic byte stream with running status, velocity-0 offs, pitch bend, CCs of every number, aftertouch and clock is captured, stored, read back and re-parsed to identical messages.
2. **Derived notes:** retriggered, stuck, orphan-off, sustain-extended, sostenuto-selective, All Notes Off.
3. **Losslessness:** the derived model can change without touching the stored array (the array hash is unchanged).
4. **Crash recovery:** a take cut off mid-way is recovered with at most 5 s lost.
5. **Active sensing** is counted and never stored; SysEx is never requested, and a delivered one is dropped and counted.
6. **Retention:** the 40 MB cap evicts raw events oldest-first and keeps summaries and the ledger.
7. **Export:** raw takes and ledger are in the export; `scans` and `audioRefs` are not.
8. **Perf:** capturing 3,000 events a minute adds no dropped frame at 4× CPU throttle; flush runs off the critical path.
9. **Listen-only** test still passes.

---

# PART A: THE TEACHER

Numbers without a prefix inside Part A refer to Part A (3.2 means A3.2).

## A0. Purpose

Second Ear stops being a drill app with a coach attached and becomes a **jazz teacher that lives in the phone**. It listens to every note Alex plays, measures it, works out *why* something goes wrong, prescribes one fix, checks next time whether the fix worked, and remembers what works for him.

Two layers share the job:

| Layer | Does | Runs |
|---|---|---|
| **Teacher Engine** (A2 to A7) | Measures, diagnoses, prescribes, remembers. Deterministic, tested, offline. | On the phone, instantly |
| **Second Ears** (Claude Project) | Judgement, repertoire, reading photos of scores, weekly lessons, conversation | Alex's Claude Project, by share sheet or paste. The app still never calls an API |

The engine carries about 80% of the teaching. The Claude round trip is for the weekly lesson, reading a photographed score, and questions the numbers can't answer.

**Keep and build on:** everything in `core/` (pure logic), the 72 tests, IndexedDB with idb, the hash router, the Web Audio band, the importer, the coach block contract. The UI layer is what Part B replaces.

---

## A1. Rules and decisions

See sections 1 and 2 at the top of this file. They apply to all of Part A.

---

## A2. The teaching loop

A good teacher does the same seven things every lesson. Each becomes a part of the engine.

| # | Teacher does | App does |
|---|---|---|
| 1 | Sets an aim | **Aim chip** before each take: "This take: just the time" or "just the 7ths". The debrief judges the aim first |
| 2 | Lets you play, says nothing | **Silent take.** The stage shows only the cursor. Wrong-note marks appear live in Drill mode only, as now |
| 3 | Listens | **Take recorder** (section 3) |
| 4 | Finds the one thing that matters | **Findings → Causes → Priority** (sections 4-5) |
| 5 | Explains why and gives a fix | **Debrief card**: Win, Fix, Why, Try (section 6) |
| 6 | Checks next week whether it worked | **Intervention ledger** (section 7) |
| 7 | Remembers you | **Student model** (section 7) |

**Principle: comprehensive data, one thing at a time.** The engine measures dozens of things. The debrief says one. Everything else is one tap away. A teacher who lists twelve faults teaches nothing.

---

## A3. Takes

### A3.1 Recording
- A take starts at the first note after the count-in, or at Record. It ends at Stop, or after 4 s of silence in a drill (setting).
- Every take is stored with its context. `takes` store already exists; add the fields below in migration v3.

```ts
type Take = {
  id: string; startedAt: number; durationMs: number;
  kind: 'drill' | 'loop' | 'piece' | 'free';
  refId?: string;            // skill, chunk, piece or lesson id
  key?: string; tempo: number; speedPct?: number;      // speedPct of the target tempo
  bars?: [number, number];   // range played
  mode: 'click' | 'freetime';
  aim?: string;              // e.g. 'time', 'guide-tones', 'dynamics'
  handSplit?: number;        // MIDI note used to assign hands, if used
  events: Uint32Array;       // lossless raw MIDI, 16 bytes an event: see Part M
  ports: { i: number; id: string; name: string }[];   // which inputs were recorded
  markers: { t: number; kind: string; n?: number }[]; // app events (count-in, bar lines), kept apart from MIDI
  t0: number; audioT0?: number;                       // performance.now() and audio-clock anchors
  settings: { latencyMs: number; jitterFloorMs: number; band: boolean };
  selfReport?: { q: string; a: string }[];             // section 6
}
```

### A3.2 Events
Every byte the piano sends is stored, losslessly, in the layout defined in **Part M**. Nothing is filtered at capture; filtering, hand assignment and clustering all happen when a take is read. Retention is in M8.

### A3.3 Clock and jitter
- Use `MIDIMessageEvent.timeStamp` (the `performance.now()` domain). Map the Web Audio grid into the same domain with `AudioContext.getOutputTimestamp()`.
- **Jitter floor.** Add a "Timing test" to Diagnostics: play steady eighths against the click for 60 s. The standard deviation of the deviations is the floor for this phone and cable. Store it. `[T]`
- The engine ignores any deviation smaller than `max(floorMs, 8)` and prints timing as "38 ms late (±6)" so Alex sees how sure it is.

### A3.4 Onsets
- Notes within 35 ms (setting, 30-50) form one **onset cluster**. A chord is one onset with a *spread* (last minus first).
- Sustain (CC64) and sostenuto (CC66) are recorded as events and never move a note-off. Note length is *sounding* length (with pedal) and *finger* length (without), both kept. Sounding length ignores pedal for the legato measure.

---

## A4. Measurement: the metric catalogue

All metrics live in `core/teacher/metrics/*.ts` as pure functions of `(take, reference)`. One file per family. Each returns values with `n` and a spread. None touches the DOM.

### A4.1 Reference
What a take is compared against depends on the context:

| Context | Reference |
|---|---|
| Drill | The drill's own target (as now) |
| Loop over a chunk | Chord grid plus chord-scale and chord tones from `symbols.ts` |
| Piece, lead sheet | Melody notes and chord grid |
| Piece, full score | RH and LH notes by bar |
| Free play | Nothing. The engine reports patterns only, no errors |

**Alignment.**
- `mode: 'click'`: beat position = (t − t0 − latency) / beatMs. Straight arithmetic.
- `mode: 'freetime'`: a **score follower** aligns played onset clusters to expected ones by edit distance on (pitch-class set, order), monotonic, with a cost for skips. Timing is then judged for evenness, not the grid. `[T]`

### A4.2 Timing

| Metric | Definition | Plain words |
|---|---|---|
| `offset.mean` | Mean onset error in ms, by beat position (1, 2, 3, 4, the "ands") and by hand. Negative = early | "Late on 1, early on 4" |
| `offset.sd` | Spread of the error | How steady |
| `drift` | Slope of cumulative tempo across the take, BPM per minute | Rushing or dragging overall |
| `swing.ratio` | For eighth pairs: long-to-short duration ratio, with the tempo | Report the number; judge only against Alex's own earlier takes and a configurable band until he sets a target |
| `anticipation` | Offset of off-beat hits that the reference puts on the "and of 4" etc. | Comping placement |
| `hesitation` | Gaps longer than 1.5 beats where the reference has notes | Stalls |
| `restarts` | Number of times play goes back to an earlier bar | Stop-start playing |

### A4.3 Pitch (needs a reference)

| Metric | Definition |
|---|---|
| `wrong` | Played pitch not in the reference set at that position |
| `missed` | Reference note with no played note inside a window |
| `extra` | Played notes beyond the reference |
| `nearMiss` | Wrong note one semitone from the target (a slip, not a misconception) |
| `repeatWrong` | The same wrong pitch at the same position in 2 or more takes (a **knowledge** signal) |

### A4.4 Dynamics and touch (velocity only)

| Metric | Definition |
|---|---|
| `vel.mean`, `vel.sd` per hand | Level and variety |
| `vel.range` | 10th to 90th percentile |
| `balance` | RH minus LH velocity in a melody-over-accompaniment piece. Melody should lead |
| `evenness` | For a swung or straight line: do on-beat and off-beat velocities alternate in a pattern? Reports "upbeats louder by 9" or "even" |
| `shape` | Correlation between velocity contour and phrase contour (phrases = groups split by rests) |
| `legato` | Overlap or gap between consecutive finger-lengths in a line |

### A4.5 Hands and chords

| Metric | Definition |
|---|---|
| `spread` | Chord onset spread in ms; "together" under about 25 ms |
| `handSync` | Onset difference between hands where the reference puts them together |
| `voicing` | Chosen voicing against the recommended one for the chord and the previous chord |
| `voiceLeading` | Total semitone movement between successive voicings; common tones kept; whether the 7th went to the next 3rd |
| `lowMud` | Intervals below a configurable low-interval limit. Defaults are the usual rule of thumb (small intervals blur in the low register); Alex reviews the table |
| `register` | Where the left and right hands live, and overlap |

### A4.6 Pedal (CC64)

| Metric | Definition |
|---|---|
| `pedal.share` | Share of the take with pedal down |
| `pedal.cleanChanges` | Share of chord changes where the pedal came up within 120 ms either side of the change |
| `pedal.blur` | Pedal held through a change while notes from both chords sound |
| `pedal.mode` | Whether the pedal sends on/off or continuous values. `[T]` on the NV10S pedal |
| `pedal.una` | Soft pedal (CC67) presses. Logged and shown, not judged in v1 |

### A4.7 Improvisation (over a chord grid)

| Metric | Definition |
|---|---|
| `ct.strong` | Share of notes on beats 1 and 3 that are chord tones |
| `ct.guide` | Share of chord changes where the line lands on a 3rd or 7th within the first beat |
| `approach` | Notes that approach a target by a half or whole step, and which targets |
| `extensions` | Use of 9, 11, 13 and altered tones, by chord quality |
| `outside` | Notes outside the chord-scale, and whether each resolved by step within a beat |
| `rhythm.vocab` | Histogram of inter-onset patterns; entropy of the pattern set |
| `start.beat` | Histogram of where phrases begin (all on beat 1 is a finding) |
| `space` | Rest density and phrase length distribution |
| `motif` | Repeated interval sequences inside a take |
| `rut` | The same interval sequence appearing in 4 or more takes this month |
| `contour` | Step to leap ratio, range, direction changes |

### A4.8 Practice behaviour (across takes)

| Metric | Definition |
|---|---|
| `isolation` | Time on trouble bars versus full run-throughs |
| `ladder` | Error rate per tempo step |
| `fixRate` | Whether repeated takes of the same bars improve |
| `plateau` | 5 or more takes on the same bars with no improvement |
| `fatigue` | Error rate against minutes into the session, beyond any tempo effect |
| `session` | Length, time of day, days between sessions |

### A4.9 What MIDI cannot see (the engine never claims these)

Fingering, posture, tension, tone colour, half-pedal depth (unless the pedal is continuous), what he hears in his head. For these the engine **asks** (section 6.4) and stores the answer as `selfReport`, labelled as his words and never as a measurement.

---

## A5. Diagnosis: from numbers to causes

### A5.1 Findings
```ts
type Finding = {
  id: string; metric: string;
  scope: { bars?: [number, number]; hand?: 'L'|'R'; beat?: number; key?: string };
  value: number; unit: string;
  effect: number;            // standardised size of the difference
  n: number;                 // events behind it
  confidence: 'low' | 'medium' | 'high';
  evidence: { takeId: string; bar: number }[];
}
```

### A5.2 Minimum samples (one file of constants, `core/teacher/thresholds.ts`)

| Claim | Needs |
|---|---|
| A timing offset | at least 16 onsets in scope, and \|mean\| ≥ max(2 × jitter floor, 15 ms) |
| "Only when X" (a feature contrast) | at least 5 events in each group |
| A trend or habit across takes | at least 3 takes |
| "Resolved" | 3 consecutive takes under threshold |
| Anything about time of day or session length | at least 8 sessions |

If a claim fails its minimum the engine says nothing, or says "too early to tell" once and moves on.

### A5.3 Confidence sets the wording
- `low`: "might be", "worth a look"
- `medium`: "looks like", "tends to"
- `high`: plain statement with the number
Never "always" or "never" unless n ≥ 12 and there are no exceptions, and then the exceptions count is shown.

### A5.4 Contrast analysis (this is what makes it feel like a teacher)
For each timing or pitch finding, split events by bar features and compare:
chord change on this beat, left-hand leap size (≤5th or larger), chord quality, key, beat position, density, hand, position in the take, tempo step. Report the feature with the largest effect, if it passes 5.2. This is how "late on bars 5-6" becomes "late on the beat *after a left-hand leap bigger than a 5th* (5 of 5 leaps; 0 of 7 other beats)".

### A5.5 Five kinds of problem
Each finding is classified, because each needs a different fix.

| Type | Test | Prescription family |
|---|---|---|
| **Knowledge** | Same wrong or missing note at the same place in 2 or more takes, including at slow tempo | Name it. Hear it. Build it from the chord (decompose, then rebuild). Then play |
| **Coordination** | Errors or lateness rise with tempo, or follow leaps and hand shifts; clean at 80% speed or less | Slow ladder, hands separate, prepare-the-shape drill, smaller chunk |
| **Reading or recall** | A pause before the bar, notes then right; or timing breaks at new chords | Say or sing the chord names, look-ahead drill, shorter loop |
| **Attention or fatigue** | Errors rise across the take or the session beyond the tempo effect | Shorter session, a break, move the hard item earlier |
| **Feel** | Notes right, but a timing or dynamic pattern differs from target (rushes 4, even eighths, flat velocity) | Rhythm first, play with the band at lower tempo, accent drill, tap or sing it |
| *Plateau* (any type) | 5 or more takes with no improvement | **Change the method.** The debrief says so: "Stop repeating. Change how you practise it" |

**Probe take.** When coordination and knowledge are both plausible, the Try is a 30-second probe: the same bars at 70% speed, hands together. Clean means coordination or tempo. Not clean means knowledge. The result is logged as evidence.

### A5.6 Priority
`priority = severity × leverage × persistence × (0.5 + fixability)`, each 0-1, constants in `thresholds.ts`.
- **severity:** effect size, clipped.
- **leverage:** how many later skills and tunes depend on this one (from `core/graph.ts`).
- **persistence:** share of recent takes showing it.
- **fixability:** the intervention ledger's success rate for this type of problem for Alex (section 7), 0.5 if unknown.

The top finding is the Fix. The next three go behind "More".

---

## A6. The debrief

Replaces the Stage 2 close card for takes. Drills inside sessions keep the Close card.

### A6.1 Content, in this order
1. **Headline.** One sentence, plain, carrying one number.
2. **Win.** The best measured improvement or strength, with its number. If none passes the minimums, say "Nothing measurable to praise yet" and show the baseline instead. Never invent a win.
3. **Fix.** One thing. *Where* (bars), *what* (pattern, with numbers and n), *why* (cause and its type, hedged by confidence).
4. **Try.** One exercise, two minutes or less, with a **Start** button that launches it. Computed from the chord and the bars; never stored as notes.
5. **Bars strip.** One cell per bar. Intensity shows trouble (amber, never red), with a symbol for the problem type so colour never works alone. Tap a bar to hear the take there and see the evidence.
6. **Compare.** This take against the last, and against four weeks ago, as small numbers.
7. **Teacher asks.** At most one question (6.4).
8. **Actions.** Hear it back, Try again, Send to Second Ears, Done.

Default length is under 90 words before "More". Generated on the phone from templates. Each sentence carries a `findingId`; a test checks that no sentence exists without one.

### A6.2 Voice
Plain, short, calm. British spelling. A patient working musician, not a cheerleader. Lead with the outcome. No hype words, no exclamation marks, no emoji. Honest first, then the way forward.

### A6.3 Examples (the standard to meet)

> **Win.** Guide tones landed on beat 1 in 11 of 12 bars (92%). The 7th fell to the next 3rd every time.
>
> **Fix.** Bars 5-6 are late, by 38 ms (±6) on average. It happens on the beat after a left-hand leap bigger than a 5th: 5 of 5 leaps, and 0 of 7 other beats. This looks like a preparation problem, not a note problem.
>
> **Try.** Bars 5-6 at 70%, left hand alone, landing the second chord *early* on purpose. Then both hands. Two minutes.

> **Win.** Not enough yet. This is your first take on this tune, so your baseline is 74% chord tones on strong beats.
>
> **Fix.** Every phrase starts on beat 1 (9 of 9). That might be limiting the line. Start the next take on the "and of 2".

### A6.4 Teacher asks
The engine asks only what it cannot measure. At most one per take, from a fixed bank:
- fingering at a named bar ("Which finger took the 3rd in bar 6?")
- felt versus measured ("Did bar 5 feel rushed?")
- tension ("Where did your shoulders go?")
- hearing ("Could you hear the 7th resolve?")

Answers are saved as `selfReport`. **Perception check:** the engine compares "felt rushed" with the measured offset and, after 5 pairs, shows how well Alex's feel matches the numbers. Learning to hear yourself is a core jazz skill.

### A6.5 Pre-take aim
Before a take, one tap sets the aim: Time, Notes, Dynamics, Guide tones, Space, or "No aim". The debrief opens with the aim's result, then the one biggest finding if it is something else.

---

## A7. The student model

New stores in migration **v3** (never edit v1 or v2): `findings`, `tendencies`, `interventions`, `goals`, `notebook`, `pieces`, `scans`, `noteLedger` (Part M, M6). `takes` is extended.

### A7.1 Tendencies
A tendency is a finding that has recurred. `{ id, text, metric, scope, stat, n, firstSeen, lastSeen, trend, status }`, where status is `open → improving → resolved`, and returns to `open` if it regresses. A resolved tendency gets a **retention probe** in a later warm-up (spaced, 3 days, then 10, then 30).

### A7.2 Intervention ledger (what works for Alex)
Every time he starts a Try, log `{ tendencyId, type, startedAt }`. Types include: slow-down, hands-separate, isolate-bars, rhythm-only, smaller-chunk, sing-it, accent-drill, reverse-order, play-with-band, probe. After the next 2 or more takes that cover the same scope, store `effect` = change in the target metric divided by its pooled spread. An intervention is called **"works for you"** when effect ≥ 0.5 in at least 3 trials. The planner prefers those, and fixability in 5.6 reads from here. This is the main way the app tunes itself to how he learns.

### A7.3 Learning profile
Computed, shown in You → Learning, hedged by the minimums:
- ladder: how big a tempo step he can take before errors rise
- session length where accuracy starts to fall
- time-of-day effect (only after 8 sessions)
- which drill types lead to measured improvement (not just completion)
- perception check score

### A7.4 Goals
One or two active goals, in his words ("Play Autumn Leaves, melody and comping, by February"). The planner works backwards from the goal to weekly milestones and from there to the Set. The Today line refers to the goal.

### A7.5 Check-in and re-entry
- Each session starts with a 3-way check-in: **Low, Steady, High** energy, plus minutes. It is self-report only and changes the plan: Low means familiar material first, fewer new items, a quick win early; High means more new material. The app never infers a state from his playing.
- **Re-entry rule.** After 3 or more days away, Today offers a 2-minute re-entry and says nothing about the gap. No streak counters anywhere. The calendar shows days practised, without counting runs.

### A7.6 Planner changes
`buildDay` now takes tendencies, the ledger and the goal:
- **Warm-up:** as now, plus one retention probe if one is due.
- **Learn:** the top-priority tendency's drill (not just the newest open skill), using the intervention that works for him.
- **Language and Play:** from the Set as now.
- Sessions end with **homework**: one sentence, one exercise, stored in the notebook and shown on Today.

### A7.7 Weekly lesson
Every 7 days Today shows "Weekly lesson ready". It builds a `SECOND-EAR-WEEK v1` packet (section 9), shared to Second Ears. Claude replies with PLAN, SET, LESSON and NOTE blocks.

---

## A8. Pieces and the photo pipeline

### A8.1 Flow
1. **Scan.** Camera or gallery. Native file input with `capture` (no dependency), crop on a canvas, optional straighten. Photo saved in `scans` on the phone.
2. **Send.** One tap shares the photo plus a request card to Second Ears (share sheet, else open-in-Project, else copy).
3. **Read.** Claude replies with a `SECOND-EAR-PIECE v1` block. Every bar carries a confidence of `sure` or `check`.
4. **Verify.** The importer runs the validators (8.3), then opens the **verify screen**: the photo on top, the app's reading below bar by bar, and an **audition** button that plays the reading through the band so Alex can hear a wrong note. Bars marked `check`, or failing arithmetic, are flagged. He can edit a bar's chords or notes, or mark a bar for re-reading. A piece is saved only when he confirms; each bar keeps a `verified` flag.
5. **Learn.** Pieces appear in Library with a progress ring.

Photos of printed, clean lead sheets read well. Handwritten, skewed, shadowed or dense piano scores will have errors. That is why the validators and the audition in step 4 exist. Treat Claude's reading as a draft, not as truth. MusicXML import (A8.6) is the more reliable route and ships in the same stage.

### A8.2 PIECE v1 format
```json
SECOND-EAR-PIECE v1
{
  "title": "Synthetic example",
  "kind": "lead",
  "key": "C", "time": "4/4", "tempo": 120, "feel": "swing",
  "source": "photo",
  "sections": { "A": [1, 8], "B": [9, 16] },
  "roadmap": ["A", "A", "B"],
  "bars": [
    { "n": 1, "chords": ["Cmaj7"], "rh": "E5/1 G5/.5 A5/.5 B5/2", "lh": "", "conf": "sure" },
    { "n": 2, "chords": ["Dm7", "G7"], "rh": "r/1 D5/1 F5/1 G5/1", "lh": "", "conf": "check" }
  ],
  "endings": { "1": [8], "2": [9] },
  "notes": "optional free text, max 140 chars"
}
```
- `kind`: `chart` (chords only), `lead` (melody + chords) or `score` (RH and LH).
- Pitch tokens: scientific pitch with sharps or flats (`Bb4`, `F#3`), duration in beats after `/` (`1`, `.5`, `1/3`, `2`). `r` is a rest. A chord in a hand: `[C4 E4 G4]/2`. A tie: `~` before the next token.
- `roadmap` lists section names in play order. Repeats and endings use `endings`.
- Size limits as the other blocks: at most 20,000 characters. Long pieces arrive in several blocks with `part: "1/3"`.
- Keys and chord symbols follow `symbols.ts`. Sharps become flats on import.

### A8.3 Validators (all must pass, or the bar is flagged)
- Durations in each hand sum to the bar length in beats (accounting for the time signature and pickup bars).
- Every pitch is within 21-108.
- Accidentals are consistent with the key signature or flagged as chromatic.
- Chord symbols parse.
- Every bar number is present once, in order. Sections and endings refer to existing bars.
- The `roadmap` ends.

### A8.4 Decompose and rebuild (built on-device from the chords, no Claude needed)
Every piece, and every chunk, can be taken apart and put back together in layers. The player shows the layer and judges it:
1. **Bones:** roots and guide tones (3rds and 7ths) only
2. **Shells:** root, 3rd, 7th in the left hand
3. **Voicings:** full left hand from `symbols.ts`
4. **Melody:** right hand alone
5. **Together:** hands together at the chosen speed

Each layer is a unit the teacher can set as a Try, and each is measured with the usual metrics.

### A8.5 Practice modes for a piece
Hands separate, Slow ladder (tempo steps from the ledger), Section loop (two-thumb bar slider), Chords only (comp the changes under the melody), Melody with guide tones, Full, and **Free time** (score follower). Judging is by hand: MIDI is one channel, so a hand is assigned by a split point plus continuity from the reference. `[T]`

### A8.6 MusicXML import (decided: yes, Stage 7)
A second route into pieces, and the more reliable one when Alex has a file instead of a photo.
- Accept `.musicxml` and `.xml` through a file input. Parse with the browser's `DOMParser`; no dependency.
- Compressed `.mxl` is a zip: read it with a small hand-written zip reader (central directory, then `DecompressionStream('deflate-raw')` per entry). No dependency. If the browser lacks `DecompressionStream`, say so in one line and accept the uncompressed file only. `[T]`
- Map to the PIECE model (parts, measures, harmony elements, notes, durations, ties, repeats, endings). Run the same validators (8.3) and the same verify screen (8.1 step 4). Nothing is saved before Alex confirms.
- Same copyright hygiene as photos: stored on the phone only, `source: "musicxml"`, never in a fixture unless public domain or synthetic.

---

## A9. Blocks

Same envelope as now: `SECOND-EAR-<TYPE> v1`, JSON, at most 20,000 characters, keys as flats. `core/formats.ts` generates `docs/coach-formats.md`; the existing test keeps them in step.

New types: **PIECE** (8.2), **TAKE**, **WEEK**, **NOTE**.

### A9.1 TAKE (app → Claude, one take)
```json
SECOND-EAR-TAKE v1
{
  "take": { "id": "t_0412", "date": "2026-12-21", "kind": "loop", "ref": "chunk:iivi-major", "key": "F",
            "tempo": 100, "speedPct": 85, "bars": [1, 8], "aim": "time", "jitterMs": 6 },
  "headline": "Late after left-hand leaps",
  "findings": [
    { "id": "f1", "metric": "offset.mean", "bars": [5, 6], "hand": "L", "value": 38, "unit": "ms late",
      "pm": 6, "n": 12, "conf": "high", "when": "beat after LH leap > 5th", "type": "coordination" },
    { "id": "f2", "metric": "ct.guide", "value": 0.92, "n": 12, "conf": "high" }
  ],
  "bars": [ { "n": 5, "off": 41, "wrong": 0, "vel": 64 }, { "n": 6, "off": 35, "wrong": 1, "vel": 61 } ],
  "history": [ { "date": "2026-12-18", "ref": "chunk:iivi-major", "off": 52, "ct": 0.81 } ],
  "tendencies": ["late_after_leap: open, 4 takes"],
  "tried": [ { "type": "hands-separate", "effect": 0.7, "trials": 3 } ],
  "selfReport": [ { "q": "Did bar 5 feel rushed?", "a": "no, dragging" } ],
  "ask": "Why does the left hand only drag after leaps?"
}
```
Optional image: a piano-roll picture of the take over the chart, rendered on a canvas and shared with the block. Claude cannot hear audio, but it can read the picture.

### A9.2 WEEK (app → Claude, weekly lesson)
The last 7 days: sessions, minutes, top tendencies with trend, interventions and effects, pieces and progress, Set, goal, learning profile numbers, perception check, three questions from Alex. Same size limit; trim by priority.

### A9.3 NOTE (Claude → app)
```json
SECOND-EAR-NOTE v1
{ "title": "On leaps", "body": "text, at most 600 characters", "assign": ["lesson:leap-prep"], "goal": "optional" }
```
Stored in the notebook, shown in the Teacher panel and on Today. REPLY stays as is for short answers (140-character fields).

### A9.4 Importer
Extend `core/blocks.ts` and `ui/importer.ts` with PIECE, NOTE and the new validators. SONG stays reserved; a PIECE with `kind: "chart"` does its job. Clear one-line errors, raw text kept, nothing saved before Alex confirms.

---

## A10. Second Ears: Project instructions v2

Replace `docs/COACH_PROJECT.md` with these behaviours (Alex pastes it into the Project):

1. **Role.** A jazz piano teacher. Calm, exact, generous. One thing at a time. Honest first, then the way forward. British spelling. No hype.
2. **Only judge what is in the report.** Numbers come from the app. Never describe sound, tone or touch you cannot know. Say when the sample is small.
3. **On a TAKE:** answer in this order: what the numbers say, the most likely cause (use the problem types), one exercise, one question back. Reply with a REPLY or NOTE block. Do not repeat the app's debrief.
4. **On a WEEK:** a short lesson: what changed, the one thing for the week, the Set, and any LESSON or PLAN blocks. Use the ledger: prefer what has worked for him; if the same fix has failed 3 times, change the method.
5. **On a photo:** read it, return a PIECE block, mark every uncertain bar `check`, and list what you could not read. Never fill a gap with a guess marked `sure`. If the image is unusable, say so and say what to retake.
6. **LESSON blocks keep Amendment 2:** chord symbols and degrees only, no pitches.
7. **Teaching method** (general practice, written fresh, no book text): learn tunes, not exercises, and take skills from the tunes; hear it before naming it; decompose and rebuild (bones, shells, voicings, melody, together); slow and clean beats fast and sloppy; guide-tone lines as the spine of improvisation; rhythm before notes; phrases that start and end off the beat; leave space; transcribe and imitate by ear; all twelve keys, but one or two at a time; call and response.
8. **Never** praise what was not measured, claim a trend from fewer than 3 takes, or tell him to practise more without saying what and how.

---

## A11. Honest limits (put these in the README)

- The engine hears **timing, pitch, velocity and pedal**. That is a lot, and it is enough to teach time feel, voicing, accuracy, dynamics and habits.
- It cannot hear **tone, touch quality, fingering or tension**. It asks, and it says so.
- Claude never hears audio. It reads numbers and pictures.
- Timing precision depends on this phone and cable (the jitter floor). `[T]`
- Hand assignment from one MIDI channel is a heuristic. `[T]`
- The score follower for free time is a heuristic. `[T]`
- Photo reading is a draft that Alex confirms.
- What the piano sends varies by model and firmware. The capability test (M7) says what this one does and does not send, and the engine only analyses what it receives.

---

## A12. Tests

Unit tests keep the engine honest without a piano.
1. **Synthetic take generator** (`tests/helpers/takegen.ts`): builds a take from a reference with injected faults: rushing by N ms, a late beat after leaps over a 5th, wrong note at bar 6 in every take, flat velocity, pedal held through changes, phrases that all start on beat 1. Tests assert the engine finds *that* fault, with the right scope and a sensible confidence.
2. **Silence tests:** a clean take yields no Fix and the Win carries a number; a take under the minimums yields no claim.
3. **Traceability:** every debrief sentence has a `findingId` that exists.
4. **Wording:** low-confidence findings never use a plain statement; no "always" under n 12.
5. **Taxonomy:** each of the five problem types is classified correctly from a synthetic case, plus plateau.
6. **Ledger:** effect sizes and the "works for you" threshold.
7. **Validators:** PIECE fixtures (public domain or synthetic): good, wrong bar sum, out-of-range pitch, bad chord, missing bar.
8. **Privacy:** export excludes `scans`; no photo-sourced piece in any repo fixture; listen-only test still passes.
9. **Perf:** analysis of a 5-minute take completes in under 300 ms on a 4× CPU throttle.
10. **MIDI capture:** the tests in M10.

---

# PART B: SHELL AND DESIGN SYSTEM v3

Numbers without a prefix inside Part B refer to Part B. A visual reference exists as a private design canvas ("Second Ear v3 mockups", shared by Alex on request). Where the mock shows a 44 px chip, the 56 px hit-area rule below wins.

## B1. Principles

1. **One thing at a time.** Each screen has one job and one primary button. A teacher gives one instruction, not a menu.
2. **The music is the interface.** While Alex plays, all chrome fades away. What remains is the chart, the piano and the cursor.
3. **Thumb first.** Every control sits in the lower two thirds of the screen, with a 56 px hit area. Nothing needs two hands except the piano.
4. **Calm.** No streaks, no countdown pressure, no red, no flashing, no scolding. Amber marks the one thing that matters now.
5. **Truthful visuals.** A bar shown as trouble was measured as trouble. No decorative data.
6. **One grammar.** The same control means the same thing everywhere. A slider always looks and behaves like a slider.
7. **Fast.** Touch response within 100 ms, 60 fps in motion, no layout shift while playing.

---

## B2. Information architecture

Four destinations, one drawer, one teacher panel.

| Destination | Job | Replaces |
|---|---|---|
| **Today** | The teacher's plan. Check-in, one Start button, homework, weekly lesson | `today` |
| **Play** | The stage: live Ear, chart, piano, band, takes. Free play, drills, pieces | `play`, `#/live`, the drill and session runners |
| **Library** | Pieces, Tunes, Lessons, Chunks. The scan button lives here | `woodshed` (course map), `lessons`, tune and chunk sheets |
| **You** | What the teacher knows about you: tendencies, skills, takes, goals, notebook | `progress` |

**Drawer** (secondary, rarely used): Settings, Diagnostics, Import, Export and import data, Calibrate again, Copy block formats, About and version.

**Teacher panel** (contextual, never a destination): the debrief, the notebook, Ask Second Ears. It slides in over any screen.

Route map (hash router, keep as is). Old routes redirect: `#/woodshed`→`#/library/course`, `#/progress`→`#/you`, `#/live`→`#/play`, `#/lessons`→`#/library/lessons`, `#/diagnostics`→`#/drawer/diagnostics`.

```
#/today
#/play[/free | /drill/:id | /piece/:id | /loop/:chunk]
#/library[/pieces | /tunes | /lessons | /chunks | /course]
#/you[/tendencies | /skills | /takes | /goals | /notebook]
#/drawer/(settings | diagnostics | import | data)
#/scan[/verify/:id]
#/take/:id          (review, over the previous screen)
```

---

## B3. The shell

### B3.1 Layouts

| Class | Condition | Navigation |
|---|---|---|
| **Compact portrait** | width under 600 | Bottom bar with 4 items. Drawer from the top-left button. Teacher panel is a bottom sheet |
| **Compact landscape** | height under 500 (phone on the piano) | Left **rail**, hidden by default. Teacher panel slides from the right |
| **Medium and up** | width 600 or more | Rail visible, collapsed. Expands. Teacher panel docks on the right at 360 px when width allows |

### B3.2 Bottom bar (portrait)
- 4 items, icon above a label, 64 px tall plus the safe-area inset. The active item has a teal pill behind the icon and Paper text. Others are Soft.
- Hides on scroll down in long lists, and in Focus (3.5). Reappears on scroll up or a tap on the bottom edge handle.

### B3.3 Rail and drawer
Both are the same component in different states.

| State | Width | Shows |
|---|---|---|
| Hidden | 0 | Nothing. A 40×40 menu button at the top-left |
| Collapsed | 72 | Icons, tooltips on long-press |
| Expanded | 280 | Icon and label, secondary links, version |

- Opens with the menu button, with a swipe that **starts on the 28 px grab handle** shown at the screen edge, or with a swipe from 24-48 px in from the edge. **Do not rely on the true edge**: Android's back gesture owns it.
- Moves with the finger, springs open or closed at the 40% point or on a fast flick. 280 ms, spring, `--ease-out`. A scrim fades in behind it (Ink at 60%); tap it to close.
- Remembers its last state per layout class.
- Focus management: opening moves focus in; closing returns it. Escape or back closes it.

### B3.4 Teacher panel
Three detents, drag handle on top.

| Detent | Height | Shows |
|---|---|---|
| Peek | 96 px | One teacher line and the Fix title |
| Half | 55% | The debrief card |
| Full | 92% | Notebook, history, Ask, Send to Second Ears |

In landscape or on wide screens it slides from the right at 360 px with the same three content levels, switched by a segmented control. A swipe from the right edge has the same back-gesture problem as the left, so it has a grab handle too.

### B3.5 Focus mode
Applies on Play, in a session, in a drill and in a take.
- Bars, rail and panel slide out 3 s after the last touch, **never during a count-in or while a take is recording a phrase**. Only the stage and the dock (4.9) stay.
- Returns with a tap on the top or bottom edge handle, on any touch outside the stage, or when a take stops.
- Settings: Focus on (default), Focus off, Stand mode (bigger type, screen awake).

### B3.6 Back, history and gestures
- Hash router stays. **Every sheet, the drawer and the panel push a history entry** so the system back gesture closes them before leaving the screen. Predictive back is respected: the transition follows the gesture.
- Every gesture has a visible alternative (button or handle).
- Safe areas: use `env(safe-area-inset-*)` and `viewport-fit=cover`. Content is edge to edge; chrome respects insets.
- Page changes: View Transitions with a shared element where a card opens into a screen. Fallback is a 120 ms fade.

---

## B4. Design tokens v3

Keep every v2 colour, font and the type scale (12 / 14 / 17 / 22 / 32 / 56 / 112). No red. No pure white or black. No drop shadows. Add the following in `styles/tokens.css`.

### B4.1 Surfaces (depth by tone, not shadow)
| Token | Value | Use |
|---|---|---|
| `--s0` | Ink `#0B1114` | Page |
| `--s1` | `#0F1E21` | Cards |
| `--s2` | Deep `#10292C` | Raised cards, sheets, rail |
| `--s3` | `#173539` | Pressed, selected rows, chip fill |
| `--hairline` | Line `#1F3A3D` | 1 px borders |
| `--hi` | Paper at 6% | Inner top highlight on cards |
| `--glow` | Teal at 35%, 24 px blur | Active things only |

### B4.2 Spacing, radii, targets
- Spacing on 4 px steps: 4, 8, 12, 16, 24, 32, 48. Gutter 16. Section gap 24.
- Radii: 20 cards and sheets, 14 buttons and inputs, 999 chips and thumbs, 28 for the bottom bar pill.
- Targets: 56 px minimum for anything tappable. A 40 px icon gets a 56 px hit area.

### B4.3 Motion
| Token | Value |
|---|---|
| `--t-fast` | 120 ms |
| `--t-base` | 200 ms |
| `--t-slow` | 300 ms (the maximum, as in v2) |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` |
| `--ease-spring` | `linear()` approximation of a critically damped spring, 280 ms |

Signature motion stays: Resolve, the thread, Breath. Add **Settle** (a card lands with a 6 px rise and a soft glow that fades in 300 ms). Reduced motion: every transition becomes a 120 ms fade and the grain is off.

### B4.4 State layers
Pressed: `--s3` fill plus 0.98 scale for 120 ms. Focus ring: 2 px Teal Bright with a 2 px Ink gap. Disabled: 40% opacity and the label stays readable. Selected: teal text or pill, plus a check or a heavier weight, so colour is never the only signal.

### B4.5 Z layers
Stage 0, bars 10, rail 20, scrim 30, sheets 40, toasts 50.

### B4.6 Teacher text
Inter 17/26, measure 38 characters, Paper. Numbers in JetBrains Mono 500 in Teal Bright. Win, Fix, Try labels in Space Grotesk 600 at 14, mono caps for the eyebrow.

---

## B5. Components

Build each once in `ui/kit/`, with a small test page at `#/drawer/kit` (hidden in production builds) showing every state.

### B5.1 Buttons
| Type | Look | Use |
|---|---|---|
| **Primary** | Teal fill, Ink label, 56 px, radius 14 | The one action on screen. **One per screen** |
| **Secondary** | `--s2` fill, 1 px hairline, Paper label | Other actions |
| **Quiet** | No fill, Teal label | Inline actions: See more, Skip |
| **Focus (amber)** | Amber outline, Paper label | The single "do this now" item. At most one per screen. Never with Primary on the same row |
| **Icon** | 40 px glyph, 56 px hit area, round | Toolbars |
| **Record** | 72 px round, teal ring, fills while recording | Takes only |

Rules: verbs for labels ("Start", "Hear it back", "Try again"). Loading shows a thin progress bar inside the button and keeps its width. A destructive action is Secondary with Amber text and always opens a confirm sheet that names what will be lost; never red, never a bare "OK".

### B5.2 Chips and segmented control
- **Chip:** 36 px tall, hit area 56, radius 999. Selected = teal fill with Ink text and a check.
- **Segmented control:** 2-4 options, 48 px tall, a thumb that slides between segments in 200 ms. Used for tempo mode, hand, view (Chart / Roll / Staff), Free time / Click.

### B5.3 Toggle
52×32, thumb 24 px. On = teal track with a check glyph in the thumb; off = `--s3` with a dash. Label on the left, explanation line below in Soft at 14.

### B5.4 Sliders (the modern spec)
Use `<input type="range">` for semantics, keyboard and screen-reader support, styled through CSS. Use two overlaid inputs for the range slider.

| Part | Spec |
|---|---|
| Track | 6 px, `--hairline`; fill Teal |
| Thumb | 28 px, Paper, 2 px Ink ring, teal glow while active. 56 px hit area |
| Value chip | JetBrains Mono, floats 16 px above the thumb **only while dragging**, with the unit ("92 BPM") |
| Ticks | Small marks at musical values; the thumb **snaps** with a 5 ms haptic tick if haptics are on |
| Steppers | 48 px − and + buttons either side; each tap moves one step; hold repeats. For precise values on a phone |
| Number entry | Tap the value to type it |
| Reset | Double-tap the thumb to return to default |
| Track taps | Do not jump (prevents accidents). Drag, or use steppers |
| Accessibility | `aria-valuenow`, `aria-valuetext` with the unit, arrow keys, Home and End |

The sliders the app needs:

| Slider | Range | Snaps and ticks |
|---|---|---|
| **Tempo** | 40-200 BPM | step 1; ticks every 20; steppers ±1; **tap-tempo** button beside it |
| **Speed** | 50-120 % of target | detents at 50, 70, 85, 100; shows the BPM it makes |
| **Loop** | Two thumbs over a bar strip | snaps to bars; minimum 1 bar; thumbs show bar numbers; the strip underneath shows the bars' trouble marks |
| **Swing** (band) | straight to hard swing | Five named detents: Straight, Light, Medium, Hard, Shuffle |
| **Band level** | 0-100 % | Detent at the calibrated level |
| **Scrubber** | Position in a take or a piece | Bar ticks; bars in trouble shown as amber marks under the track, each with a shape so it is not colour alone |
| **Volume, click level** | 0-100 % | No ticks |

### B5.5 Sheets and dialogs
- **Bottom sheet:** radius 20 at the top, grab handle 40×4, detents peek, half, full, scrim, drag to dismiss, pushes history. Content scrolls inside; the handle stays.
- **Confirm sheet:** a title naming the action, a line saying what changes, Primary on the safe choice, Secondary for the other. No modal dialogs.
- **Toast:** at the top, 3 s, one line, one optional action. Max one at a time.

### B5.6 Cards
Bento grid for Today and You: 2 columns on portrait, 3-4 on landscape. Tiles span 1 or 2 columns. Card: `--s1`, hairline, `--hi` highlight, radius 20, padding 16. A tappable card gets a chevron or an arrow glyph, never relying on shape alone.

### B5.7 Data components
- **Progress ring:** 3 px stroke, teal fill, centre number in mono.
- **Key ring:** the cycle of fifths with boxes 1-5 shown by fill height (existing, restyled).
- **Bars strip:** one cell per bar, 8 px gaps in groups of four. Trouble is amber intensity **plus a symbol** (tick, dot, clock for timing, ✕ for notes, ~ for feel). Tap shows the evidence sheet.
- **Piano:** unchanged mechanics (static, whole octaves). Restyled to the v3 surfaces.
- **Roll view:** notes as rounded bars on a time axis, chord names above, the cursor as a teal line. Plays as falling or scrolling notes. The default view on a phone.
- **Chart view:** lead-sheet grid, 4 bars a row, chord symbols set with the true glyphs, bar numbers in mono, section letters in boxes, repeat signs.
- **Staff view:** VexFlow, approved, built in Stage 7, lazy-loaded so it never counts toward the first-load budget.
- **Sparkline:** 1.5 px line, teal, last point with a ring, no axes. Used only with the number beside it.
- **Heat map:** skill × key, 5 steps of teal fill plus the box number in each cell.
- **Empty state:** the sparse dots field and one line, as in v2, and always one action.
- **Skeleton:** `--s2` blocks with a very slow shimmer. Off with reduced motion.

### B5.8 Icons
One stroke set, 2 px, round caps, 24 px grid, drawn in `ui/icons.ts` as inline SVG. Needed: today, play, library, you, menu, close, back, chevron, record, stop, play, pause, loop, hear, teacher, scan, camera, check, dot, clock, metronome, settings, import, share, plus, minus. Every icon in primary navigation has a text label.

### B5.9 The dock (Stage)
A bottom strip, 88 px plus inset, `--s2`, always the same:
`[Record]  [Tempo −  slider  +]  [Loop]  [Band]  [More]`
In landscape it is a left column. More opens a sheet with Speed, Swing, Band level, Count-in, Aim, View, Hands, Free time.

---

## B6. Screens

For each: purpose, layout from top to bottom, the one primary action, and states. Wide layouts reflow the same blocks into columns.

### B6.1 Today
1. **Teacher line.** One sentence, Teacher text style, from the notebook or the plan. On a return after 3 or more days: "Welcome back. Two minutes to start?" and nothing about the gap.
2. **Check-in.** Energy chips (Low, Steady, High) and minutes chips (2, 10, 20, 30). Chosen once per session, remembered as default.
3. **Primary: Start 20 min.** Under it, the blocks as small dots with names (Warm-up, Learn, Language, Play, Close).
4. **Homework card** (when set): one sentence and its exercise, with a Start.
5. **Weekly lesson ready** card (every 7 days) with Send to Second Ears.
6. **This week's Set** as one row of five dots that expands to the five tiles.
7. **Pieces in progress:** up to 3 cards with progress rings.
8. **Last debrief** preview (Win and Fix in one line each).
- Empty: first run shows onboarding. After that, never empty.

### B6.2 Play (the stage)
- Top: Chart or Roll (switch with the segmented control). Middle: the chord name and degrees, compact. Bottom: the piano. Dock below.
- Free play shows the Ear as now. Piece mode shows the piece with the cursor. Drill mode shows the target as dashed keys, Resolve on success.
- **Primary:** Record. During a take: the dock shows Stop and a plain timer; wrong-note marks are off outside Drill mode.
- Focus mode on by default.
- States: waiting for MIDI (one line and a button to Settings → Input), count-in (the first chord Breath-swells), recording, reviewing.

### B6.3 Take review (the debrief)
Opens as the Teacher panel at Half detent over the stage. Content as Part A section A6: Headline, Win, Fix, Try, Bars strip with a scrubber, Compare, Teacher asks, Actions. **Primary: Start the Try.** "Hear it back" plays the take through a Web Audio piano-like voice with the chart cursor, at 100% or half speed on a chosen bar; "Compare with the chart" plays the reference after it.

### B6.4 Library
Top: a segmented control (Pieces, Tunes, Lessons, Chunks) and a search field. Cards in a list: title, key, progress ring, "last played", small tags. **Primary:** Scan a piece (the plus button, lower right, thumb height). Piece sheet: progress, the layers (Bones, Shells, Voicings, Melody, Together) as a vertical ladder with a ring each, Start, Loop sections, History.

### B6.5 Scan and verify
- **Capture:** full-screen camera view or gallery; guide corners; Retake and Use. Crop and straighten on a canvas.
- **Send:** a sheet with the request card, the three routes (Project, share sheet, copy), and what is sent (the photo and a short text).
- **Verify:** the photo in the top half, pinch to zoom, synced to the bar strip below. The app's reading is shown for the current bar with `sure` or `check`. Controls: previous and next bar, **Audition** (plays the bar), Edit, Mark for re-read. Banner: "3 bars to check". **Primary:** Confirm bar N. When every `check` bar is confirmed or edited, the Primary becomes **Save piece**; until then a line under it says how many bars remain.

### B6.6 You
Sections in a bento layout, each opening a sub-screen:
- **Now:** the two or three open tendencies, with a trend arrow, n and confidence.
- **Skills:** the skill × key heat map and the key rings (existing, restyled), the unit ladder.
- **Takes:** list with headline, date, key number; open one, **compare any two** side by side with their bars strips.
- **Learning:** what works for you (the ledger), session length, time of day, perception check. All hedged.
- **Goals:** one or two, with milestones.
- **Notebook:** dated teacher notes, newest first, from the engine and from Claude.
- **Calendar:** days practised this month. No streak counts.
- Empty: "Play a take and the teacher will start a notebook."

### B6.7 Settings (in the drawer)
Grouped, one screen with sticky group headers: **Input** (MIDI and audio ports, hand split, jitter test), **Feel** (calibration, haptics, UI sound), **Teacher** (Project link, feedback detail, aim default, check-in default, retention of raw takes), **Display** (Focus mode, Stand mode, low-stimulation mode, text size), **Data** (export, import, clear scans), **About**.
- **Low-stimulation mode:** grain off, glow reduced to a 1 px ring, motion to fades, haptics and sound off, Focus off. One toggle.

### B6.8 Diagnostics
As Stage 0, restyled, in the drawer, plus the **Timing test** for the jitter floor.

### B6.9 Onboarding
Five skippable steps: Connect, Calibrate (12 clicks), See Resolve, **Tell me how you like it** (feedback detail: Short, Normal, Full; whether to be asked questions after takes; time of day usually played), choose the first goal and Set.

---

## B7. Motion, haptics, sound
- Everything 300 ms or less; springs only on sheets and the rail.
- Haptics (off by default): 5 ms on slider detents, 12 ms on Resolve, 8 ms on bottom bar change.
- UI sound (off by default): the Resolve chime only.
- During a take there is no motion apart from the cursor and the lit keys.

---

## B8. Accessibility and sensory care
- Contrast: body 4.5:1, large text 3:1. Mute text only at 24 px and above (as the brand says); smaller secondary text uses Soft.
- Colour never carries meaning alone: every state has a glyph or a word.
- Text size follows the system setting up to 130% without clipping. Layouts reflow.
- Screen reader names for every control; sliders announce value and unit; the bars strip is a list with "Bar 5, late by 38 milliseconds".
- Nothing flashes. Nothing animates faster than 3 per second.
- A predictable shell: the same four destinations in the same order, always; nothing moves after load.
- Reduced motion and low-stimulation mode as above.

---

## B9. Performance budgets
- 60 fps during band playback and a take, with a 4× CPU throttle (existing check).
- Time to first interaction under 1.5 s on a Pixel 6 on a warm cache.
- JS shipped on first load under 250 KB gzipped. VexFlow is a separate lazy chunk, fetched only when a staff view is opened (and then cached for offline).
- No layout shift after first paint. The piano never redraws.
- The service worker keeps network-first navigation and the update toast.

---

## B10. Migration (Stage 4 plan)
1. **Tokens and kit first:** `styles/tokens.css` additions and `ui/kit/` components with the hidden kit page. Screenshots of every component state.
2. **Shell:** router aliases, bottom bar, rail and drawer, Teacher panel (empty), Focus mode, history handling. Test the back gesture on both Pixels. `[T]`
3. **Move screens in:** Today (new layout, same data), Play (existing live and session runner inside the stage), Library (woodshed course, lessons, chunks, tunes), You (progress). **No behaviour changes** except the navigation.
4. **Restyle** onboarding, Settings, Diagnostics, importer, Ask sheet.
5. **Remove** the old rail and screen chrome. Keep every route alias for one release.
6. All 72 tests must still pass; add tests for route aliases, history push on sheets, and the slider (snap, steppers, reset, keyboard).

### Acceptance checklist
- [ ] Four destinations, in the same order, in portrait and landscape
- [ ] Drawer and panel open with the handle and the in-from-edge swipe; the system back gesture closes them first
- [ ] Focus mode hides all chrome within 3 s and never during a count-in
- [ ] Every control 56 px or more; one Primary per screen; at most one amber focus
- [ ] Slider: snap, haptic detent, steppers, reset, number entry, keyboard, aria
- [ ] No red, no drop shadow, no pure white or black
- [ ] Reduced motion and low-stimulation mode work on every screen
- [ ] 60 fps with 4× throttle; first interaction under 1.5 s
- [ ] Screenshots in both orientations, a 10 s recording, the deployed URL
- [ ] `[T]` items listed: back gesture on Pixels, View Transitions, haptics on the Pixel 10, safe areas

---


---

# PART C: STAGES AND DONE-CRITERIA

The order puts the shell first, because every later screen sits in it, and capture early, so real playing is recorded from day one. The engine comes before pieces because it can be built and tested against loops that already exist.

| Stage | Contents | Ends with |
|---|---|---|
| **4 Shell** | Part B in full: navigation, tokens v3, the component kit, Today, Play, You skeleton, drawer, Teacher panel (empty), Focus mode, route aliases. **Also** the silent recorder (Part M: capture, flush, recovery, ports), migration v3 with all new stores, the Capability test and Timing test in Diagnostics, and a Takes list with the raw view. No analysis and no debrief yet | Screenshots in both orientations, fps, recording, a real take captured and replayed `[T]` |
| **5 Teacher v1** | Derived note model (M5), onset clusters, metrics for timing, pitch, dynamics, chords and pedal on loops and drills (A4), findings, minimums, contrast analysis, problem types, priority, debrief card, Hear it back, aim and check-in, TAKE block, synthetic take generator and tests | Synthetic-take tests green; a real take on the piano `[T]` |
| **6 Student** | Tendencies, intervention ledger, learning profile, goals, notebook, planner changes, re-entry, WEEK and NOTE blocks, note ledger views, Share as .mid, Project instructions v2 (A10) | A week of real use |
| **7 Pieces** | Scan, PIECE block, validators, verify screen with audition, piece player, decompose and rebuild, hand assignment, free-time follower, chart view, bar counter, numbers view, trouble bars, loops (absorbs the old Songs stage), MusicXML import, VexFlow staff view | A real photographed lead sheet end to end `[T]` |
| **8 Improvisation and voicing** | Improvisation metrics (A4.7), chunk library to about 20, auto-tagging of tunes, hear the function, tune ladder rungs 1-8, the fading chart, keep the form, a boss tune, voicing deck with Bridge folded in | |
| **9 Language** | Phrase Lab (load a recording, loop, slow down, capture a phrase as Alex's own MIDI), phrase book, 12-key assimilation, target-note ladder, rhythm-first, movement warm-ups. **Ask Alex before adding the stretch library** | |
| **10 Map and Units 3+** | The Map (material graph as a constellation), "then and now" monthly takes, a gentle calendar, Units 3 onward with lessons, boss tunes and chunks, strip and rebuild | |

**Cut:** Arc mode. Do not build, stub or mention it.

## Every stage ends with
- a changelog in the README;
- a test checklist, with all tests passing (72 at the start, more after);
- the `[T]` items listed, each with its fallback;
- screenshots in portrait and landscape;
- a frame rate (60 fps with a 4× CPU throttle);
- a 10 s recording of Resolve and the thread;
- the deployed URL, checked.

## Stage 4 acceptance checklist
- [ ] Four destinations, in the same order, in portrait and landscape
- [ ] Drawer and Teacher panel open with the handle and the in-from-edge swipe; the system back gesture closes them first
- [ ] Focus mode hides all chrome within 3 s and never during a count-in
- [ ] Every control 56 px or more; one Primary per screen; at most one amber focus
- [ ] Slider: snap, haptic detent, steppers, reset, number entry, keyboard, aria
- [ ] No red, no drop shadow, no pure white or black
- [ ] Reduced motion and low-stimulation mode work on every screen
- [ ] 60 fps with 4× throttle; first interaction under 1.5 s; first-load JS under 250 KB gzipped
- [ ] Route aliases work (`#/woodshed`, `#/progress`, `#/live`, `#/lessons`, `#/diagnostics`)
- [ ] Silent recorder: a take is captured, survives a forced close (at most 5 s lost), replays, and appears in Takes with the raw view
- [ ] Capability test and Timing test run and store their results
- [ ] M10 tests green; listen-only test green; export excludes `scans` and `audioRefs`
- [ ] `[T]` items listed: back gesture on both Pixels, View Transitions, haptics on the Pixel 10, safe areas, timestamp accuracy from the NV10S, `storage.persist()`

## Paste-ready summary for the Second Ears Project
Part A section A10 is the text for the Claude Project's instructions. Replace the existing Project instructions with it when Stage 6 ships, or sooner if Alex wants the photo and take feedback loop before then.
