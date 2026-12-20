# Second Ear

A personal practice and composition coach that listens to a piano and synth rig over USB (MIDI and audio). A jazz piano practice coach, following the chapter order of Mark Levine's *The Jazz Piano Book*.

Home is **Today**: this week's Set (Chapter · Tune · Chunk · Phrase · Keys) and one Start button. It is an installable web app (PWA) for Chrome on Android. It is **listen-only**: it never sends MIDI. It makes no network calls after the first load.

**Status: Stage 8 plus Play-along and multi-page scanning, both added at Alex's request.** Master Spec Stage 9 (Phrase Lab) has not started. The build is governed by [`docs/SPEC.md`](docs/SPEC.md) (Master Spec v5); the older brief is [`docs/BRIEF.md`](docs/BRIEF.md).

## Use it

Open the deployed URL in Chrome on the phone, then use the menu's **Add to Home screen** (or **Install app**). After the first load it works offline.

- Deployed URL: `https://toronado84.github.io/Doremidi/` (the path is case-sensitive)

## Build and deploy (computer only)

```sh
npm ci
npm test         # unit tests (Node's built-in runner, no extra dependency)
npm run dev      # local dev server
npm run build    # type-check and build into dist/
```

Every push runs the tests, builds, and publishes `dist/` to the `gh-pages` branch (`.github/workflows/deploy.yml`).

**One-time GitHub setup:** repository **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages`, folder `/ (root)` → Save.**

App icons are rendered from `public/icon.svg` with `node scripts/make-icons.cjs` (uses the Playwright that is already installed; it is not a project dependency).

## Dependencies

| Package | Use | Licence |
|---|---|---|
| `idb` | small IndexedDB wrapper | ISC |
| `vexflow` | the staff view (Stage 7); a separate lazy chunk, fetched only when a staff view is opened and cached after that | MIT |
| `vite` (dev) | build and dev server | MIT |
| `typescript` (dev) | type checking | Apache-2.0 |

Fonts are self-hosted from Google Fonts (all SIL Open Font License 1.1): Space Grotesk 600, Inter (variable), JetBrains Mono 500. Latin subset only: musical symbols such as ♭ and ♯ fall back to the phone's system font.

No framework: there are a handful of screens, and live views redraw with `requestAnimationFrame`.

## Layout

```
src/
  core/      pure logic, unit-tested: notes, MIDI parsing, clock, settings and channel roles, formatting,
             chord symbols, chunks, the weekly Set, the block importer, the day planner, the material graph
  io/        browser APIs: Web MIDI (listen-only), audio input and meter, wake lock, battery
  store/     IndexedDB: versioned migrations, export/import
  screens/   Today, Play, Woodshed (course map and session runner), Lessons, Onboarding, Progress, Settings, Diagnostics
  styles/    tokens.css (the design system), app.css
  sw-template.js   service worker; vite.config.ts fills in the precache list
