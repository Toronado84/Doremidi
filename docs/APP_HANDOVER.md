# Second Ear: handover and outline

A phone-first practice coach for jazz piano. It listens to a piano over USB MIDI, never sends anything back to it, and helps Alex learn pieces from uploaded sheet music. Live at **https://toronado84.github.io/Doremidi/** (the path is case-sensitive and must stay `Doremidi`, or the installed PWA breaks).

- Repo: `toronado84/Doremidi`. Working branch `claude/clever-franklin-rzvkyw`, which is also the default branch, so there is no pull request step. Pushes to it deploy through the GitHub Pages workflow "Deploy" (publishes `dist` to `gh-pages`).
- Governing document: `docs/SPEC.md` (Master Spec v5). Build one stage at a time, report, and wait for Alex before the next.
- Owner: Alex. Pronouns he/him.

## 1. What it is for

The core is: **upload music, see it as a staff, choose a section, play it with the app, and practise it with the app listening.** Around that sit a teacher engine that analyses takes, a student model, improvisation and voicing training, and a chord band.

## 2. How a piece gets into the app

1. **Scan.** Photograph one or several pages, cropped with pinch-zoom (Page, Wide or Whole shape, Rotate, Reset). Pages are numbered thumbnails and are sent together.
2. **Send.** The app shares the photos and a short request to Alex's Claude Project ("Second Ears"). Nothing leaves the phone except when Alex taps a send route.
3. **Reading.** Claude replies with a `SECOND-EAR-PIECE v1` block. The app does not read photos itself, because that needs a recognition library or a network service, both outside the rules.
4. **Check.** The verify screen shows each page next to each flagged bar, with Audition and Confirm. Nothing is saved until Alex confirms.
5. **Other routes in:** paste a PIECE block, upload MusicXML (`core/musicxml.ts`), or type one by hand.

Formats are documented for Claude in `docs/coach-formats.md`, generated from `src/core/formats.ts` (a test fails if they differ).

## 3. Screens and routes

Hash router, four bottom destinations plus a drawer.

| Destination | What is there |
|---|---|
| **Today** | The planned session, calm and short |
| **Play** | Free play (`#/play`), piece player (`#/play/piece/<id>`), **play-along** (`#/play/along/<id>/<from>-<to>/<hand>`), Hear the function (`#/play/hear`), voicing deck (`#/play/deck`), Try (`#/play/loop`) |
| **Library** | Pieces (scan, verify, sheet), tunes, lessons, chunks, decks, course (Woodshed) |
| **You** | Tendencies, skills, takes, goals, notebook, calendar, notes |
| **Drawer** | Settings, Diagnostics (MIDI input, capability and timing tests), Data (backup, import), a hidden kit page |

Takes open at `#/take/<id>` with the teacher's debrief.

### The piece player
- **Views:** Chart, Numbers, Staff. A piece with notes opens on **Staff**: the whole piece as a scrolling score of 2 to 4 bars a line, treble and bass together, chords small above, the playing bar outlined and scrolled into view. Pinch (or A− and A+) zooms.
- **Choosing a section:** touch a bar, drag across bars, or drag the two handles. A selection bar at the bottom offers Play along, Hear it, Clear and Options (hands, speed, loop). The choice is remembered per piece until cleared. Bars Claude was unsure of carry a small amber dot.
- **Layers:** Bones, Shells, Voicings, Melody, Together. Speeds 50, 70, 85 and 100 per cent, a loop, and a chart fade (hide chords progressively).
- **Buttons:** Play along, Hear it (the app plays it), Record a take, **Keep the form** (the band plays four choruses while Alex improvises; the take goes to the improv debrief).
- **Ladder:** eight rungs (hear, bones, shells, voicings, melody, together, fade, improv) and a boss tune.

### Play-along
A scrolling staff (VexFlow) passes a fixed now-line at the piece's BPM. Right hand on a treble staff, left on a bass staff, or both. Three modes:
- **Watch:** the app plays it and the notes light as they sound.
- **Keep time:** a one-bar count-in and a click, then Alex plays. Each note lights when hit within about 200 ms of where it is written. The summary says how many landed, the average early or late, and the weakest bar.
- **Wait for me:** the staff holds on the next note, shown in amber, until it is played.

A chosen section plays once as numbered, without the roadmap's repeats.

## 4. Architecture

- **Stack:** Vite 8, TypeScript 7, plain DOM through `h()` in `src/ui/dom.ts`, no framework. Node 22 type stripping, so no parameter properties or enums. `idb` for IndexedDB. VexFlow 5.12 is the only added dependency (a lazy chunk).
- **Offline:** a service worker generated from `src/sw-template.js`; VexFlow is cached at run time. No network after first load.
- **Layout of `src/`:**
  - `core/`: pure logic and tests live here. `piece.ts` (model and validators), `layers.ts`, `playalong.ts`, `form.ts`, `follow.ts`, `deck.ts`, `hear.ts`, `symbols.ts`, `theory.ts`, `formats.ts`, `musicxml.ts`, `routes.ts`, and `teacher/` (the Teacher Engine).
  - `io/`: `midi.ts` (listen-only Web MIDI), `band.ts` (Web Audio band, click, playback), `recorder.ts`, `audio.ts`.
  - `screens/`: one file per screen (`piece.ts`, `along.ts`, `pieces.ts`, `take.ts`, and so on).
  - `ui/`: shared UI (`staff.ts`, `pinchview.ts`, `importer.ts`, `ask.ts`, a `kit/` of buttons, sheets and controls).
  - `store/`: IndexedDB access.
