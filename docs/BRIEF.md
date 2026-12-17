# SECOND EAR — build brief (v4, 17 Dec 2026)

v2: coach contract (`docs/COACH_PROJECT.md`). v3: Amendment 2, lessons pushed in from Claude (`docs/AMENDMENT_2.md`). v4: Amendment 3, one integrated system and Design System v2 (`docs/AMENDMENT_3.md`, wins over everything earlier). Amendment 1 has not reached this repo yet.

This is the brief SECOND EAR is built from, kept here so every build session works from the same source. Summary of what matters most; the stage table at the bottom is the contract.

## Rules
1. **Listen-only.** No MIDI output, no SysEx. (A Program Change reaching the L6max can recall its scenes.)
2. **No book content.** Never copy text, exercises, figures or musical examples from Levine's *The Jazz Piano Book*. Reference chapters by number and title only, plus a page field Alex fills in. All exercises are written from general jazz theory.
3. **Small and dependable.** Ask before adding any dependency beyond: `idb`, `tonal`, `VexFlow`, `Meyda` (plus Vite and TypeScript). Check and state each licence.
4. **Phone-first.** Pixel 6 (on the music stand) and Pixel 10, Chrome on Android. Landscape first, portrait usable. Nothing Alex does to *use* the app needs a computer.
5. **Honest feedback.** Never praise what wasn't measured.
6. **Mark unknowns** `[T]` in code and README, with a fallback.

## Platform
PWA, TypeScript, Vite, GitHub Pages (HTTPS), offline after first load. Web MIDI (`sysex:false`), getUserMedia (no echo cancellation, noise suppression or auto gain), Screen Wake Lock, IndexedDB. No backend, no API, no network calls after install. AI coaching goes through Alex's own Claude Project by share or copy-paste. Export/import all progress as one JSON file.

## Rig
Phone USB-C → Zoom L6max (on AC). MIDI: use the port named after "MIDI I/O Port", never "Mixer Control" or "for L6 Editor". Audio: L6max USB Audio Interface > Stereo mix. Fallback: phone straight into the Kawai NV10S USB to Host.

Channel defaults: 12 T-8 bass (backing root) · 13 S-1 · 14 Hydrasynth (backing chords) · 15 Digitone II · 16 Digitakt auto channel (ignore) · 1 Digitakt Program Change on pattern change · any other channel = the player (NV10S or Launchpad), chosen in Settings.

Clock: Digitakt II master, 24 ppqn, Start/Stop/Continue. If none, on-screen visual metronome. Sustain CC64. Note-on velocity 0 = note-off. No aftertouch from the NV10S. Note names: scientific (60 = C4) plus MIDI number, e.g. `E♭3 (51)`, spelled for the key; Elektron naming (60 = C5) as an option. Diagnostics logs every Program Change with its channel.

## The Ear (Stage 1)
Pure TS with unit tests. Chord detection (jazz symbols `Dm9`, `G13`, `C∆7`, `Bø7`, `E7♭9`; rootless-aware over the ch 12 bass; 60 ms grouping plus pedal). Voicing type (shell, guide tones, rootless A/B, closed/open with spread, root position/inversion, quartal, sus, upper structure, other). Voice leading (total movement, common tones, 7th → 3rd). Timing vs grid (report ≥ 15 ms; rushing/dragging; swing ratio). Touch (velocity per hand, split default 60). Right-hand lines (chord tone / tension / avoid; strong-beat share; phrase length, rests, range, repeats, runs). Clash check (minor 2nd / major 7th within an octave between parts). Register bands: bass 28-48, chords 52-72, lead 72-88.

## Woodshed (Stage 2+)
`course.json`: units → skills → drills, each unit linked to Levine chapters by number and title with a page field.