tests/       node --test
```

## Rules the code enforces

- **Listen-only.** `requestMIDIAccess({ sysex: false })`, inputs only. `tests/listen-only.test.ts` fails if any code in `src/` touches MIDI outputs, calls `send()`, or asks for SysEx.
- **Port choice.** By default the app listens to every input except the L6max "Mixer Control" and "L6 Editor" ports, so the Kawai direct and the L6max "MIDI I/O Port" both work with no setup. Settings can narrow it to one port, remembered by id and by name. Rescan re-requests MIDI access for devices plugged in after launch.
- **Kawai NV10S.** Sustain (CC64, half-pedal values treated as down at 64+) and sostenuto (CC66) both keep notes sounding. A Program Change straight from the piano (changing its sound) is labelled "from the piano", not a Digitakt pattern change; through the L6max the two cannot be told apart.
- **Channel roles depend on the message type.** The NV10S sends on channel 1 by default, the same channel the Digitakt uses for pattern Program Changes. Notes on ch 1 count as the player; a Program Change on ch 1 counts as a pattern change.
- **Export/import** moves all progress between phones as one JSON file. Each phone keeps its own MIDI and audio input choice.
- **Never notes from Claude.** Lesson blocks name chord symbols and degrees only. A step carrying `notes`, `midi`, `note_names` or `pitches` is refused, and every degree must belong to its chord. The app works out the notes (`core/symbols.ts`).
- **Pieces and scans stay on the phone.** Melodies may be stored, read from Alex's own score and confirmed by him. `pieces` and raw takes are exported; `scans` and `audioRefs` never leave the phone and are left out of exports and imports (`store/db.ts`, tested). The app uploads or shares nothing except on Alex's tap. Test fixtures use public-domain or synthetic bars only.
- **Lossless capture.** Every MIDI message from the player input is stored exactly as received; filtering happens only when reading.
- **One thing at a time, and calm.** One Fix in a debrief, the rest behind "More". No streaks, countdowns, red, flashing or scolding; amber marks the one thing that matters.
- **Honest feedback.** Every engine sentence maps to a finding with numbers, n and confidence, and the wording scales with confidence. The engine never comments on what MIDI cannot see.
- **No book content.** Chapters are referenced by number and title, with Alex's own page number. Tunes are titles only.
- **Strict type scale.** 12 / 14 / 17 / 22 / 32 / 56 / 112 px, as tokens; no drop shadows (a teal glow on active elements and a 1 px inner highlight on cards).

## Honest limits

- The engine hears **timing, pitch, velocity and pedal**. That is enough to teach time feel, voicing, accuracy, dynamics and habits.
- It cannot hear **tone, touch quality, fingering or tension**. It asks, and it says so.
- Claude never hears audio. It reads numbers and pictures.
- Timing precision depends on this phone and cable (the jitter floor). `[T]`
- Hand assignment from one MIDI channel is a heuristic. `[T]`
- The score follower for free time is a heuristic. `[T]`
- Photo reading is a draft that Alex confirms.
- What the piano sends varies by model and firmware. The capability test says what this one does and does not send, and the engine only analyses what it receives.

## Untested hardware behaviour `[T]`

| # | Question | Where it is handled | Fallback |
|---|---|---|---|
| 1 | Do the Pixel 6 and Pixel 10 act as USB MIDI hosts for the L6max and the NV10S? | Diagnostics → MIDI input | Direct USB to the NV10S (Stage 0 fallback) |
| 2 | Does the L6max forward MIDI clock to USB? | `core/clock.ts`, Diagnostics → Clock | "NO CLOCK" after 1 s; visual metronome at the Settings tempo (Stage 1+) |
| 3 | Does Chrome on Android see the L6max Stereo mix as a stereo input? | `io/audio.ts`, Diagnostics → Audio shows the channel count it really got | Mono analysis (Stage 5 only needs loudness and brightness) |
| 4 | What does Android call the L6max MIDI ports? | `core/settings.ts` `classifyPort` | Manual choice in Settings, remembered |
| 5 | Pixel 6 battery drain while hosting USB | `io/battery.ts`, in the Diagnostics report | A charging USB hub later |
| 6 | Does `claude.ai/new?project=…&q=…` open inside the Project in the Claude app? The `project` parameter is undocumented. | `core/askcard.ts`, Play → Ask Claude | Share sheet, then Copy |
| – | Digitakt II Program Change → pattern name (0 = A01, 17 = B02) | `core/format.ts` | Raw program number is always shown |
| – | Android may give a reconnected port a new id | `io/midi.ts` | Re-match by name |
| – | Chrome on Android may not notice a USB device plugged in after launch | `io/midi.ts` | Rescan button |
| – | NV10S: Bluetooth MIDI on may disable USB MIDI | Diagnostics hints | Turn Bluetooth MIDI off |
| 7 | Does the Digitakt send Start through the L6max? Clock timing needs a Start to know where beat 1 is | `core/clock.ts` `grid()` | Clock BPM shows "PRESS PLAY"; the app metronome gives a grid |
| 8 | Is USB MIDI timing from the NV10S tight enough for a 15 ms threshold? | `core/timing.ts` | Threshold is one constant; timing is advice, not a score |
| 9 | Does SECOND EAR appear in the Claude app's share sheet for a reply's text? | Stage 3 Share Target | Clipboard banner, then paste box |
| 10 | Is Request a lesson → Claude → block → app smooth on the phone? | Stage 3 | Timed and reported |
| 11 | Longest lesson block, and does share or clipboard cut it? | Stage 3 importer | Max block size set from the measurement |
| 12 | Pixel audio output latency for the band; Bluetooth headphones add 150-300 ms | `io/band.ts` shifts the grid by `baseLatency + outputLatency` | Phone speaker or a cable; latency check in a later stage if timing reads late |
| 13 | The NV10S's own sound and the phone band together: can Alex hear the band over the piano? | Settings → Band volume | Headphones from the phone, or the piano's volume down |
| 14 | Pitch-preserving slow-down on the Pixel 6: library, licence, CPU, quality at 50% | Stage 6 Phrase Lab | Signalsmith Stretch (MIT) first, SoundTouchJS (LGPL-2.1) second; ask before adding |
| 15 | Can Chrome on Android keep an audio file handle between sessions? | Stage 6 | A private on-device copy (OPFS), with consent; never exported |
| 16 | View Transitions API in the Pixels' Chrome | Stage 3 | Cross-fade |
| 17 | Map frame rate with 300+ nodes on the Pixel 6 | Stage 7 | Fewer nodes drawn; clusters |
| 18 | Web Audio (band plus a recording) alongside Web MIDI without glitches | Stages 4 and 6 | Band thinned while a recording plays |
| 19 | Tap calibration: do taps (screen or piano) give a stable offset on the Pixels, and does it make loop timing read right? | Onboarding step 2 → `settings.latencyMs`, added to the band grid | Settings → Calibrate again; the offset can be zeroed |
| 20 | Clipboard read permission in Chrome on Android, for the "block on the clipboard" banner | `screens/today.ts` | The Import button with a paste box |
| 21 | 60 fps on the Pixel 6 during playback. Headless Chromium measured 60 fps (longest frame 17 ms) with a 4× CPU throttle; the phone itself is unmeasured | Diagnostics → Frame rate, or `?fps` on any screen | Grain off, fewer glows |
| 22 | Haptic ticks (`navigator.vibrate`) on the Pixel 10 | Settings → Haptics (off by default) | None needed |
| 23 | Browser back gesture closes the drawer, a sheet and the Teacher panel first, on both Pixels | Stage 4 `core/overlays.ts` | The scrim tap and the handle |
| 24 | In-from-edge swipes do not fight Chrome's own edge back gesture (Pixel 6, Pixel 10) | Stage 4 shell | Edge handles (28 px) and the menu button |
| 25 | Safe areas and the bottom bar against the gesture bar on the Pixels | Stage 4 shell | `env(safe-area-inset-*)` padding |
| 26 | NV10S timestamp accuracy: does `event.timeStamp` over USB and over Bluetooth match what is played? | Diagnostics → Timing test (stores a jitter floor) | Quantise nothing; keep raw deltas |
| 27 | `navigator.storage.persist()` granted on the Pixels | You → Data | The export button; a reminder after a week |
| 28 | A real take captured on the NV10S, closed by force, and replayed through Web Audio | You → Takes | Raw view and export |
| 29 | 60 fps at 4× throttle on the Pixel 6: headless Chromium measured 51 fps (portrait) and 57 fps (landscape) while chords played, software-rendered; the phone itself is unmeasured | `?fps` | Grain off, fewer glows |
| 30 | Hand split: one split point (settings, default middle C) assigns hands from a single MIDI channel; does it match how Alex actually plays, especially left-hand notes above the split? | `core/teacher/hands.ts` | Move the split in Settings; hands are only used for hand findings |
| 31 | Do timing offsets read true on the phone? The grid start uses the Web Audio output latency plus the calibration offset; the loop's offsets are only as good as that and the jitter floor | Timing test, then `core/teacher/align.ts` | Calibrate again; findings under max(2 x floor, 15 ms) are never shown |
| 32 | Thresholds that are guesses (flat velocity range 14, upbeat accent 8, drift 3 BPM, hand sync 30 ms, low-interval limits) | `core/teacher/thresholds.ts` | One file to tune after a week of real takes |
| 33 | Does the debrief read right on the NV10S and the real pedal (CC64 switch or continuous)? | Debrief and `pedal.mode` | The raw view; send the take to Second Ears |
| 34 | Does the TAKE block survive the share sheet and the `q=` link (size, newlines)? | Debrief → Send to Second Ears | Copy, then paste into the Project |
| – | Kawai and Digitakt Program Changes both on ch 1 through the L6max | `app.ts` | Turn off the piano's Program Change transmit, or move the Digitakt's PC channel |

The **Copy report** button on Diagnostics copies a plain-text summary (ports, clock, Program Changes, audio settings, battery) that answers most of these.

## Changelog

### Stage 8 · Improvisation and voicing (20 Dec 2026)

Built to Master Spec v5, Part C Stage 8 only. Stage 9 (Phrase Lab, language) has not been started. Two follow-ups from Stage 7 came first; they are listed after the stage.

- **Improvisation metrics** (`core/teacher/metrics/improv.ts`, A4.7), for takes whose aim is **Improvise** (a new aim chip) over a chord grid: chord tones on beats 1 and 3, a 3rd or 7th at each change, approach notes and their targets, extensions by chord quality, notes outside the chord-scale and whether each resolved by step, rhythm vocabulary and its entropy, where phrases start, space, repeated interval shapes, a rut across takes (the same shape in 4 or more), contour. The engine reports findings only when there is enough to say (for example "Only 12 of 47 chord changes started on a 3rd or 7th", "All 9 phrases started on beat 1"). Each has an exercise. Without the Improvise aim nothing changes.
- **Keep the form** (piece player): the band plays your chart's chorus (`formGrid`, in roadmap order) for four choruses after a count-in, and records a take with that grid. The debrief now knows the chords of a piece, so timing, guide tones and the improvisation metrics all work on a piece. It adds one metric, whether you came back in on a chord tone at the top of each chorus. 4/4 only. A take stopped early is judged only on the bars actually played (this also fixes chunk loops stopped early).
- **The fading chart:** Full, Half (odd bars), Signposts (first bar of each four and section starts) and Gone, on the chart and numbers views. Tap a hidden bar to peek for two seconds.
- **The tune ladder, rungs 1 to 8** on the piece sheet: Hear it, Bones, Shells, Voicings, Melody, Together, Fade the chart, Improvise. You tick a rung; the teacher never does. A chart has no melody, so rung 5 counts as not applicable. The ring on the card is rungs out of eight.
- **Boss tune:** one piece at a time, set from its sheet; all eight rungs clear it. No fanfare.
- **Chunk library:** 12 new, 20 in all (blues bars 1-4 and 5-8, a dominant chain, minor with ♭VI, falling fifths, major-thirds cycle, ii-V to the relative minor, I-iii-vi-ii-V, minor i-iv vamp, Lydian lift, minor ii-♭II7-i, dominant vamp). Chord grammar is still limited to the four qualities the band can play.
- **Auto-tagging** (`core/tags.ts`): each piece's chord symbols are matched against the 20 chunks from all twelve tonics (so a tune that modulates is found too); a longer chunk hides the shorter ones inside it. Shown as tags on the card and as a "Found in this tune" list on the sheet, with a link that loops the chunk in the key it appears in. Done on the phone; nothing is uploaded.
- **Hear the function** (Library → Decks → Hear the function): a ii-V-I sets a key, then one chord plays alone and you name its job (I, ii, V, ♭VII7 and so on) from three, then six, then nine functions. The level rises after seven of eight right and never falls. No score, no streak, no timer.
- **Voicing deck, with Bridge folded in** (Library → Decks → Voicing deck): 20 cards (guide tones, shell 1-3-7, shell 1-7-3, rootless A, rootless B on four qualities) in the `bridgeCards` store. The card names a chord in a random key; you play it and the app checks the notes (the right pitch classes, nothing extra, the right note at the bottom). A right answer comes back after 1, 3, 7, 14 then 30 days; a wrong one, today. Each card carries its bridge: a line saying where that voicing lives, with a link that loops a matching chunk.
- **Pedals in the brief to Claude** (asked for): the TAKE block now carries a `pedal` object (sustain mode switch or continuous, presses, share, clean and blur counts, sustain range, sostenuto and soft presses) and the Project instructions and `coach-formats.md` explain CC64, CC66 and CC67 and what may and may not be said about them.
- **Scans: pinch and drag** (asked for): the crop sliders are gone. The scan screen has a frame you pinch to zoom and drag, with double-tap to zoom in, a Page / Wide / Whole shape picker, Rotate and Reset. The verify photo uses the same pinch and drag.
- **Staff legibility** (asked for): the staff draws at 1.6×, with the key signature, bar numbers and chord names above the bars, beams, and a "Hear it" and "Preview the whole piece" button on the import card and the verify screen.
- **Tests:** 198 pass (20 new: `tests/improv.test.ts`, `tests/stage8.test.ts`, one pedal test in `tests/teacher.test.ts`). All fixtures and takes are synthetic.
- **Measured:** keep the form (band, recorder, fading chart) and the piece player at 4× CPU throttle run at 60 fps in both orientations (worst frame 17 ms). A full 67 s Keep the form take over the synthetic tune, with notes sent by a script, ended in a debrief with the improvisation findings. Screens audit clean. Screenshots in both orientations and the 10 s Resolve and thread recording are in `docs/stage8-*`.

**Not built from Stage 8's list, and deviations, stated plainly**

- **The spec has no detail for several Stage 8 items** (hear the function, the ladder, the fading chart, keep the form, the boss tune, the voicing deck), so I wrote each from its name and the teaching method in A10. Tell me where you meant something else.
- **The ladder is ticked by you.** Rungs 7 and 8 are not proved by a take; the improvisation takes show the numbers, you decide when the rung is done.
- **The boss tune** is a flag on one piece, not a Unit boss from the course (Units 3 and on are Stage 10).
- **Keep the form** works in 4/4, plays the first two chords of a bar, and the band's comping is the same four-quality band as ever; a chord outside those (sus, dim, altered) is played as its nearest of the four.
- **Rut** looks at takes over the same chord grid only. **Approach, extensions and outside** judge notes against the four-quality chord scales (Ionian, Dorian, Mixolydian, Locrian); an altered or modal tune will show "outside" notes that are right for it.
- **Auto-tags** only find the 20 chunks and only where the chord symbols match exactly in quality; a tune written with extended chords is matched through its quality (Dm9 counts as a minor 7).

**`[T]` for this stage**

| # | Question | Fallback |
|---|---|---|
| 44 | Does Keep the form feel right at your tempo, and do the four choruses end where you expect? | Stop it yourself with "Stop and see the take"; change the speed first |
| 45 | Does the improvisation debrief name what you actually did? The thresholds (strong-beat chord tones under 50%, starts on a 3rd or 7th under 40%, fewer than 12% rests) are guesses | `core/teacher/thresholds.ts` and `analyse.ts`; tell me what felt wrong |
| 46 | Does the NV10S send the soft (CC67) and sostenuto (CC66) pedals, and is the sustain pedal on/off or continuous? | The capability test and the TAKE `pedal.mode` say what it really sends |
| 47 | Is pinch and drag on the scan frame smooth on the Pixel? | Rotate and Reset; the verify photo uses the same gesture |
| 48 | Do the ear and voicing decks sit at the right difficulty (levels of 3, 6, 9 functions; 20 cards)? | The level only goes up; skip a voicing card with Not now |

### Stage 7 · Pieces (20 Dec 2026)

Built to Master Spec v5, Part C Stage 7. Stage 8 (improvisation metrics, chunk library, voicing deck) has not been started.

- **Scan** (Library → Pieces → Scan a piece): the camera or the gallery through a native file input, then rotate and crop on a canvas (four sliders). The photo is kept in `scans`, which is never exported or imported.
- **Send:** a sheet with the request card and three routes: share the photo and request, open Second Ears with the request (attach the photo there), or copy. Nothing leaves the phone until you tap one.
- **PIECE v1** (`core/piece.ts`, `core/blocks.ts`): the block, the hand tokenizer (`E5/1 G5/.5 r/1 [C4 E4 G4]/2 ~Bb4/1/3`) and the validators from A8.3: each hand's lengths add up to the bar (a pickup may be short), pitches 21 to 108, chord symbols parse, bar numbers 1, 2, 3 once each in order, sections, endings and the roadmap point at real bars. A bar that fails any of it is flagged with the reason; an unmarked bar counts as `check`. Chromatic notes are shown, not failed. Documented in `docs/coach-formats.md` and the Project instructions.
- **Verify** (B6.5): the photo on top (a zoom slider), a bar strip, the reading for the current bar with the validator's reasons, **Audition** (the bar through Web Audio, so a wrong note can be heard), Edit chords and hands, Mark for re-read (with a copy-able request), and **Confirm bar N**. When every flagged bar is confirmed the Primary becomes **Save piece**. Nothing is saved before that.
- **MusicXML** (`core/musicxml.ts`): `.musicxml`, `.xml` and compressed `.mxl` through a file input; a hand-written XML reader, a hand-written zip reader with `DecompressionStream`, no dependency. Maps parts, measures, harmony, pitches, durations, ties, two staves to right and left hand, repeats and first and second endings to a roadmap. Same validators and the same verify screen.
- **Library → Pieces:** cards with a progress ring (layers marked learned, out of five), the piece sheet with the layer ladder, Start and Delete.
- **Piece player** (`#/play/piece/<id>`): Chart view with a bar counter that follows playback, Numbers view (Roman numerals), Staff view (VexFlow, lazy), the five layers (`core/layers.ts`: Bones, Shells, Voicings, Melody, Together, built on the phone from the chords and notes), speed 50 to 100%, a section loop with two sliders, Play (Web Audio, never MIDI out) and **Record a take**, which keeps the take against the piece.
- **Tests:** 178 pass (20 new in `tests/pieces.test.ts`): the A12.7 validator set (good, wrong bar sum, out-of-range pitch, bad chord, missing bar), sections and roadmap errors, unmarked bars default to `check`, size limits, the tokenizer, MusicXML (chords, notes, ties, staves, repeats and endings, unknown chord kind, timewise file, second voices, a zip built by hand), layers, and a privacy test that no fixture is a photographed piece. All fixtures are synthetic.
- **Measured:** first-load JS 119 KB gzipped (under the 250 KB budget); VexFlow is its own 781 KB gzipped chunk, kept out of the service worker's install list and cached the first time a staff view opens. The piece player with the band at 4× CPU throttle runs at 60 fps in both orientations (worst frame 17 ms). Screens audit clean. Screenshots (both orientations) and the 10 s Resolve and thread recording are in `docs/stage7-*`.

