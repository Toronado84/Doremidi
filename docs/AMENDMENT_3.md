# SECOND EAR: Amendment 3 (one integrated system, premium design) · 17 Dec 2026

Received from Alex on 17 Dec 2026, after Stage 2 shipped. Where it conflicts with earlier text, **this wins**. Merged into `docs/BRIEF.md` (v4). Build notes, cuts and open questions are at the end.

The aim: one teaching system where **everything feeds everything**. A chapter becomes a tune, the tune gives a progression, the progression carries a phrase, the phrase becomes Alex's own. Nothing sits on its own screen unconnected.

## 1. The backbone: three strands, one weekly Set

| Strand | Job | Main features |
|---|---|---|
| **Harmony** | Know the chords and how they move | Levine units, lessons, drills, voicing deck, chunk library |
| **Language** (imitate → assimilate) | Get real phrases into the hands and ear | Phrase Lab, target-note ladder, movement warm-ups, 12-key drills |
| **Voice** (innovate) | Turn it into his own playing | Tunes, trading fours, Make it yours, Daily Play |

The three strands come from Clark Terry's "imitate, assimilate, innovate", with harmony as the spine. Levine is the harmony textbook, but the course can go beyond it. New material may come from general jazz pedagogy (Galper's forward motion, Barry Harris's movement scales, the linear approach). **No copied text, exercises, figures or examples from any book.** Everything is written for this app.

**The weekly Set.** Each week has exactly one of each:
- **Chapter** (or lesson topic)
- **Tune** that uses it
- **Chunk:** a progression fragment from that tune
- **Phrase:** a line Alex learns by ear, over that chunk
- **Key pair:** two keys of the week, moving round the circle of fifths

How the Set works:
- The app proposes the Set from mastery data and course order. Alex can swap any piece. The Coach Project can send one (section 9).
- Every drill, lesson and game in the week is generated from the Set:
  - the warm-up uses the key pair;
  - the target-note ladder runs over the chunk;
  - the phrase is drilled over the tune;
  - trading fours uses the tune's form.
- When the Set changes, nothing is lost: last week's items move to spaced repetition.

**One material graph.** Every learnable thing is a node: `voicing`, `chunk`, `phrase`, `tune`, `lesson`, `skill`.
- Nodes link: a tune *contains* chunks, a chunk *uses* voicings, a phrase *fits* a chunk, a lesson *teaches* a skill.
- Mastery lives on nodes. Practising a tune updates its chunks and voicings too.
- Any screen can show "Used in" and "Builds on" links.

## 2. Today (the home screen)

One screen that answers "what do I do now?", with no menus to start practising.

**Top:** the Set as five linked tiles (Chapter · Tune · Chunk · Phrase · Keys), joined by a thin teal thread. Tap a tile to open it.

**Centre:** **Start session** (one big button), with a choice of 2, 10, 20 or 30 minutes. The app builds the session from the Set:

| Block | 20-min default | What runs |
|---|---|---|
| Warm-up | 4 | Movement warm-up in the key pair, plus 2 spaced-repetition items |
| Learn | 5 | Next lesson step, or the next rung of the chapter's drills |
| Language | 5 | Phrase Lab item or target-note ladder over the chunk |
| Play | 5 | The tune with the band (current rung), or trading fours |
| Close | 1 | Win / Fix / Try, one observation, Ask Claude |

**Two-minute day:** a warm-up item plus Daily Play. It counts as a practised day.

**Bottom:** a quiet line from the last Claude reply or plan, and the key ring in small.

## 3. Songs

The Coach Project sends a song block. Alex sends a photo of his sheet music; Claude analyses it.

```
SECOND-EAR-SONG v1
{"id":"slug","title":"…","composer":"…","key":"F","form":"AABA","feel":"swing","tempo":120,
 "sections":[{"name":"A1","bars":["Fmaj7","Fmaj7","Gm7","C7","Am7","D7","Gm7 C7","Fmaj7"]}, …],
 "endings":[…],"unclear":["bar 14 second chord"],"listen":[{"artist":"…","title":"…"}]}
```