| Unit | Levine chapters | Bridge |
|---|---|---|
| 1 | 1 Intervals and Triads; 2 The Major Modes and II-V-I | ii-V-I in Dorian |
| 2 | 3 Three-Note Voicings | shell stabs |
| 3 | 4 Sus and Phrygian Chords | Phrygian tension |
| 4 | 5 Adding Notes to Three-Note Voicings | deep house m9 / m11 |
| 5 | 6 Tritone Substitution | moving bass under stabs |
| 6 | 7 Left-Hand Voicings; 8 Altering Notes in Left-Hand Voicings | rootless: the T-8 plays the root |
| 7 | 9 Scale Theory; 10 Putting Scales to Work; 11 Practicing Scales | first real solos |
| 8 | 12 So What Chords; 13 Fourth Chords | dub techno stabs |
| 9 | 14 Upper Structures; 15 Pentatonic Scales | pentatonics = clash-check method |
| 10 | 16 Voicings, Voicings, Voicings; 21 'Comping | comping and capstone tunes |

Improvisation starts in Unit 1. Unit 1: 7th-chord qualities in 12 keys, root-position ii-V-I in 12 keys, guide tones, the Dorian sound; one then two notes per bar landing on 3rd or 7th. Unit 2: shells 1-3-7 / 1-7-3 alternating through ii-V-I (7th falls to 3rd), 12 keys, 80 → 120 BPM; RH chord tones in 8ths, then guide-tone lines.

Drill types: Build it (time to voice), Strip and rebuild, Move it, Over the loop, Backing loop card (Chord Card, max 4 notes per trig).

Mastery per skill × key, Leitner boxes 1-5: up after accuracy ≥ 90% and median time to voice under target (2.5 s → 1.0 s) on two different days; down after two weak sessions. Unit gate: every skill box ≥ 4 in all 12 keys. Error tags: `wrong_quality`, `wrong_inversion`, `root_in_rootless`, `seventh_not_resolving`, `fifth_crowding`, `rushing`, `dragging`, `swing_too_straight`, `weak_on_strong_beats`, `scale_runs_only`, `no_space_between_phrases`, `range_too_narrow`. Session (10/20/30 min, default 20): warm-up 5, new 10, play 5, close (Win, Fix, Try next, Bridge). Streak counted gently.

## Arc (Stage 5)
Loop check (density, bands, clashes, harmonic rhythm, loudness, brightness, onset density) → three cards (mutation, B-variation, hold-back). Seven-phase arc: seed → bed → drift → turn → open → peak → release, suggested in Digitakt terms. Alex's rules: phrase in 8/16/32; one element per row; hold one back for the peak; energy by brightness and density; 16 bars of home chord first; one harmonic event per bar; the first change lifts; end on a tail; flag only 32+ bars with nothing moving. Session replay timeline. Capture nudge after 10 minutes. Alex adds his spec files to `docs/` first.

## Voice
Calm, warm, specific, honest; an older musician generous with the trick then out of the way. Win (measured, with its number), Fix (one, with why in one sentence and what to do), Try next. Point to "Levine Ch n, your page: ___". Cards fit without scrolling. No exclamation-mark praise.

## Screens
Live, After take (worst bar at half speed, "you played" next to "try"), Progress (circle-of-fifths key rings, unit ladder, streak, trends), Course, Settings, Coach, Diagnostics.

Design "noise in, signal out": tokens in `tokens.css`; Ink #0B1114, Deep #10292C, Line #1F3A3D, Teal #2BC4B4, Teal Bright #7FF0E1, Amber #F5A524 (one focus per screen), Paper #EEF3F1, Soft #A9B8B5, Mute #6F8481. No red, no pure white or black. Note states by colour plus shape (● chord tone, ◎ tension with degree, ✕ wrong in amber, ○ dashed target, small "R" for root from the bass). Space Grotesk 600 display (live chord 18-22% of screen height), Inter body, JetBrains Mono caps for the machine voice. Signature visuals: timing field, key rings, voice-leading threads, signal score. Motion ≤ 300 ms, no looping animation beside text, honour reduce motion. Touch targets ≥ 56 px, main actions reachable from the right edge. Feel check per stage: screenshots at 1080×2400 landscape, contrast 4.5:1 body / 3:1 display, one amber focus.

Chord Card format:
```
Key: D Dorian · 124 BPM · 8 bars per chord
Chord 1  Dm9  F3(53) A3(57) C4(60) E4(64)   bars 1-8
Machine: Digitakt II MIDI track -> Hydrasynth ch 14
Moves: (voice leading to the next chord)
Check: no rubs; chords inside band 52-72; max 4 notes per trig
```

