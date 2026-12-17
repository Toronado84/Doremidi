# SECOND EAR

A personal practice and composition coach that listens to a piano and synth rig over USB (MIDI and audio). Two modes: **Woodshed** (jazz piano, following the chapter order of Mark Levine's *The Jazz Piano Book*) and **Arc** (synth loops into finished tracks).

It is an installable web app (PWA) for Chrome on Android. It is **listen-only**: it never sends MIDI. It makes no network calls after the first load.

**Status: Stage 0** (PWA shell, MIDI and audio input, Diagnostics). The build brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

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
| `vite` (dev) | build and dev server | MIT |
| `typescript` (dev) | type checking | Apache-2.0 |

Fonts are self-hosted from Google Fonts (all SIL Open Font License 1.1): Space Grotesk 600, Inter (variable), JetBrains Mono 500. Latin subset only: musical symbols such as ♭ and ♯ fall back to the phone's system font.

No framework: there are a handful of screens, and live views redraw with `requestAnimationFrame`.

## Layout

```
src/
  core/      pure logic, unit-tested: notes, MIDI parsing, clock, settings and channel roles, formatting
  io/        browser APIs: Web MIDI (listen-only), audio input and meter, wake lock, battery
  store/     IndexedDB: versioned migrations, export/import
  screens/   Live (Stage 0 version), Diagnostics, Settings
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
| – | Kawai and Digitakt Program Changes both on ch 1 through the L6max | `app.ts` | Turn off the piano's Program Change transmit, or move the Digitakt's PC channel |

The **Copy report** button on Diagnostics copies a plain-text summary (ports, clock, Program Changes, audio settings, battery) that answers most of these.

## Changelog

### Brief v4 (17 Dec 2026)
- Amendment 3 recorded in `docs/AMENDMENT_3.md` and merged into `docs/BRIEF.md`: the weekly Set, the material graph, Today, Songs, the chunk library, Language, Voice, Design System v2, and a new stage table from Stage 3 on.
- Arc mode parked, Bridge folded into the voicing deck (Stage 7), and the lesson player moved into Stage 3. All three await Alex's yes.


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