- Bars hold chord symbols only, two per bar when split. No melody and no notes: Alex reads the melody from his own page.
- `unclear` lists anything Claude couldn't read. The app shows these first and lets Alex fix them before saving.
- Validate strictly, as for lessons.

**Chart screen**
- Bars are numbered to match his page, with sections marked. The current bar is huge, with the next chord small beside it.
- A mono **bar counter** ("A2 · BAR 13") is readable from the stand.
- **Numbers view:** a toggle that shows the chart in Roman numerals relative to the key. Chunks are highlighted as coloured spans.
- Loop any 2-8 bars, slow it down, transpose it.

**Tune ladder.** Each rung needs three clean passes at a target tempo.
1. Roots
2. Guide tones (scores the 7th falling to the 3rd)
3. Shells
4. Rootless voicings (the app computes good voice leading)
5. Head from the page, with the band. Timing is scored and the best take is kept as his reference.
6. One solo chorus
7. **From memory:** the fading chart hides more chords each pass until no chords are shown.
8. Second key

More tune features:
- **Keep the form:** on rungs 6-8 the band may drop out for 4 bars. Alex must come in at the right bar.
- **Trouble bars:** the bars he fumbles most, offered as a loop at half tempo.
- **Boss tune:** each unit ends with one tune, played with the band through rung 6 at the unit's target tempo. Clearing it clears the unit, together with the mastery gate.

## 4. Progressions: the chunk library

About 20 core chunks, written for this app. The list includes:
- major ii-V-I, minor ii-V-i, ii-V to a minor
- turnaround I-vi-ii-V, iii-VI-ii-V
- backdoor ii-V, tritone-sub ii-V
- blues bars 9-12, minor blues ending
- rhythm-changes bridge
- modal vamp
- sus to dominant
- ♭VI-♭VII-I, plagal minor iv
- others as judged essential

Each chunk has:
- a numbers view
- a default voicing path in every key
- links to every tune it appears in

Song blocks are auto-tagged with the chunks they contain.

**Hear the function:** the band plays a chunk in a random key. Alex answers with the bass roots, then names the chunk from four choices. It is scored on time and accuracy.

Mastery is tracked per chunk × key.

## 5. Language

### Phrase Lab
- Alex loads an audio file he owns. It stays on the device and is never sent anywhere.
- Waveform view; loop a selection; slow it to 50-100% without changing pitch (library to be approved, `[T]`).
- Pass counters for Listen · Sing · Play, with a default target of 10 each.
- **Capture:** Alex plays the phrase. The app stores his MIDI (quantised for display only) and its chord context, as a `phrase` node.
- **Assimilate:** 12 keys (key pair first), two registers, three tempos, then over the current tune wherever its chunk appears.
- **Phrase book:** the library of captured phrases, playable by the band's piano and tagged by chunk.

### Target-note ladder (forward motion)
It runs over the week's chunk or tune. Each rung needs three clean takes.
1. Target line: guide tones on beats 1 and 3
2. Approach each target from a scale step above
3. Approach from a step below
4. Chromatic approach from below
5. Enclosure: above, below, target
6. Pickups: three-note lines into the target from the "and" before
7. Free line that still lands on a target at every change

The Ear scores the target hit (±40 ms), the approach type, and how many changes were landed.

### Rhythm first
Improvise on one pitch. The Ear scores swing ratio, off-beat accents, phrase lengths and space. Then two pitches, then three.

### Movement warm-ups
Generated in the key pair: scales in 3rds, and triads and 7th arpeggios with a chromatic pickup, up and down two octaves.

## 6. Voice
- **Trading fours:** the band, with a generated solo voice, plays four bars and Alex answers with four. The Ear notes rhythm, pitch or shape pickup. One observation, no score.
- **Make it yours:** one transformation of an assimilated phrase per session: transpose, invert, displace, shorten, augment or sequence. The result is recorded as a new linked phrase.
- **Two-voice lines (later):** left-hand guide tones under a right-hand line, both scored.
- **Daily Play (Amendment 1)** uses the week's tune or chunk as backing.