## Coach and Bridge (Stages 3-4)
Packets (Take, Session, Week, Arc) headed `SECOND EAR PACKET v1 · <type> · <date> · Unit <n>` and "Please review as my jazz teacher" (or "as my arrangement coach"), sent by Web Share or Copy. Plan block `SECOND-EAR-PLAN v1` + JSON (week_of, focus, unit, warmup, drills, targets, note), pasted back, strictly validated, previewed, applied on confirm; a plan steers practice but cannot mark mastery. "Ask Claude" from any screen: Ask card (2,000-6,000 chars, under 10,000) opened via `https://claude.ai/new?project=<PROJECT_ID>&q=<card>`; fall back to share sheet then Copy and say which route was used. Course map export of skill and drill IDs. Bridge: last voicing → Chord Card with clash and band check; library; share as text.

### Coach contract v2 (from `docs/COACH_PROJECT.md`, 16 Dec 2026)
These override the original brief where they differ. Build Stage 3 to this.
- **Take id in every packet header**, so Claude can echo it back:
  `SECOND EAR PACKET v1 · <type> · <date> · Unit <n> · take <id>` (id is short and stable, e.g. `t20261216-0931-03`; Week packets have none).
- **New reply block** for Ask, Take and Session replies, pasted back like the plan:
  `SECOND-EAR-REPLY v1` + JSON `{take, win, fix, try, why, drill:{id,key,tempo}, note?}`.
  Validate strictly: known drill id, key, tempo 60-160, each text field ≤ 140 chars. Attach it to the matching take and show it as Win / Fix / Try / Why cards; offer to queue the suggested drill.
- **Keys** are exactly `C Db D Eb E F Gb G Ab A Bb B` in packets, the course map and both blocks. Parsers may accept `F#`, `C#` etc. and normalise them to flats.
- **Plan limits:** warm-up 3-6 items, drills 1-3, tempo 60-160.
- **Find the block anywhere in a pasted reply:** Alex may copy the whole message, so read the last `SECOND-EAR-REPLY v1` or `SECOND-EAR-PLAN v1` block and ignore the chat text and code fences around it.
- **The Project is jazz only.** Arc packets ("as my arrangement coach") are not handled there; to be settled before Stage 5.
- The course map (Course screen, Stage 2) is the Project's knowledge file: skill and drill IDs must stay stable once published.

## Lessons from Claude (Amendment 2)
Full text in `docs/AMENDMENT_2.md`. In short:
- Third block type `SECOND-EAR-LESSON v1` + JSON `{id, title, unit, chapter, minutes, key, tempo, steps[]}`. One importer (Share Target, clipboard banner, paste box) handles REPLY, PLAN and LESSON and shows what it found.
- Step types: `say`, `chord` (build degree by degree, with sound), `circle`, `progression` (built-in band), `play` (`chord`, `progression`, `improv`, checked by the Ear), `drill`, `listen` (text only), `think` (with "Tell Claude").
- **The app computes every note** from chord symbols and degrees. Voiced in the chord band (MIDI 52-72) with the shortest voice leading. Note names or MIDI numbers in a block are rejected.
- Strict validation: ASCII symbols that parse (shown as C∆7, Bø7…), degrees from `1 b3 3 5 b7 7 9 b9 #9 11 #11 13 b13` that exist in the chord, keys, tempo 60-160, ≤ 14 steps, text ≤ 280 chars, known `drill.id`, slug `id`. Any error: one clear line, raw text kept, nothing saved.
- Preview, then **Save lesson** into a Lessons library (newest first, progress per lesson). Lesson player: one step per screen, mono step counter, thin progress line, Back / Listen / Slower / Skip, landscape first.
- A permanent small **circle of fifths** on the Live and Lesson screens, expanding on tap.
- Results update mastery and appear in the next Session packet. **Request a lesson** builds a `lesson-request` packet. Progressions up to 32 bars and 12 distinct chords; never store or show notated melodies.
- **Sound** (chord builds, the band) comes from the phone through Web Audio. It is never sent as MIDI; the listen-only rule stands.