**Not built from Stage 7's list, and deviations, stated plainly**

- **Hand assignment, the free-time follower and trouble bars are not built (Stage 8 added a grid for takes recorded with Keep the form).** A take of a piece is saved and shown, but the engine has no reference for a piece (it only has chord-grid references from chunk loops), so its debrief is the general one ("Too early to say much" on a short take). Judging a piece against its notes, by hand, is the next piece of work and needs a reference model for scores; I did not want to fake it. The practice modes are the layers, speed and section loop; hands separate is the Bones/Melody layers rather than a judged mode.
- **Pinch-zoom on the verify photo** is a zoom slider plus the browser's own pinch (the photo scrolls). A custom pinch would fight the page.
- **Crop and straighten:** rotate by 90 degrees and four crop sliders, no free straighten.
- **The XML reader is hand-written rather than `DOMParser`,** so it runs under the tests; it does not read every MusicXML dialect. A second voice in a staff is dropped and the bar is flagged for you. Grace notes are skipped. A minor key is shown as its relative major.
- **One block per piece, at most 64 bars.** A block marked `part: "1/3"` is refused with a clear line rather than joined.
- **Chart view and numbers view** show chords bar by bar; there is no beat-level layout inside a bar. The staff view draws the right hand only, two bars to a line, up to eight bars at a time, and approximates unusual durations to the nearest written value.
- **The piece's progress ring** counts layers you mark as learned. The teacher does not mark one for you.

