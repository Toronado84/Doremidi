# SECOND EAR: Amendment 2 (lessons pushed in from Claude) · 16 Dec 2026

Received from Alex on 16 Dec 2026, after Stage 1. Where it conflicts with the brief, this wins. Merged into `docs/BRIEF.md` (v3). Build notes are at the end.

## 1. The idea
Alex's Claude Project writes a **lesson** from what he needs. He sends it into the app, and the app turns it into an interactive lesson: it shows the keys, plays the sound, runs the band, checks what he plays, and shows where the chords sit on the circle of fifths. The lesson reaches the app as a block of text (the same routes as the reply and plan blocks). **No API.**

Three block types now exist, told apart by their first line: `SECOND-EAR-REPLY v1`, `SECOND-EAR-PLAN v1`, `SECOND-EAR-LESSON v1`. One importer handles all three (Share Target, clipboard banner, paste box), and shows the user what it found.

## 2. The lesson block
```
SECOND-EAR-LESSON v1
{"id":"slug","title":"…","unit":1,"chapter":"Levine Ch 2 …","minutes":10,
 "key":"D","tempo":80,"steps":[ … ]}
```
Step types (`t`):

| t | Fields | What the app does |
|---|---|---|
| `say` | text | A calm text card. |
| `chord` | symbol, build[], say | Builds the chord on the keyboard one degree at a time, in the order given, playing each stage. "Listen" repeats it. |
| `circle` | show[], arrows?, say | Circle of fifths with those keys lit. With `arrows`, draws the cycle between them. |
| `progression` | chords[], bars[], voicing[]?, say | Shows the changes with the current chord huge. The built-in band plays them. |
| `play` | kind (`chord`, `progression`, `improv`) plus chord(s), degrees or voicing, goal?, say | Alex plays. The Ear checks it (below). |
| `drill` | id, keys[], tempo | Hands over to an existing drill from `course.json`, then returns to the lesson. |
| `listen` | items[{artist,title,why}] | A list card. Text only, no playback and no links. |
| `think` | text | A question card with a **"Tell Claude"** button that builds an Ask card (section 4). |

## 3. Rules the app enforces
- **The app computes the notes.** A lesson holds chord symbols and degrees only. Use `tonal` to get the notes in the key, and place the voicing in the chord band (default MIDI 52-72), keeping each voice leading as short as possible. Never accept note names or MIDI numbers from the block.
- **Validate strictly** before showing a preview:
  - The chord symbol parses. Symbols are ASCII (`Cmaj7`, `Dm7`, `G7`, `Bm7b5`, `Bdim7`, `E7b9`, `G7#11`, `Dm9`, `G13`, `Csus4`). Display them as C∆7, Bø7, and so on.
  - Every degree is in the allowed set (`1 b3 3 5 b7 7 9 b9 #9 11 #11 13 b13`) and **exists in that chord**.
  - Keys, tempo (60-160), step count (≤ 14), text lengths (≤ 280 characters), `drill.id` exists, `id` is a slug.
  - On any error, show one clear line (which step and why) and keep the raw text. Never half-load a lesson.
- **Preview, then save.** Show title, minutes, chapter and step list, and a **Save lesson** button. Saved lessons live in a **Lessons** library, sorted newest first, with progress per lesson (step reached, finished yes or no).
- **Handle bad but valid music gracefully.** If a progression leaves the chord band or two chords can't be voiced with the given degrees, still show it and mark the step with a small amber note.

