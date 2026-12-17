// The course map: units → skills → drills. Skill and drill IDs are published
// to the Coach Project, so once shipped they never change. Levine chapters are
// referenced by number and title only; Alex fills in his page numbers.

export type DrillKind = 'build' | 'move' | 'loop';
/** What a played chord has to be. */
export type Requirement = 'all-tones' | 'root-position' | 'shell' | 'guide-tones';
/** What a loop drill scores. */
export type LoopGoal = 'land-3-7' | 'land-3-7-twice' | 'rh-chord-tones' | 'guide-tone-line';

export interface Drill {
  id: string;
  kind: DrillKind;
  title: string;
  /** One line shown while it runs. */
  how: string;
  req?: Requirement;
  goal?: LoopGoal;
}

export interface Skill {
  id: string;
  title: string;
  why: string;
  drills: Drill[];
}

export interface Chapter { n: number; title: string }

export interface Unit {
  n: number;
  title: string;
  chapters: Chapter[];
  bridge: string;
  skills: Skill[];
}

export const COURSE: Unit[] = [
  {
    n: 1,
    title: 'Seventh chords and the ii-V-I',
    chapters: [{ n: 1, title: 'Intervals and Triads' }, { n: 2, title: 'The Major Modes and II-V-I' }],
    bridge: 'ii-V-I in Dorian',
    skills: [
      {
        id: 'u1.qualities',
        title: 'Four seventh chords',
        why: 'Major 7, minor 7, dominant 7 and half-diminished are the four colours almost every tune is built from.',
        drills: [{ id: 'u1.qualities.build', kind: 'build', req: 'all-tones', title: 'Build it', how: 'Play all four notes of the chord, any order.' }],
      },
      {
        id: 'u1.iivi',
        title: 'ii-V-I in root position',
        why: 'The ii-V-I is the sentence of jazz harmony. Hearing it in every key is the first job.',
        drills: [{ id: 'u1.iivi.move', kind: 'move', req: 'root-position', title: 'Move it', how: 'Root at the bottom, all four notes, chord by chord.' }],
      },
      {
        id: 'u1.guide',
        title: 'Guide tones',
        why: 'The 3rd and 7th say what a chord is. Through a ii-V-I the 7th falls a step to the next 3rd.',
        drills: [{ id: 'u1.guide.move', kind: 'move', req: 'guide-tones', title: 'Move it', how: 'Just the 3rd and 7th. Let each 7th fall to the next 3rd.' }],
      },
      {
        id: 'u1.landing',
        title: 'Land on 3 and 7',
        why: 'Improvising starts here: one note per bar, and it is a 3rd or a 7th, on beat 1.',
        drills: [{ id: 'u1.landing.loop', kind: 'loop', goal: 'land-3-7', title: 'Over the loop', how: 'One note per bar, on beat 1, and make it a 3rd or a 7th.' }],
      },
      {
        id: 'u1.landing2',
        title: 'Two notes per bar',
        why: 'Beats 1 and 3, both on a 3rd or 7th: the line starts to move with the changes.',
        drills: [{ id: 'u1.landing2.loop', kind: 'loop', goal: 'land-3-7-twice', title: 'Over the loop', how: 'Two notes a bar, on beats 1 and 3, each a 3rd or a 7th.' }],
      },
    ],
  },
  {
    n: 2,
    title: 'Shells',
    chapters: [{ n: 3, title: 'Three-Note Voicings' }],
    bridge: 'shell stabs',
    skills: [
      {
        id: 'u2.shells',
        title: 'Shells through ii-V-I',
        why: 'Root, 3rd and 7th: the whole chord in three notes. Alternate 1-3-7 and 1-7-3 and the 7th falls to the 3rd by itself.',
        drills: [{ id: 'u2.shells.move', kind: 'move', req: 'shell', title: 'Move it', how: 'Root, 3rd, 7th. Alternate 1-3-7 and 1-7-3 so the top voice steps down.' }],
      },
      {
        id: 'u2.rhtones',
        title: 'Right hand on chord tones',
        why: 'Shells in the left hand, 8th notes on 1-3-5-7 in the right: the changes come out of the line.',
        drills: [{ id: 'u2.rhtones.loop', kind: 'loop', goal: 'rh-chord-tones', title: 'Over the loop', how: 'Shells in the left hand, 8ths in the right on chord tones.' }],
      },
      {
        id: 'u2.gtline',
        title: 'Guide-tone lines',
        why: 'A melody made only of 3rds and 7ths, moving by step or holding: the spine of a solo.',
        drills: [{ id: 'u2.gtline.loop', kind: 'loop', goal: 'guide-tone-line', title: 'Over the loop', how: 'One note a bar, a 3rd or 7th, moving by a step or staying put.' }],
      },
    ],
  },
];

export const ALL_SKILLS: (Skill & { unit: number })[] = COURSE.flatMap((u) => u.skills.map((s) => ({ ...s, unit: u.n })));
export const skillById = (id: string) => ALL_SKILLS.find((s) => s.id === id) ?? null;
export const unitOf = (skillId: string) => COURSE.find((u) => u.skills.some((s) => s.id === skillId)) ?? null;
export const chapterRef = (c: Chapter) => `Levine Ch ${c.n} · ${c.title}`;
