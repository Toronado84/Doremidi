// One-line teaching notes for what the Ear hears, in the app's own words.
// Levine is referenced by chapter number and title only (brief rule 2).
import type { Chord } from './chords.ts';
import type { Voicing } from './voicing.ts';

export interface Lesson { text: string; chapter: string | null }

const CH = {
  c1: 'Ch 1 · Intervals and Triads',
  c2: 'Ch 2 · The Major Modes and II-V-I',
  c3: 'Ch 3 · Three-Note Voicings',
  c4: 'Ch 4 · Sus and Phrygian Chords',
  c5: 'Ch 5 · Adding Notes to Three-Note Voicings',
  c7: 'Ch 7 · Left-Hand Voicings',
  c12: 'Ch 12 · So What Chords',
  c13: 'Ch 13 · Fourth Chords',
  c14: 'Ch 14 · Upper Structures',
};

function chordLesson(c: Chord): Lesson {
  const t = new Set(c.tensions);
  switch (c.family) {
    case 'maj':
      return c.seventh === 'M'
        ? { text: 'Major 7th: the 7 sits a half step under the root, bright but at rest. The I chord.', chapter: t.size ? CH.c5 : CH.c2 }
        : c.degrees.size >= 3 && [...c.degrees.values()].includes('6')
          ? { text: 'Major 6: the 6 in place of the 7 keeps it sweet and settled. Another I chord.', chapter: CH.c5 }
          : { text: 'Major triad: root, 3rd, 5th. Add the 7 or the 6 to make it sound like jazz.', chapter: CH.c1 };
    case 'dom':
      return t.has('♭9') || t.has('♯9') || t.has('♭13') || t.has('♯11')
        ? { text: 'Altered dominant: the 3rd and ♭7 still make the tritone; the altered tensions add pull towards the I.', chapter: CH.c5 }
        : { text: 'Dominant: the 3rd and ♭7 form a tritone that wants to resolve. The V chord.', chapter: t.size ? CH.c5 : CH.c2 };
    case 'min':
      if (c.seventh === 'M') return { text: 'Minor-major 7th: the home chord of melodic minor. Dark, a little suspended.', chapter: CH.c5 };
      if (c.seventh === 'm') return { text: 'Minor 7th: the ii of a major key, or home in Dorian. The deep-house minor.', chapter: t.size ? CH.c5 : CH.c2 };
      return { text: 'Minor: the ♭3 darkens it. The natural 6 on top is the Dorian sound.', chapter: CH.c1 };
    case 'half-dim': return { text: 'Half-diminished: ♭3, ♭5, ♭7. The ii of a minor key.', chapter: CH.c2 };
    case 'dim': return { text: 'Diminished: stacked minor 3rds, symmetrical. A passing chord between neighbours.', chapter: CH.c1 };
    case 'sus':
      return t.has('♭9')
        ? { text: 'Sus ♭9: the Phrygian chord. Dark and modal, close to dub techno.', chapter: CH.c4 }
        : { text: 'Sus: the 4 replaces the 3, so the chord floats instead of pulling home.', chapter: CH.c4 };
    case 'aug': return { text: 'Augmented: the raised 5th wants to move up by a half step.', chapter: CH.c1 };
    default: return { text: 'Root and 5th only: no 3rd, so neither major nor minor yet.', chapter: CH.c1 };
  }
}

export function lessonFor(c: Chord, v: Voicing | null): Lesson {
  switch (v?.type) {
    case 'guide tones': return { text: 'Guide tones: just the 3rd and 7th. They alone tell you the chord quality.', chapter: CH.c3 };
    case 'shell 1-3-7': return { text: 'Shell, 3rd in the middle: root, 3rd, 7th. Alternate it with 1-7-3 through a ii-V-I.', chapter: CH.c3 };
    case 'shell 1-7-3': return { text: 'Shell, 7th in the middle: root, 7th, 3rd. The 7th falls a step to the next 3rd.', chapter: CH.c3 };
    case 'rootless A': return { text: 'Rootless A: 3rd at the bottom, the bass plays the root. Your hand only colours.', chapter: CH.c7 };
    case 'rootless B': return { text: 'Rootless B: 7th at the bottom. Pair it with A voicings for smooth ii-V-Is.', chapter: CH.c7 };
    case 'so what': return { text: 'So What chord: three 4ths and a major 3rd on top. Modal, open, very dub techno.', chapter: CH.c12 };
    case 'quartal': return { text: 'Fourth chord: stacked 4ths, no clear root. Floats over a modal bass.', chapter: CH.c13 };
    case 'upper structure': return { text: 'Upper structure: a bright triad on top of the dominant, giving its tensions.', chapter: CH.c14 };
  }
  return chordLesson(c);
}

/** The 3rd and 7th as {degree, pitch class}, in that order, when present. */
export function guideTones(c: Chord): { degree: string; pc: number }[] {
  const out: { degree: string; pc: number }[] = [];
  for (const want of [['3', '♭3'], ['7', '♭7', '°7']]) {
    for (const [pc, d] of c.degrees) if (want.includes(d)) { out.push({ degree: d, pc }); break; }
  }
  return out;
}
