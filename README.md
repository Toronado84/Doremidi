# SECOND EAR

A personal practice and composition coach that listens to a piano and synth rig over USB (MIDI and audio). Two modes: **Woodshed** (jazz piano, following the chapter order of Mark Levine's *The Jazz Piano Book*) and **Arc** (synth loops into finished tracks).

It is an installable web app (PWA) for Chrome on Android. It is **listen-only**: it never sends MIDI. It makes no network calls after the first load.

**Status: Stage 0** (PWA shell, MIDI and audio input, Diagnostics). The build brief is in [`docs/BRIEF.md`](docs/BRIEF.md).

## Use it

Open the deployed URL in Chrome on the phone, then use the menu's **Add to Home screen** (or **Install app**). After the first load it works offline.

- Deployed URL: `https://toronado84.github.io/doremidi/` (once GitHub Pages is switched on, see below)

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
- **Port choice.** The app listens to exactly one input. It prefers a port named after "MIDI I/O Port" and never auto-picks a "Mixer Control" or "L6 Editor" port. Alex's choice is remembered by id and by name.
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
| 6 | Does `claude.ai/new?project=…&q=…` open inside the Project in the Claude app? | Stage 3 | Share sheet, then Copy |
| – | Digitakt II Program Change → pattern name (0 = A01, 17 = B02) | `core/format.ts` | Raw program number is always shown |
| – | Android may give a reconnected port a new id | `io/midi.ts` | Re-match by name |

The **Copy report** button on Diagnostics copies a plain-text summary (ports, clock, Program Changes, audio settings, battery) that answers most of these.

## Changelog

### Stage 0 (16 Dec 2026)
- Installable PWA with offline service worker, landscape-first layout, nav rail on the right edge (bottom bar in portrait).
- Web MIDI input (listen-only): port list, auto-pick of the rig port, hot-plug, choice remembered.
- Diagnostics: live MIDI log with note names and MIDI numbers, Program Change log with channel and Digitakt pattern name, clock BPM or "NO CLOCK" with transport state, stereo audio meter (peak and RMS, dBFS) with the input's real channel count and processing flags, wake lock, copyable report.
- Live (Stage 0 version): the last note huge, every sounding note (held or pedalled), pedal state, backing bass note, clock.
- Settings: MIDI and audio input, channel map, player channels, hand split, note naming (scientific or Elektron), flats or sharps, session length, coach detail, fallback tempo, Coach Project ID, export and import.
- IndexedDB with versioned migrations; all stores from the brief created.
- Design tokens in `src/styles/tokens.css`.