- **Storage:** IndexedDB `second-ear`, version 3. Stores: `pieces`, `scans`, `takes`, `findings`, `tendencies`, `notebook`, `settings`, `bridgeCards` (the voicing deck). Never edit a shipped migration.
- **Teacher Engine:** `analyseTake(take, …)` turns a recorded take into findings (timing offsets, wrong pitches by bar, guide-tone landing, pedal blur, and `improv.*` findings), a diagnosis, and a debrief. The take block `SECOND-EAR-TAKE v1` carries it to Claude.
- **Band:** `ChordSpec` is root, quality (maj7, m7, 7, m7b5) and optional slash bass. Bars may carry their own time signature (`"time":"2/4"`). Whole-beat bars only for the band.
- **Following the score:** when a piece is loaded and being played, take packets tag chord and right-hand events with a likely bar ("bar N") and the Context line reads "Following piece: <title>". Free play with no piece gives the same packet as before.

## 5. Rules that must hold

- **Listen-only.** No MIDI output and no SysEx, ever. `tests/listen-only.test.ts` fails the build if output code appears.
- **Privacy.** `scans` and audio references are never exported or imported. Pieces and raw takes are. Nothing is uploaded except when Alex taps a send route. Test fixtures are public-domain or synthetic.
- **No book content.** Mark unknowns `[T]` and give each a fallback.
- **Honest, calm feedback.** No streaks, countdowns, red, flashing or scolding. At most one amber focus per screen. One Fix at a time.
- **Design.** Dark theme only. Ink `#0B1114`, Deep `#10292C`, Line `#1F3A3D`, Teal `#2BC4B4`, Teal Bright `#7FF0E1`, Amber `#F5A524`, Paper `#EEF3F1`, Soft `#A9B8B5`, Mute `#6F8481`. No red, pure white or black, or drop shadows. British spelling in all copy. Tap targets of at least 56 px.
- **Cut and superseded.** Arc mode is cut: do not build, stub or mention it. SONG is replaced by PIECE `kind:"chart"`.
- **Dependencies.** Nothing new without asking Alex.
- **Commits.** Each commit ends with the two trailer lines the session gives. No model identifiers in anything pushed.

## 6. Stage history

| Stage | What shipped |
|---|---|
| 4 | Shell, recorder (lossless capture), Diagnostics |
| 5 | Teacher v1: findings, debrief, TAKE block |
| 6 | Student model: tendencies, goals, planner |
| 7 | Pieces: scan, verify, staff, layers, player; follow-ups: legible staff, preview, pinch scan, pedals in the brief |
| 8 | Improvisation and voicing: improv metrics, Keep the form, ladder, fading chart, Hear the function, voicing deck |
| Small changes | Slash-chord basses, per-bar time signatures, "bar N" in take packets |
| Notes first | Staff opens first for pieces with notes, quiet chords, playing-bar outline |
| Play-along | Tap-to-choose bars, scrolling staff, three modes (added at Alex's request, outside the numbered stages) |
| Multi-page | Several photos of one piece scanned and sent together |

**Not started:** Master Spec Stage 9 (Phrase Lab, language). It needs Alex's explicit yes, and its stretch library needs his approval before any install.

## 7. Open items and known limits

- **Photo to notes** is done by Claude, not the app. Accuracy depends on the photo and on Claude's reading, which is why the check screen exists. Chord-only readings give a staff with no notes; ask Claude again for the right hand.
- **Keep time latency:** judging compares key presses with the click's heard time and does not yet correct for the piano's own latency. A constant early or late reading is that, not Alex. (`[T]` 49 in the README.)
- **Play-along results are not saved** against bars yet. That is the natural next step: remember which bars landed and suggest the weak ones.
- **Keep the form** needs every bar in 4/4. The band rounds other bar lengths to whole beats.
- **MIDI** depends on the phone: the Bluetooth or USB link, Chrome's MIDI permission, a fresh connection. A phone restart fixed it once. Diagnostics → MIDI input lists what Chrome sees.
- **Single branch:** there is no PR flow, so review is by commit.
- Hardware assumptions are listed as `[T]` items in `README.md` with their fallbacks.

## 8. Working here

```sh
npm ci
npm run dev          # local
npx tsc --noEmit     # type check
npm test             # 218 tests, node:test
node --test tests/playalong.test.ts   # one file
npm run build        # dist, then: npx vite preview --port 4175
```

Every stage ends with: a README changelog, passing tests, `[T]` items with fallbacks, screenshots in portrait (412×915) and landscape (915×412), a frame rate check at 4× CPU slowdown (60 fps so far), and a look at the deployed URL after Deploy succeeds. After a push, watch `gh api "repos/toronado84/Doremidi/actions/runs?per_page=5"` for "Deploy" with the head commit, wait about 45 to 75 seconds, then load the live site.

Other documents: `docs/SPEC.md`, `docs/BRIEF.md`, `docs/COACH_PROJECT.md` (what the Claude Project is told), `docs/coach-formats.md`, `docs/HANDOVER.md` (older, per-stage notes), and `README.md` (changelog and `[T]` list).
