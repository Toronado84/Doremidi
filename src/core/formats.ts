// The block formats the Coach Project sends back, written once. The Copy
// button in Settings and docs/coach-formats.md both come from this text.
import { ALLOWED_DEGREES } from './symbols.ts';
import { CHUNKS } from './chunks.ts';
import { ALL_DRILLS, ALL_SKILLS } from './course.ts';

export function coachFormats(): string {
  return `# Second Ear block formats (v1)

Every block goes last in the reply, in a code block, nothing after it. The app
finds the last block of each type anywhere in a pasted or shared reply.
Valid JSON only. Keys: C Db D Eb E F Gb G Ab A Bb B (sharps are turned into flats).
Tempo: 60-160. Text fields: one short sentence each.

## REPLY (after an Ask, Take or Session packet)
SECOND-EAR-REPLY v1
{"take":"<take id or empty>","win":"…","fix":"…","try":"…","why":"…",
 "drill":{"id":"<drill id>","key":"Db","tempo":90},"note":"optional"}
win, fix, try, why, note: 140 characters at most.

## PLAN (after a Week packet)
SECOND-EAR-PLAN v1
{"week_of":"YYYY-MM-DD","focus":"…","unit":1,
 "warmup":[{"skill":"<skill id>","key":"Db"}],
 "drills":[{"id":"<drill id>","keys":["Db","Ab"],"tempo":90}],
 "targets":{"time_to_voice_ms":1800},"note":"…"}
Warm-up 3-6 items, drills 1-3. A plan steers the week; it never marks mastery.

## SET (after a set-request)
SECOND-EAR-SET v1
{"week_of":"YYYY-MM-DD","chapter":"Levine Ch 2 · <title>","tune":"<title>",
 "chunk":"<chunk id>","phrase_hint":"…","keys":["Db","Ab"],"note":""}
Chunk ids: ${CHUNKS.map((c) => c.id).join(', ')}.
Tune and chapter are references only: never send melody or book text.

## NOTE (a note for the notebook, after a weekly lesson or any chat)
SECOND-EAR-NOTE v1
{"title":"…","body":"…","assign":["…"],"goal":"optional"}
title: 80 characters at most. body: 600 characters at most, plain sentences, no lists.
assign: up to 5 short exercises, 80 characters each. goal: a goal in Alex's words, if he has just set one.
The app keeps a note in the notebook and shows it on Today. It changes nothing else.

## WEEK (what the app sends you, so you know its shape)
SECOND-EAR-WEEK v1
{"week":{…},"set":"…","goal":{…},"tendencies":[…],"resolved":[…],"tried":[…],"learning":{…},"takesList":[…],"questions":["…"]}
Answer it with a lesson in plain prose and finish with one NOTE block.

## LESSON
SECOND-EAR-LESSON v1
{"id":"lowercase-slug","title":"…","unit":1,"chapter":"Levine Ch 2 · <title>",
 "minutes":10,"key":"C","tempo":80,"steps":[ … 1 to 14 steps … ]}

Steps ("t" is the type):
- {"t":"say","text":"…"}                 up to 280 characters
- {"t":"think","text":"…"}               a question to sit with
- {"t":"chord","symbol":"Dm7","build":["b3","b7"],"say":"…"}
- {"t":"circle","show":["C","F","Bb"],"arrows":true,"say":"…"}
- {"t":"progression","chords":["Dm7","G7","Cmaj7"],"bars":[1,1,2],"voicing":["3","7"],"say":"…"}
- {"t":"play","kind":"chord","chord":"Cmaj7","degrees":["3","7","9"],"goal":"…","say":"…"}
- {"t":"play","kind":"progression","chords":[…],"voicing":["3","7"],"goal":"…","say":"…"}
- {"t":"play","kind":"improv","chords":[…],"goal":"…","say":"…"}
- {"t":"drill","id":"<drill id>","keys":["C","F"],"tempo":80}
- {"t":"listen","items":[{"artist":"…","title":"…","why":"…"}]}   no links

Chord symbols in ASCII: Cmaj7 Dm7 G7 Bm7b5 Bdim7 E7b9 G7#11 F13 C7alt C/E.
Degrees allowed: ${ALLOWED_DEGREES.join(' ')}. Every degree must be in its chord
(write Dm9 to use a 9 on D minor).
Never send note names, MIDI numbers, "notes", "midi", "note_names" or "pitches":
the app works out every note from the symbol and the degrees.

## TAKE (app to Claude, never the other way)
SECOND-EAR-TAKE v1
{"take":{"id","date","kind","ref","key","tempo","speedPct","bars","aim","jitterMs"},
 "headline":"…","findings":[{"id","metric","bars","hand","value","unit","pm","n","conf",
 "when","type"}],"bars":[{"n","off","wrong","vel"}],"history":[…],"tendencies":[],
 "tried":[],"selfReport":[{"q","a"}],"ask":"…"}
Every number is measured by the app from MIDI: timing, pitch, velocity and pedal.
It cannot hear tone, touch, fingering or tension; selfReport is Alex's own words.
Types: knowledge, coordination, reading, attention, feel. conf: low, medium, high.
Answer a TAKE in this order: what the numbers say, the most likely cause, one exercise,
one question back. Reply with a REPLY block. Never praise what was not measured.

## IDs
Skills: ${ALL_SKILLS.map((s) => s.id).join(', ')}.
Drills: ${ALL_DRILLS.map((d) => d.id).join(', ')}.
`;
}
