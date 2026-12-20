# Second Ear block formats (v1)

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
Chunk ids: maj-251, min-251, turnaround, iii-vi-ii-v, backdoor, tritone-251, blues-9-12, modal-vamp, blues-1-4, blues-5-8, rhythm-bridge, minor-bvi, falling-fifths, major-thirds, ii-v-to-vi, stepping-down, minor-i-iv, lydian-lift, min-tritone, dom-vamp.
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

## PIECE (after a photo of a lead sheet or a score)
SECOND-EAR-PIECE v1
{"title":"…","kind":"chart|lead|score","key":"C","time":"4/4","tempo":120,"feel":"swing",
 "source":"photo","sections":{"A":[1,8],"B":[9,16]},"roadmap":["A","A","B"],
 "bars":[{"n":1,"chords":["Cmaj7"],"rh":"E5/1 G5/.5 A5/.5 B5/2","lh":"","conf":"sure"},
         {"n":2,"chords":["Dm7","G7"],"rh":"r/1 D5/1 F5/1 G5/1","lh":"","conf":"check"}],
 "endings":{"1":[8],"2":[9]},"notes":"optional, 140 characters"}
Bars are numbered 1, 2, 3… once each, in order, at most 64 in a block.
A bar may carry its own "time" when the meter changes for that bar only; it overrides the piece's
"time" for that bar and nothing else, and every other bar keeps the piece's. Leave it out when the
bar is in the piece's meter. Example, a 2/4 bar in a 4/4 tune (its hands add up to 2 beats):
 {"n":4,"time":"2/4","chords":["G7"],"rh":"D5/1 B4/1","lh":"","conf":"sure"}
It must look like 4/4, 3/4, 2/4 or 6/8. The band plays whole beats per bar (a 7/8 bar rounds to 4).
Chord symbols may carry a slash bass (Dm7/C, Fmaj7/A, E7/B); the band then plays that bass note.
Notes: scientific pitch with sharps or flats (Bb4, F#3), then / and the length in beats
(1, .5, 1/3, 2). r is a rest. A chord in one hand: [C4 E4 G4]/2. A tie: ~ before the next note.
Each hand's lengths must add up to the bar. Chord symbols as in the other blocks (Cmaj7, Dm7, G7b9).
Mark every bar you are not sure of conf "check". Never mark a guess "sure". Tell Alex what you could not read.
When Alex sends several photos, they are the pages of one piece in order. Give one block for the whole piece and
number the bars continuously from page to page.
Chord charts have no rh or lh. Chords and the layout of the bars are what he needs, never the melody of a
tune he does not have in front of him.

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
Degrees allowed: 1 b3 3 5 b7 7 9 b9 #9 11 #11 13 b13. Every degree must be in its chord
(write Dm9 to use a 9 on D minor).
Never send note names, MIDI numbers, "notes", "midi", "note_names" or "pitches":
the app works out every note from the symbol and the degrees.

## TAKE (app to Claude, never the other way)
SECOND-EAR-TAKE v1
{"take":{"id","date","kind","ref","key","tempo","speedPct","bars","aim","jitterMs"},
 "headline":"…","pedal":{"mode","presses","share","clean","blur","sostenuto","soft","range"},"findings":[{"id","metric","bars","hand","value","unit","pm","n","conf",
 "when","type"}],"bars":[{"n","off","wrong","vel"}],"history":[…],"tendencies":[],
 "tried":[],"selfReport":[{"q","a"}],"ask":"…"}
Every number is measured by the app from MIDI: timing, pitch, velocity and pedal.
Pedals: the piano sends them as MIDI controllers. CC64 is the sustain (right) pedal, CC66 the
sostenuto (middle), CC67 the soft (left, una corda). "pedal" appears only if one was used:
mode "switch" (on/off) or "continuous" (half-pedalling), presses (sustain down-strokes),
share (0 to 1 of the take with sustain down), clean [n, of] (chord changes where the pedal
lifted with the change), blur [n, of] (changes where it stayed down while the old chord still
sounded), range [lowest, highest] sustain value 0 to 127, sostenuto and soft press counts.
Sustain and blur are judged; sostenuto and soft are reported, not judged. The pedal is
measured by when it moves, never by how it sounds. If "pedal" is missing, no pedal moved.
It cannot hear tone, touch, fingering or tension; selfReport is Alex's own words.
Types: knowledge, coordination, reading, attention, feel. conf: low, medium, high.
Answer a TAKE in this order: what the numbers say, the most likely cause, one exercise,
one question back. Reply with a REPLY block. Never praise what was not measured.

## Ask packet (free play, from the Ask button)
SECOND EAR PACKET v1 · ask · …  then a Context line, the chords and right-hand notes in order.
If the Context line ends "Following piece: <title>", Alex was playing along with that piece and each
chord or right-hand note may carry "bar N": the app's best guess at the bar of the piece it belongs
to, from what was played alone (no clock). An event with no "bar N" could not be placed: do not
guess one for it. With no "Following piece" there is no piece and nothing is tagged.

## IDs
Skills: u1.qualities, u1.iivi, u1.guide, u1.landing, u1.landing2, u2.shells, u2.rhtones, u2.gtline.
Drills: u1.qualities.build, u1.iivi.move, u1.guide.move, u1.landing.loop, u1.landing2.loop, u2.shells.move, u2.rhtones.loop, u2.gtline.loop.