**`[T]` for this stage**

| # | Question | Fallback |
|---|---|---|
| 39 | A real photographed lead sheet end to end: scan, send, reply, verify, save, play (the stage's done-criterion) | MusicXML import is the reliable route; every bar is checked before anything is saved |
| 40 | Does the phone's camera input (`capture`) and share sheet hand the photo to the Claude app? | Open Second Ears and attach the photo by hand; Copy the request |
| 41 | Does the Claude app read a clean printed lead sheet well enough to be worth it? | The validators and the audition exist for this; a reading that fails is flagged bar by bar |
| 42 | Does `DecompressionStream('deflate-raw')` exist in the Pixel's Chrome, so `.mxl` opens? | The message says so; export an uncompressed `.musicxml` |
| 43 | Does the staff view draw legibly at 412 px for your pieces? | Chart and Numbers views |

### Stage 6 · Student (20 Dec 2026)

Built to Master Spec v5, Part C Stage 6 only. Stage 7 (pieces, scanning, VexFlow) has not been started.

- **Tendencies** (`core/teacher/tendencies.ts`, derived from the kept analyses every time a take closes, stored in `tendencies`): the same finding on the same loop in 3 or more takes. Open, improving (trend measured over the last five), resolved (3 clean takes in a row), and open again if it returns. A resolved one is re-checked in a later warm-up after 3, then 10, then 30 days.
- **Intervention ledger** (`core/teacher/ledger.ts`, `interventions`): Start on a debrief's Try, or the planner's Learn block, logs `{tendencyId, type, startedAt}`. With two later takes of the same loop, `effect` is the fall in the target metric over the pooled spread. "Works for you" is effect 0.5 or more in at least 3 trials. The planner prefers what works; fixability in priority reads the ledger.
- **Learning profile** (You → Learning): tempo-step ladder (after 3 speed-ups that kept the timing), session length and time of day (only after 8 sessions, and 3 in each time-of-day bucket compared), which tries measurably helped, the perception check. Each line says what it is missing.
- **Goals** (You → Goals): one or two in his words, worked back to a milestone a week; the Today line refers to the goal. **Notebook** (You → Notebook): dated lines from the engine (noticed, improving, resolved, back again), Claude NOTE blocks, and homework.
- **Planner** (`buildDay`): Warm-up gains one due retention probe; Learn takes the top open tendency, slowed, with the kind of try that works for him (the coach's PLAN and a lesson in progress still win). A session ends with homework, one sentence and one exercise, stored in the notebook and shown on Today with a Start.
- **Re-entry:** after 3 or more days away Today says "Welcome back. Two minutes to start?", offers 2 minutes, and says nothing about the gap. No streaks anywhere.
- **WEEK block** (`core/teacher/weekblock.ts`): "Weekly lesson ready" appears on Today every 7 days when there were takes; Alex adds up to three questions and taps Send. 20,000 characters, trimmed by priority. **NOTE block** (`core/blocks.ts`, importer): `{title, body ≤ 600, assign ≤ 5, goal?}`; clear one-line errors, raw text kept, nothing saved until Keep in notebook. `docs/coach-formats.md` regenerated.
- **Every note** (You → Every note, from Takes too): a keyboard heat map from the note ledger (how often, how hard, an amber dot where he slips) and register findings ("your right hand lives between D4 and E5"), silent under 60 notes.
- **Compare any two takes** (Takes → Compare two): bars strips side by side and the numbers. **Share as .mid** (take page): a hand-written format 0 file, 480 ticks per quarter, tempo from the take, notes and sustain only; shared on tap.
- **Today** now has the Homework card, "Weekly lesson ready", and the Last debrief preview. **You** has Now, Learning, Goals, Notebook, Every note and the Calendar (days practised, no streak count).
- **Today fits one screen** (reported by Alex): the blocks are one row of labelled dots, landscape is two columns.
- **Tests:** 158 pass (27 new in `tests/student.test.ts`): tendency minimums, improving, resolved only after 3 clean takes, probe schedule and regression, ledger effect (clear drop, no change, worse), "works for you" at 3 trials of 0.5 and not before, fixability, profile minimums, goals, homework, re-entry, NOTE and WEEK blocks (including trimming), the .mid writer, register findings, and the planner.
- **Measured:** first-load JS 107 KB gzipped; loop + band + recorder at 4× CPU throttle 60 fps in both orientations (worst frame 17 ms); screens audit clean (no red, only inset highlights, 56 px targets). Screenshots at 412×915 and 915×412 and the 10 s Resolve and thread recording are in `docs/stage6-*`.

**Deviations and limits, stated plainly**

- The ledger's `effect` compares takes of the same loop before and after the Try. A Try is played slower, so the later takes are compared at their own speed, not the Try's. It can credit or blame a method for a change that was really about tempo. Treat early numbers as hints; "works for you" takes 3 trials for that reason.
- A tendency exists per loop and per finding kind, not per bar range, so a fault that moves between bars is still one tendency.
- Look-ahead and the other exercise types map onto the spec's ten ledger types (look-ahead as `sing-it`, pedal as `isolate-bars`, block chords as `smaller-chunk`). `faster` and `break` are not interventions and are not logged. Retention probes are not logged either, so they cannot inflate "probe".
- Homework is made when a session ends and at least one session was saved that day; there is one per day.
- WEEK's `pieces` is an empty list until Stage 7. Goal milestones are a generic ladder worked back from his words, ticked by hand.
- Compare shows two takes; it does not align bars across loops of different length.

**`[T]` for this stage**

| # | Question | Fallback |
|---|---|---|
| 35 | A week of real use: do the tendencies, the "works for you" line and the homework feel right, or noisy? (the stage's done-criterion) | The minimums are constants in `thresholds.ts` and `tendencies.ts`; raise them if it is noisy. Tendencies are derived, so changing a rule re-derives all of them on the next take |
| 36 | Does Android share a `.mid` file from the take page to a DAW or Files app? | It downloads the file instead |
| 37 | Does the 7-day weekly packet stay under what the Claude link and clipboard carry? | The share sheet; the block trims itself to 20,000 characters |
| 38 | Is the effect of a Try readable with the real number of takes Alex plays a week? | The Learning screen shows trials and effect, so he can judge it |

### Stage 5 · Teacher v1 (20 Dec 2026)

Built to Master Spec v5, Part C Stage 5 only. Stage 6 (tendencies, the intervention ledger, goals, the notebook, WEEK and NOTE blocks) has not been started.

- **The engine** (`src/core/teacher/`, pure, no DOM): derived notes → hands → onset clusters placed on the band's grid → metrics → findings → diagnosis → debrief.
  - **Metrics:** timing (offset by beat, hand and bar, drift, hesitation, swing ratio), pitch against the chord grid (strong-beat chord tones, near misses, bars with nothing on beat 1, guide tones landed on beat 1), dynamics (level, range, upbeat/downbeat evenness, legato), chords (spread, hand sync, register, low intervals, voice-leading and whether the 7th fell to the 3rd), pedal (share, mode, clean changes, blur, soft pedal).
  - **Findings** carry `n`, an effect size, a confidence and evidence. The minimums are in one file (`thresholds.ts`): a timing offset needs 16 onsets and beats max(2 x the jitter floor, 15 ms); "only when X" needs 5 events in each group. Below the minimums the engine says nothing.
  - **Contrast analysis** finds why: "the beat after a left-hand leap bigger than a 5th: 9 of 9, against 2 of 23 other beats", by hand, beat, chord change, chord quality.
  - **Problem types:** knowledge, coordination, reading, attention, feel, and plateau ("Stop repeating. Change how you practise it"). Coordination and knowledge both plausible gives a 30-second probe take.
  - **Priority** = severity x leverage x persistence x (0.5 + fixability). Leverage reads `core/graph.ts`; fixability reads the intervention ledger (0.5 when it has nothing).
- **The debrief** (`take` page, from a loop's Debrief button, the Takes list, or the Play dock's Stop toast): headline with one number, the aim's result, Win, Fix (where, what, why), Try with a Start button, a bars strip (amber intensity plus a symbol per problem type, tap a bar to hear the take from there), Compare (last take, four weeks ago), at most one teacher question, More, Hear it back, Try again, Send to Second Ears, Done. Under 90 words before More; every sentence carries the id of the finding behind it; confidence sets the wording ("might be", "looks like", plain). No "always" or "never".
- **Aim chips** (Time, Notes, Dynamics, Guide tones, No aim) before each loop. The debrief judges the aim first. Space is Stage 8 (it needs the improvisation metrics).
- **Loops are recorded.** Starting the band in a loop starts a take with its context (chunk, key, tempo, aim, where the grid sits); it ends with the loop and is analysed once saved. A Play-dock recording that is already running is left alone. Free play has no reference, so the engine reports patterns only (touch, pedal, chord spread), never errors.
- **Try** runs the same loop at the tempo the debrief chose (`#/play/loop/<chunk>/<key>/<tempo>/<speed%>`), as a two-minute run with the recorder on, so its take gets its own debrief and joins the history.
- **Self-report.** The teacher's question is saved as Alex's words, labelled as such. After five "did it feel rushed?" answers the debrief shows how often the feel matched the numbers.
- **TAKE block** (`SECOND-EAR-TAKE v1`, A9.1), at most 20,000 characters, trimmed by priority, shared with the packet header from Send to Second Ears. Documented in `docs/coach-formats.md`.
- **Fixes.** Right-edge clipping on phones: the portrait Play dock (Click and More ran off the edge), the Set row on Today, and Library sub-pages that were wider than their padding. The segmented controls in Settings are now 56 px wide at least.
- **Storage.** Analyses are kept in the `findings` store forever (the raw events may expire, the analysis does not). No migration was needed. Deleting a take deletes its analysis.

**Tests (A12), 131 green, 42 new:** the synthetic take generator (`tests/helpers/takegen.ts`) injects rushing, lateness in bars 5 to 8, lateness only after left-hand leaps, lateness at chord changes, a wrong note in bar 6 in every take, flat velocity, pedal through changes, hands apart, rolled chords, no guide tones and tiredness, and each test asserts the engine finds exactly that, with the right scope, type and confidence. Also: silence (a clean take has no Fix and the Win carries a number; a take under the minimums makes no claim; offsets under max(2 x floor, 15 ms) are never reported), traceability, wording, each problem type, plateau against an improving habit, the probe, priority and persistence, the Try, the aim, compare, the question bank, the perception check, free play, the TAKE block, and a five-minute take analysed in under 75 ms (the budget is 300 ms at 4x, so 75 ms here). Ledger tests (A12.6) and PIECE validators (A12.7) belong to Stages 6 and 7.

**Measured (headless Chromium):** the loop with the band, the recorder and chords at 4x CPU throttle held 58 fps (portrait, longest frame 50 ms) and 60 fps (landscape, longest frame 33 ms); Play held 59 fps. First-load JS is about 97 KB gzipped (budget 250 KB). No page errors in loop, debrief, Try, ask, bar tap, free-play debrief or the Stage 4 route checks. The loop-to-debrief path was driven with scripted MIDI in a browser; the engine's numbers on real playing are `[T]`.

**Deviations and open points, for Alex to confirm:**
- Only loops over a chunk have a reference (the chord grid). Build-it chord drills are single-chord checks that already score themselves, so they are not recorded; lesson loops are not recorded yet.
- A Try runs the whole eight-bar loop at the new tempo; the exercise text names the bars to concentrate on, but the loop does not shrink to them.
- A scoped timing finding needs 16 on-beat onsets, and a loop has at most 32, so the tightest bar run the engine can name is usually four bars. The lateness that happens only after one condition (a leap, a chord change, one hand) is found by its own check with 5 events in each group, so it does not have to be spread across 16.
- The Space aim, improvisation metrics, restarts and anticipation (A4.2) are not built: they need a piece or Stage 8.
- Hand findings use one split point, not the A8.5 heuristic, which arrives with pieces.
- Leverage and priority use the existing material graph; the intervention ledger, tendencies, goals and the notebook are Stage 6, so the Debrief's `tendencies` and `tried` lists in the TAKE block are empty.
- Amendment 1 is still not in the repository.

Screens: `docs/stage5-portrait-*.png`, `docs/stage5-landscape-*.png` (loop result, debrief in three scroll positions, Try start). Recordings (10 s each): `docs/stage5-resolve-thread.mp4` (Resolve and the thread) and `docs/stage5-debrief.mp4` (a loop, then its debrief).

### Stage 4 · Shell, recorder, Diagnostics tests (20 Dec 2026)

Built to Master Spec v5, Part C Stage 4 only. No analysis and no debrief yet.

- **Navigation.** Four destinations (Today, Play, Library, You), in the same order in both orientations: a bottom bar in compact portrait, a rail in landscape and on wider screens. A drawer (Settings, Diagnostics, Import, Export and import data, Calibrate again, Copy block formats, About) and an empty Teacher panel open by the menu button, an edge handle, or an in-from-edge swipe. Back closes them first. Route aliases keep every old link working.
- **Focus mode.** Chrome hides after 3 s idle on Play, a session and while recording; a tap brings it back. It never hides during a count-in, or while a sheet, the drawer or the panel is open.
- **Design tokens v3 and the component kit** (`src/ui/kit/`): buttons, chips, segmented controls, toggles, sliders (drag, step, long-press entry, double-tap reset, tap tempo, loop range), sheets, cards, skeletons, empty states. The kit page is at `?kit`.
- **Today** has a teacher line, energy and minutes chips and one Primary button; the Set collapses in portrait. **Play** has the dock (Record, tempo, Click, More). **You** and **Library** are skeletons with honest empty states. Onboarding gains a step on how much feedback you want.
- **The silent recorder.** Every incoming MIDI event is kept, lossless, as a packed `Uint32Array` (0.1 ms deltas). Active sensing is counted, SysEx is dropped and counted, Clock is kept once per beat. Flushed every 5 s and on hide; a forced close leaves a "Recovered" take. The screen stays awake while recording. Takes list, take page, raw view, and hear-it-back through Web Audio (never MIDI out). Retention: 90 days or 200 takes, whichever is longer, with a 40 MB cap on raw events; summaries and the note ledger are kept.
- **Storage.** Migration v3 (`takeEvents`, `findings`, `tendencies`, `interventions`, `goals`, `notebook`, `pieces`, `scans`, `noteLedger`). Export includes pieces and raw takes; `scans` and `audioRefs` are never exported or replaced by an import (checked in a real browser).
- **Diagnostics.** Capability test (20 s: what the piano sends) and Timing test (60 s against a click). Results are stored.

Measured here (headless Chromium): 104 tests green; first-load JS about 81 KB gzipped (budget 250 KB); no red and no drop shadows on any screen (the inset 1 px highlight is the only box-shadow); no infinite animation under reduced motion; no page errors; crash recovery and the export exclusions verified in a browser. Controls under 56 px: none except where the hit area is extended past the drawn control.

**Deviations from the spec, for Alex to confirm:**
- Raw events live in a separate `takeEvents` store so the `takes` rows stay light; export base64-packs them.
- `SOFT_VELOCITY` is 20 and a release velocity counts as real only if it is not 0 or 64 `[T]`.
- The session runner stays inside Today (chrome hidden), not at `#/play/drill/:id`.
- Pieces, the scan button, tendencies, goals and the notebook are honest empty states until Stages 5 to 7.
- Focus mode: "never during a count-in or while a take is recording a phrase" was ambiguous; during a take the chrome does hide and the dock stays.
- The Swing and Speed sliders are in the kit but not wired into Play (no swing in the band, no pieces yet).
- Amendment 1 is referred to by the spec but is not in the repository.
- The Timing and Capability test screens are built and unit-tested but have not been run end to end in a browser; they need real playing.

Screens: `docs/stage4-portrait-*.png`, `docs/stage4-landscape-*.png`. Recording (10 s, Resolve and the thread): `docs/stage4-resolve-thread.mp4`.

### Stage 3.2 (17 Dec 2026)
- Lessons:
  - **↺ Restart** in the player's header goes back to step 1; the done screen has **Restart lesson** too.
  - **← Back** is now a clear button. It stays on the done screen, where it returns to the last step.
  - Tap any step dot to jump straight to that step.
  - The Lessons list has **Restart** beside every lesson that has been started.
  - A finished lesson opens from step 1; one in progress opens where you left it.

### Stage 3.1 (17 Dec 2026)
- Play: long chord names in the Voice leading card (such as G♭7♭9(11) → A♭7♭5♭9) wrap inside the card instead of running into the Time card. Side cards now clip anything wider than themselves.

### Stage 3 · Today, the Set, Design System v2 (17 Dec 2026)
- **Today** is the home screen. It shows:
  - this week's **Set** as five tiles joined by a teal thread: Chapter · Tune · Chunk · Phrase · Keys. Tap a tile to see or swap it (chunk, key pair);
  - **Start session**, at 2, 10, 20 or 30 minutes, with the blocks listed underneath;
  - the last line from Second Ears, a small key ring for the week's chunk, and the days practised this week.
- **Weekly Set**: proposed from mastery each Monday. The keys walk round the cycle of fourths, two a week. The chunk is the least practised of the unit's chunks in those keys. Second Ears can send one (`SECOND-EAR-SET v1`), and Alex can swap any piece.
- **Sessions built from the Set**:
  - Warm-up: the four qualities in both keys, plus two spaced reviews, or the coach's plan when it is for this week.
  - Learn: the next lesson step, else the newest chord skill in the week's keys.
  - Language: a target-note loop over the chunk in the first key.
  - Play: the chunk in the second key at ladder tempo.
  - Close.
  - **Two-minute day**: one warm-up item and Daily Play. Daily Play is judged but never moves a box.
  - Loop results also count toward the chunk in that key (`chunk:<id>|<key>`).
- **Chunk library seed**: 8 chunks written as degrees of the key: major and minor ii-V-I, turnaround, iii-vi-ii-V, backdoor, tritone sub, the last four bars of a blues, and a Dorian vamp. The band plays two-chord bars.
- **Importer**: one sheet reads REPLY, PLAN, LESSON and SET blocks from a pasted or shared reply. It shows what it found and saves only when Alex confirms. Errors are one plain line. SONG blocks are recognised and held for Stage 4. Sources: the paste box, the share sheet (Share Target), and a clipboard banner when Chrome already allows it.
- **Lessons**: a library, and a player for every step type (say, think, chord, circle, progression, play chord, progression or improv, drill, listen).
  - Targets show as dashed keys.
  - When the chord lands, **Resolve** runs and the player reports the time taken.
  - Improv reports the share of notes that were chord tones, and nothing more.
  - In a session, lesson drills count toward boxes.
  - A voicing written as `3 7` means each chord's own third and seventh.
- **Circle of fifths** on the Play screen (the last four roots, threaded) and in lesson circle steps. It is hidden on short landscape phones to keep the keys on screen.
- **Design System v2**:
  - surfaces: Ink with a Deep lift, cards in Deep with a 1 px Line border and an inner highlight; radii 20 / 14 / 999;
  - static 2.5% grain, off with reduced motion or a low battery; no drop shadows, a teal glow on active elements;
  - strict type scale 12 / 14 / 17 / 22 / 32 / 56 / 112; superscript extensions at 60% on the cap line;
  - signature motion: **Resolve** (notes snap onto their keys and a thin teal line draws through them), **the thread** (draws left to right) and **Breath** (the first chord swells on count-in beats only);
  - View Transitions between screens, with a fade as fallback; designed empty states.
- **Onboarding**, 4 skippable screens: Connect, **Calibrate** (tap along with 12 clicks; the median offset joins the band's latency), see Resolve, and choose the first Set.
- **Stand mode**: bigger type, fewer elements, the screen kept on.
- **Feel**: haptics and a UI sound on Resolve. Both are off by default.
- **Frame-rate readout** in Diagnostics, or on every screen with `?fps`.
- **Every Ask card carries the Set.** Settings → **Copy block formats** copies `docs/coach-formats.md`, with every ID, for the Second Ears instructions.
- **Storage v2**: new stores for lessons, sets, nodes, links, songs, phrases, audioRefs and monthlyTakes. Mastery rows stay as the skill nodes. The material graph gives "Builds on" and "Used in" on the chunk and tune sheets.
- **Fixed**: note listeners ran before the app updated which keys were held, so screens that drew from the held keys were one note behind. This affected the loop piano in Stage 2.
- Tests: 72 (was 57). Covered:
  - symbols, chunks, the Set, the day planner, the graph;
  - storage privacy;
  - 3 good and 2 bad lesson fixtures, refusal of note numbers, and the SET, REPLY and PLAN blocks;
  - coach formats, kept in step with the doc.
- Recording: `docs/stage3-resolve-thread.mp4` (10 s). Screens: `docs/stage3-portrait.png`, `docs/stage3-landscape.png`.

### Brief v4 (17 Dec 2026)
- Amendment 3 recorded in `docs/AMENDMENT_3.md` and merged into `docs/BRIEF.md`: the weekly Set, the material graph, Today, Songs, the chunk library, Language, Voice, Design System v2, and a new stage table from Stage 3 on.
- Bridge folded into the voicing deck, and the lesson player moved into Stage 3.


### Stage 2 · Woodshed Units 1-2 (17 Dec 2026)
- **Woodshed** tab: the course map for Units 1-2 (Levine Ch 1-3 by number and title, with a page box for each), today's plan, and Start (10, 20 or 30 minutes; Unit Auto, 1 or 2).
- **Sessions:** warm-up, new and play, timed, then a close with **Win** (measured, with its number), **Fix** (the most repeated error, why, and what to do) and **Try next**.
- **Drills:**
  - *Build it*: the four seventh-chord qualities.
  - *Move it*: ii-V-I in root position, guide tones and shells. The 7th must fall to the 3rd.
  - *Over the loop*: land on 3rds and 7ths, two notes a bar, right-hand chord tones, guide-tone lines.
  - Wrong notes show as an amber ✕ with a one-line fix; the target shows as dashed keys.
  - Listen, Show me and Skip. "Show me" counts as a miss.
- **The band:** ride, bass and soft keys, synthesised on the phone (Web Audio) for the loop drills. Never MIDI. Its timing grid is shifted by the phone's reported output latency.
- **Worst bar at half speed:** "You played ½×" next to "Try ½×". The "Try" bar is computed from the chord, never a stored melody.
- **Mastery:** skill × key in Leitner boxes 1-5.
  - Up a box: ≥ 90% right and median time to voice under target (2.5 s → 1.0 s) on two different days.
  - Down a box: two weak sessions in a row.
  - Unit gate: box 4 in all 12 keys. Practising ahead of the gate is allowed and labelled.
  - Tempo ladder on loop drills: 80 BPM in box 1, up 10 a box, 120 at most.
- **Progress** tab: key rings round the circle of fifths, a skill × key heat map, the last 14 days, streak, unit ladder.
- Settings: band volume.
- Not in this stage:
  - *Strip and rebuild* comes with Unit 3, when the voicings have more notes.
  - The *Backing loop card* is part of Bridge (Stage 4).
  - *Move it* is untimed: fluency is measured as time to voice, and the tempo ladder runs on the loop drills.


### Stage 1.2 (17 Dec 2026)
- Ask Claude goes to the **Second Ears** Project: paste the Project's address (from claude.ai in Chrome) once, in Settings or right in the Ask sheet. The app pulls the id out of the link. The card is also copied before Claude opens, so it is one paste away if the link doesn't type it in [T 6].
- The Ask sheet stays above the phone keyboard (`interactive-widget=resizes-content`, plus a visual-viewport fallback) and no longer pops the keyboard open by itself.

### Stage 1.1 (16 Dec 2026)
- The piano stays still. It shows C3 to C5 and only grows by an octave if you play outside it. No more redraw or entrance animation on each chord; only the keys you press light up.
- Brief v3: Amendment 2 (lessons from Claude) recorded in `docs/AMENDMENT_2.md` and merged into the stage table (Stages 3 and 4).

### Stage 1 · The Ear (16 Dec 2026)
- New **Play** screen, now the home screen. Chord symbols in jazz spelling (∆, ø, alt), rootless voicings named over the ch 12 bass, alternate names, the voicing type (shell, rootless A/B, so what, quartal, upper structure…), guide tones, and a one-line theory note with the matching Levine chapter.
- A focused piano: only the keys around your hands. Chord tones light teal with their degree, tensions glow as rings, a clash with the bass or an avoid note shows an amber ✕. "R" marks the root when the bass plays it.
- Progression strip, voice leading drawn as threads (7th → 3rd highlighted), and a timing field against the Digitakt clock or the app metronome (15 ms window).
- **Ask Claude**: builds a take card (header, question, timing, touch, events) and opens it in your Coach Project, or shares or copies it.
- Full visual redesign. Navigation is now Play and Settings; Diagnostics moved under Settings, and the troubleshooting checklist is gone (targeted hints remain).
- Chord engine written in-house rather than adding `tonal`.

### Stage 0.1 (16 Dec 2026)
- Listens to all usable MIDI inputs by default; ports are opened explicitly and open errors shown.
- Diagnostics: per-port "receiving · n" counter, Rescan button, "Not hearing the Kawai NV10S?" checklist (opens by itself when nothing is heard).
- Sostenuto pedal support; Program Changes straight from the piano no longer read as pattern changes.

### Stage 0 (16 Dec 2026)
- Installable PWA with offline service worker, landscape-first layout, nav rail on the right edge (bottom bar in portrait).
- Web MIDI input (listen-only): port list, auto-pick of the rig port, hot-plug, choice remembered.
- Diagnostics: live MIDI log with note names and MIDI numbers, Program Change log with channel and Digitakt pattern name, clock BPM or "NO CLOCK" with transport state, stereo audio meter (peak and RMS, dBFS) with the input's real channel count and processing flags, wake lock, copyable report.
- Live (Stage 0 version): the last note huge, every sounding note (held or pedalled), pedal state, backing bass note, clock.
- Settings: MIDI and audio input, channel map, player channels, hand split, note naming (scientific or Elektron), flats or sharps, session length, coach detail, fallback tempo, Coach Project ID, export and import.
- IndexedDB with versioned migrations; all stores from the brief created.
- Design tokens in `src/styles/tokens.css`.


### Notes-first piece player
- Pieces that have right-hand notes now open on the Staff view, one bar to a line on a phone, with the chords small and quiet above each bar.
- The playing bar is outlined on the staff and scrolled into view as the piece plays (also during Keep the form).
- A chords-only piece says so on the Staff view instead of drawing empty staves.

### Play-along (added at Alex's request, outside the numbered stages)
- **Choose a section by tapping.** In the piece player, tap a bar on the staff (or the chart) and then the last bar. The From/To sliders are gone. "Whole piece" resets it.
- **Play along** opens a scrolling staff: the notes of the chosen bars (right hand, left hand or both, on treble and bass staves) travel past a fixed now-line at the piece's tempo, with the current bar tinted.
- Three modes: **Watch** (the app plays it and the notes light as they sound), **Keep time** (a one-bar count-in and a click, then you play and each note lights when you hit it close to where it is written), **Wait for me** (the staff holds on the next note until you play it, with no clock).
- Feedback is plain and calm: how many notes landed, whether you ran early or late on average, and which bar to take slowly. No scores to chase.
- A chosen section plays once as numbered, without the roadmap's repeats. Playing is through the phone speaker only; nothing is sent to MIDI out.
- `[T]` 49: Keep time judges each key press against the click's heard time with a 200 ms window and does not yet correct for the piano's own latency. If it reads "early" or "late" for every piece, that is the latency, not you.
- `[T]` 50: Reading notes from a photo is still done by Claude through the PIECE hand-off. The app does not read photos itself.

### Several pages of one piece
- The scan screen takes pages one after another ("Add another page"), shows them as numbered thumbnails, and sends them all in one go. The request asks Claude for one PIECE block with the bars numbered continuously across the pages.
- The check screen keeps every page one tap away (Page 1, Page 2, ...) so you can compare any bar with its photo.
- The photos stay on the phone, as before; they are only shared when you tap a send route.
- The app does not turn photos into MusicXML itself. Claude reads them into the PIECE block (the app's own, checkable format); MusicXML files from other apps still import directly.

### Scan strips brief, Part A: the scrolling score
- **One scrolling score.** The Staff view draws the whole piece in systems of 2 to 4 bars (1 when zoomed in far), treble and bass together when any bar has a left hand, with bar numbers and small chords above. Landscape fits more bars to a line. The playing bar is still outlined and scrolled into view.
- **Drag to select.** Touch a bar to choose it, drag across bars to choose a range (either direction), or drag the two handles to move either end. Handles can cross. Choosing never changes the piece. Vertical drags still scroll the page; horizontal drags select.
- **Selection bar.** It sits at the bottom with "Bars 5 to 8", Play along, Hear it, Clear, and an Options row for Hands (both, right, left), Speed (50, 70, 85, 100) and Loop. The two-tap flow and the sliders are gone from the Staff view; the chart and numbers views keep a two-tap range.
- **Remembered.** The selection, hands, speed and loop are kept on the piece until Clear.
- **Bar flags.** Bars still marked "check" and not yet verified show a small amber dot. The dot is the one amber thing on the screen, so Keep the form is not amber while any show.
- **Zoom.** Pinch, or the A− and A+ buttons. The scroll position is kept when zooming and when the selection bar opens.
- `[T]` 51: two-finger pinch on a phone, where the browser may claim the vertical part of the gesture. Simulated pointer events pass; A− and A+ are the fallback.
- `[T]` 52: dragging a handle to a bar on another line relies on edge auto-scroll; on a very long score it may need a second drag.

### Notation in the keyboard's voice, and a new Play-along stage
- The score, the staff preview and the play-along share one look with the Play page keyboard: dark glass panels, teal staff lines, mono labels, teal-to-bright gradients, glowing selection handles.
- **Play-along is a stage.** The scrolling staff sits above the same keyboard as the Play page. Notes brighten as they near the now-line; the line breathes softly with the beat; a soft ring opens and fades where a note is hit; missed notes dim to Mute; the halo behind the line follows how the last four notes went. The keyboard shows the next notes as dashed outlines and what you are playing as lit keys with their names. A thread at the top fills as the section goes by. One big Start ring replaces the old button, and in landscape the controls sit beside the stage.
- Motion is eased fades and slow glows only: nothing flashes or strobes, there are no streak counters, and `prefers-reduced-motion` turns the rings and the beat breathing off.
- Amber is used once, for the note Wait for me is holding on.

### The sheet as a game track
- Notes are drawn as cool gems: a pale teal head for the right hand, a softer grey-teal one for the left, cool-white stems and beams. Staff lines are quieter, so the notes carry the screen.
- The track fades at both edges; notes that have gone past dim; the next notes brighten and glow; a dashed strike ring sits on the line at the pitch of the next note; a hit opens a ring with a few small sparks and turns the note a bright teal gem. A missed note dims to Mute. Amber stays reserved for the note Wait for me is holding on.
- Chord names sit over the beat they start on. The staff is drawn larger (right hand alone is bigger than both hands) and the Start button moved to the top of the stage so it never covers the notes.
- The keyboard fits the piece's range; for a piece that spans more than three octaves it shows a three-octave window that follows the next notes.