## 7. Progress: one map
- **The Map:** the material graph as a calm constellation. The Set sits at the centre on the teal thread, amber marks the one weakest link, and tapping a node practises it.
- The key ring, voicing deck, phrase book and tune shelf are four views of the same data.
- **Then and now:** each month, the same ii-V-I and an 8-bar solo over the same loop, with this month's take played next to month one's.
- **Gentle calendar:** days practised and weekly challenge marks. Nothing is ever shown as a broken streak.

## 8. Premium design (Design System v2)

**Surfaces**
- Ink background with a faint Deep radial lift (40%, from the top centre).
- Cards: Deep, a 1 px Line border, and a 1 px inner top highlight at 6% Paper.
- Radius: 20 px on cards, 14 px on buttons, 999 px on chips.
- A static 2-3% grain layer, off with reduced motion or low battery.
- No shadows. Active elements get a teal glow (Teal at 18%, 24 px blur).

**Type**
- Space Grotesk 600 for chords and titles, with tabular figures.
- True glyphs (∆ ø ♭ ♯). Superscript extensions at 60% on the cap line.
- JetBrains Mono capitals with 0.2 em tracking for the machine voice.
- Strict size scale: 12 / 14 / 17 / 22 / 32 / 56 / 112 px.

**Signature motion** (≤ 300 ms, reduced motion respected)
- **Resolve:** notes snap onto their keys and a thin teal line draws through them.
- **The thread:** connections draw left to right.
- **Breath:** the chord symbol scales 100 → 102% on count-in beats only.
- **Page transitions:** View Transitions with shared elements, falling back to a fade.

**Touch and sound**
- Haptics: 8-12 ms ticks. Off by default; turned on on the Pixel 10.
- UI sound: a soft tuned tick, and a two-note resolve in the session's key. Off by default.

**Detail**
- Designed empty states: a sparse field of dots and one line of text.
- No spinners: a noise-to-line draw instead.
- Onboarding: 4 skippable screens. Connect, calibrate, see Resolve, choose the first Set.
- **Stand mode:** bigger type, fewer elements, screen kept on, a brightness hint.
- One hero and at most one amber focus per screen.
- 60 fps on the Pixel 6 during playback.

**Feel check before each stage ships:** screenshots of every new screen in both orientations, contrast checks, a 10-second recording of Resolve and the thread, and the frame rate.

## 9. Coach Project integration
- New packet types: `song-request` (Alex attaches the photo in the chat) and `set-request`.
- New blocks:
  - `SECOND-EAR-SONG v1`
  - `SECOND-EAR-SET v1`:
    ```
    SECOND-EAR-SET v1
    {"week_of":"YYYY-MM-DD","chapter":"Levine Ch 3 …","tune":"<song id or title>",
     "chunk":"<chunk id>","phrase_hint":"what to find by ear and on which recording",
     "keys":["Db","Ab"],"note":"one sentence"}
    ```
- New lesson step types: `chunk`, `tune`, `ladder`, `phrase`.
- Every packet includes the current Set and the graph neighbours of what was practised.
- `docs/coach-formats.md` documents every block format. A **Copy formats** button puts it on the clipboard for the Project's knowledge file.

## 10. Data model additions
- `nodes`, `links`, `sets`, `songs`, `phrases`, `audioRefs` (local only), `monthlyTakes`.
- Migrations for each.
- Export covers everything except audio files.

## 11. Copyright and privacy (enforced in code)
- Store chord symbols, form and Alex's own MIDI. Never written melodies from sheet music.
- Audio files stay on the phone and never go to Claude or anywhere else.
- Packets describe phrases by Alex's MIDI, never by the recording.

## 12. Stage table (replaces the previous one from Stage 3 on)