## 4. Playing a lesson
- **Lesson player** uses the same screens and design system as drills. One step per screen, a step counter in mono, a thin progress line. Controls: **Back, Listen, Slower, Skip**. Landscape first.
- **The circle of fifths is a permanent small element** on the Live and Lesson screens (a quarter-size ring in the corner, the current key lit teal, the chord's root marked). It expands to full screen on tap. `circle` steps light keys on it, and `arrows` animate the cycle left to right, ≤ 300 ms per step, honouring reduced motion.
- **`play` checks, by kind:**
  - `chord`: the played notes must contain the target degrees. Missing or extra notes show as dashed or amber, with the one-line fix. Time to voice is recorded.
  - `progression`: each chord in turn, with the band running. Record voice-leading distance and whether the 7th falls to the 3rd.
  - `improv`: loop the band over the chords. Score the share of chord tones on strong beats and the `goal` if it is one of the Ear's measures (land on a 3rd or 7th at a change, phrase length, space, approach notes). Otherwise just record and show the timeline. One finding only.
- **Results flow into progress.** `play` and `drill` steps update mastery for the matching skill and key (use the lesson's `unit` and the closest skill IDs). Add the lesson to the next **Session** packet as "Lesson done: title, steps, scores, anything he skipped".
- **`think` → "Tell Claude":** builds an Ask card containing the lesson id and title, the step text, and Alex's optional answer, then sends it by the normal Ask Claude route.

## 5. Asking for a lesson
- A **"Request a lesson"** button on the Course and Lessons screens. It builds a **Lesson request** packet and sends it the same way as Ask Claude:
  - Header: `SECOND EAR PACKET v1 · lesson-request · <date> · Unit <n>`
  - Alex's optional note ("I keep fumbling D♭", "something for dub chords"), the three weakest skill × key items with box numbers, the last five error tags with counts, the last lesson title, current unit, tempo ladder position, and minutes he has.
  - The line: "Please reply with a lesson block."
- The reply returns as a block through the Share Target, the clipboard banner or the paste box, exactly like a reply.

## 6. Sheet music
No special app feature is needed. Claude analyses the photo in the Project and returns a normal lesson block (the chord changes, small playable steps). The app must simply play **any chord progression the lesson gives**, up to 32 bars and 12 distinct chords, with the band. **Never store or display notated melodies**; the app holds chord symbols and degrees only.

## 7. Stage changes
- **Stage 3 grows:** the importer handles `LESSON`, `REPLY` and `PLAN` blocks together; the Lessons library; the lesson player with `say`, `chord`, `circle`, `progression`, `play` and `drill`; the permanent circle-of-fifths element. **"Request a lesson"** button.
- **Stage 4 gains:** `listen` and `think` steps with "Tell Claude", and lesson results in Session packets.
- **Done when Alex can:** tap Request a lesson, get Claude's lesson as a block, share it into the app, see a preview, save it, play it through (watching a chord build on the keyboard, the circle light up, the band play the changes), have his playing checked, and see the lesson in his next Session packet. A malformed lesson shows a clear one-line reason and nothing is saved.

Create **three sample lessons** (an 8-step ii-V-I guide-tone lesson, a shells lesson, and one chord-by-ear lesson) as test fixtures in `tests/fixtures/`, plus two **bad** ones (a degree that isn't in the chord, an unknown drill id). Add them to unit tests.

## 8. New `[T]` items
1. Does the Claude app let Alex share a reply's text so that SECOND EAR appears in the share sheet?
2. Is the **Lesson request → Claude → lesson block → app** loop fast enough on the phone to feel smooth? Time it and report.
3. How long is the longest lesson block Claude produces, and does the clipboard or share route cut it? Set a max block size and tell me.

## 9. Update the brief's data model
Add `lessons` (id, raw block, parsed, saved date, progress), and extend `coachLog` to record lesson imports and requests. Write the migration. Export and import still work.

---

## Build notes (Claude Code)
- **Sound without breaking listen-only.** "Plays the sound" and "the band" mean audio synthesised on the phone (Web Audio), out of the phone's speaker or headphone. No MIDI output and no SysEx, ever. Whether the phone's audio should also reach the L6max is a `[T]` for Stage 3.
- **`tonal`.** The brief allows it. Stage 1 used an in-house chord engine for recognition. For lessons, parsing ASCII symbols and spelling degrees is small enough to add to `core/chords.ts`. Adding `tonal` (MIT) stays an option if that grows, but I'll ask first.
- **Share Target** needs the manifest `share_target` entry, so SECOND EAR appears in Android's share sheet once installed. That is [T] 1.
- **Coach Project instructions** (`docs/COACH_PROJECT.md`) need a lesson-block section so Claude knows the format. I'll draft it for Alex to paste into the Project when Stage 3 starts.
