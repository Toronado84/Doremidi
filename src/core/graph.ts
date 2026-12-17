// The material graph (Amendment 3): chapters, skills, chunks, tunes and lessons
// as one web, so any card can say what it builds on and where it is used.
// Built from the course map, the chunk library, Sets and lessons. Pure.
import { ALL_CHAPTERS, ALL_SKILLS, COURSE, drillById } from './course.ts';
import { CHUNKS } from './chunks.ts';
import type { Lesson } from './blocks.ts';
import type { WeekSet } from './set.ts';

export type NodeKind = 'chapter' | 'skill' | 'chunk' | 'tune' | 'lesson';
export interface GNode { id: string; kind: NodeKind; title: string }
/** `from` builds on `to`; read backwards, `to` is used in `from`. */
export interface GLink { from: string; to: string }
export interface Graph { nodes: Map<string, GNode>; links: GLink[] }

const slug = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const tuneId = (title: string) => `tune:${slug(title)}`;

export function buildGraph(sets: WeekSet[] = [], lessons: Lesson[] = []): Graph {
  const nodes = new Map<string, GNode>();
  const links: GLink[] = [];
  const add = (n: GNode) => { if (!nodes.has(n.id)) nodes.set(n.id, n); };
  const link = (from: string, to: string) => {
    if (from !== to && nodes.has(from) && nodes.has(to) && !links.some((l) => l.from === from && l.to === to)) links.push({ from, to });
  };

  for (const c of ALL_CHAPTERS) add({ id: `ch:${c.n}`, kind: 'chapter', title: `Ch ${c.n} · ${c.title}` });
  for (const s of ALL_SKILLS) add({ id: s.id, kind: 'skill', title: s.title });
  for (const c of CHUNKS) add({ id: `chunk:${c.id}`, kind: 'chunk', title: c.name });

  for (const u of COURSE) {
    u.skills.forEach((s, i) => {
      link(s.id, `ch:${s.chapter}`);
      if (i > 0) link(s.id, u.skills[i - 1].id);
    });
    // A unit's chunks are played with its loop skills.
    for (const id of u.chunks) for (const s of u.skills.filter((x) => x.drills[0].kind === 'loop')) link(`chunk:${id}`, s.id);
  }
  for (const c of CHUNKS) for (const t of c.heardIn) {
    add({ id: tuneId(t), kind: 'tune', title: t });
    link(tuneId(t), `chunk:${c.id}`);
  }
  for (const s of sets) if (s.tune) {
    add({ id: tuneId(s.tune.title), kind: 'tune', title: s.tune.title });
    link(tuneId(s.tune.title), `chunk:${s.chunk}`);
  }
  for (const l of lessons) {
    const id = `lesson:${l.id}`;
    add({ id, kind: 'lesson', title: l.title });
    const n = l.chapter.match(/Ch(?:apter)?\.?\s*(\d{1,2})/i);
    if (n) link(id, `ch:${n[1]}`);
    for (const st of l.steps) if (st.t === 'drill') {
      const d = drillById(st.id);
      if (d) link(id, d.skill);
    }
  }
  return { nodes, links };
}

export const buildsOn = (g: Graph, id: string) => g.links.filter((l) => l.from === id).map((l) => g.nodes.get(l.to)!);
export const usedIn = (g: Graph, id: string) => g.links.filter((l) => l.to === id).map((l) => g.nodes.get(l.from)!);