| Stage | Build | Done when Alex can… |
|---|---|---|
| 3 | Material graph and Set, **Today**, session builder, Design System v2, importer for REPLY, PLAN, LESSON, SET | Open the app, see this week's Set, tap Start and get a session built from it, with the new look. |
| 4 | **Songs:** song block, chart, bar counter, numbers view, tune ladder rungs 1-5, loops, trouble bars | Import a tune from a photo via Claude, fix an unclear bar, and climb to rung 5 with the band. |
| 5 | **Chunk library**, auto-tagging, Hear the function; rungs 6-8, fading chart, keep the form, boss tune | See a tune's chunks, drill one in 12 keys, play a tune from memory. |
| 6 | **Language:** Phrase Lab, phrase book, 12-key assimilation, target-note ladder, rhythm-first, movement warm-ups | Load a recording, capture a phrase, drill it in the key pair, climb three ladder rungs. |
| 7 | **Voice and progress:** trading fours, Make it yours, the Map, then and now, haptics and UI sound | Trade fours on the week's tune and compare this month with month one. |
| 8 | Two-voice lines; remaining units, each with lessons, a boss tune and chunks | Each unit passes the Stage 2 checks and has a boss tune. |

## 13. New `[T]` items
1. Pitch-preserving slow-down on the Pixel 6: which library, its licence, CPU load, and quality at 50%.
2. Can Chrome on Android keep a file handle to an audio file between sessions?
3. View Transitions API support in the Pixels' Chrome.
4. Frame rate of the Map with 300+ nodes on the Pixel 6.
5. Do Web Audio playback (band plus a recording) and Web MIDI input run together without glitches?

---

## Build notes (Claude Code, 17 Dec 2026)

**Where things stand.** Stage 2 (Woodshed Units 1-2) is built and deployed and waiting on Alex's check. The new Stage 3 starts after that.

**Changed by this amendment**
- **Navigation.** **Today** becomes the home screen. The Woodshed tab folds into it: its drills, mastery boxes and band become the Learn and Play blocks. **Play** (free play with the Ear) stays as the place to just play.
- **Sessions.** Five blocks (Warm-up, Learn, Language, Play, Close) replace three, and a 2-minute day is added. Until Language (Stage 6) and Songs (Stage 4) exist, those blocks run what is already built:
  - the Language block runs the Stage 2 guide-tone loop drills (the first rung of the target-note ladder);
  - the Play block runs Over the loop on the Set's chunk.
- **Mastery.** It moves onto graph nodes. The Stage 2 `mastery` rows (skill × key) map one to one onto `skill` nodes per key, so no progress is lost. The migration keeps the old store until the new one is verified.
- **Design.**
  - Today the cards and buttons use drop shadows and a free type scale. v2 removes the shadows, enforces 12/14/17/22/32/56/112 px and adds grain, Resolve, the thread and View Transitions.
  - The phone compaction rules (touch targets of at least 56 px) stay.
- **Stand mode** and **onboarding** are new in Stage 3.

**Cut or unscheduled** (needs Alex's yes)
- **Arc mode** (synth loops into tracks, the old Stage 5) is not in the new table. Is ARC cut, or parked after Stage 8? Until he answers, it is parked, not deleted.
- **Bridge / Chord Cards** (the old Stage 4) is also missing. It overlaps the "voicing deck", so it is folded in there for Stage 7 unless he says otherwise.
- **Amendment 2's lesson player** is not named in the new table, only the LESSON importer. Importing lessons with no way to play them is no use, so the lesson player ships in Stage 3 with the importer. The `listen` and `think` steps come along too.

**Open questions**
- **Amendment 1 has never reached this repo.** Daily Play, the "70 cm rule" and calibration come from it. Until Alex pastes it, those are built from the one-line mentions here.
- **Haptics per phone.** The app cannot reliably tell a Pixel 6 from a Pixel 10. Settings are already stored per phone, so haptics default to off and Alex turns them on on the Pixel 10.
- **Pitch-preserving slow-down** needs a new dependency: ask before Stage 6.
  - Signalsmith Stretch (MIT, WebAssembly) is the first choice.
  - SoundTouchJS (LGPL-2.1) is the fallback.
- **Audio file handles.** Chrome on Android has no `showOpenFilePicker`, so a handle probably cannot survive a restart ([T] 2). The fallback: with Alex's consent, keep a private copy in the app's on-device storage (OPFS). It never leaves the phone and is never exported.
- **Frame rate** can only be measured on the Pixels. Stage 3 adds a frame-rate readout to Diagnostics so Alex can report it.
- **Brief filename.** The brief lives at `docs/BRIEF.md` (the amendment says `SECOND_EAR_Brief.md`). Kept as is, so links don't break.