## Data (IndexedDB)
`sessions`, `takes`, `mastery`, `errors`, `bridgeCards`, `settings`, `coachLog`, `plans`, `lessons` (id, raw block, parsed, saved date, progress; added in Stage 3 with a migration). `coachLog` also records lesson imports and requests. Versioned migrations. Export everything as one JSON file.

## One integrated system (Amendment 3)
Full text and build notes in `docs/AMENDMENT_3.md`. In short:
- **Three strands:** Harmony (the spine: Levine units, lessons, drills, voicings, chunks), Language (Phrase Lab, target-note ladder, movement warm-ups) and Voice (tunes, trading fours, Make it yours, Daily Play).
- **The weekly Set:** Chapter → Tune → Chunk → Phrase → Key pair. Everything in the week is generated from it, and last week's items go to spaced repetition.
- **Material graph:** nodes (`voicing`, `chunk`, `phrase`, `tune`, `lesson`, `skill`) with links. Mastery lives on nodes.
- **Today** is home: the Set as five linked tiles and one Start. Blocks are Warm-up, Learn, Language, Play and Close; 2, 10, 20 or 30 minutes.
- **Songs** arrive as `SECOND-EAR-SONG v1` chord charts (never melodies) and climb an 8-rung tune ladder.
- **Chunk library:** about 20 progressions, auto-tagged in tunes, plus Hear the function.
- **Design System v2:**
  - no shadows, an inner highlight and a static grain layer;
  - strict type scale 12/14/17/22/32/56/112;
  - Resolve, the thread, Breath and View Transitions;
  - stand mode, onboarding, optional haptics and UI sound.
- **Privacy:** audio files never leave the phone, and packets describe phrases by Alex's own MIDI.
- **New blocks:** SONG and SET. New packets: `song-request` and `set-request`. `docs/coach-formats.md` gets a Copy formats button.

## Stages
| Stage | Build | Done when Alex can… |
|---|---|---|
| 0 ✓ | PWA shell, install, MIDI and audio input selection, Diagnostics | Install on both Pixels. See note names and MIDI numbers from the NV10S (direct) and via the L6max. See clock BPM or "no clock", the audio meter, and Program Changes logged. |
| 1 ✓ | The Ear with unit tests, plus Live | Play chords and see correct jazz symbols, including rootless over the ch 12 bass. Voicing type and timing dots work. |
| 2 ✓ | Woodshed Units 1-2, drills, mastery, After-take replay, Win/Fix/Try, Progress | Complete a 20-minute session. See the heat map change across days. Replay the worst bar at half speed. |
| 3 ✓ | Material graph and Set, **Today** screen, session builder, Design System v2 (surfaces, type, Resolve, thread, onboarding, stand mode), importer for REPLY, PLAN, LESSON, SET, plus the lesson player (Amendment 2) | Open the app, see this week's Set, tap Start and get a session built from it, with the new look. Import a lesson and play it through. |
| 4 | **Songs:** song block, chart, bar counter, numbers view, tune ladder rungs 1-5, loops, trouble bars | Import a tune from a photo via Claude, fix an unclear bar, and climb to rung 5 with the band. |
| 5 | **Chunk library**, auto-tagging, Hear the function; tune ladder rungs 6-8, fading chart, keep the form, boss tune | See a tune's chunks, drill one in 12 keys, play a tune from memory. |
| 6 | **Language:** Phrase Lab, phrase book, 12-key assimilation, target-note ladder, rhythm-first, movement warm-ups | Load a recording, capture a phrase, drill it in the key pair, climb three ladder rungs. |
| 7 | **Voice and progress:** trading fours, Make it yours, the Map, then and now, haptics and UI sound; voicing deck (absorbs Bridge Chord Cards) | Trade fours on the week's tune and compare this month with month one. |
| 8 | Two-voice lines; remaining units, each with lessons, a boss tune and chunks | Each unit passes the Stage 2 checks and has a boss tune. |
| — | **Arc mode: parked** (not in Amendment 3's table; awaiting Alex's decision) | |

Each stage ends with a changelog, a test checklist, the `[T]` items found, screenshots of every new screen in both orientations, the frame rate, and the deployed URL. Build stage by stage; don't start the next until Alex confirms the current one works.
