// Today (Amendment 3): the home screen. It answers "what do I do now?": the
// week's Set as five tiles on a thread, one Start button, and a quiet line
// from the coach. Starting builds the session from the Set.
import { app } from '../app.ts';
import { chunkById, chunkSymbols, numerals, realise, CHUNKS } from '../core/chunks.ts';
import { COURSE, chapterByN } from '../core/course.ts';
import { buildGraph, buildsOn, usedIn, tuneId } from '../core/graph.ts';
import { dayOf, get, type MasteryMap } from '../core/mastery.ts';
import { buildDay, DAY_LENGTHS, SEGMENT_TITLE, type SessionPlan } from '../core/session.ts';
import { chapterTitle, nextPair, proposeSet, weekOf, type WeekSet } from '../core/set.ts';
import { keyAcc, KEY_ORDER, type Key } from '../core/theory.ts';
import { band } from '../io/band.ts';
import { getSet, lastSetBefore, latestPlan, latestReply, lessonInProgress, saveSet, type LessonRecord } from '../store/library.ts';
import { hasBlock, type Plan } from '../core/blocks.ts';
import { listSessions, loadMastery } from '../store/woodshed.ts';
import { setAskSet } from '../ui/ask.ts';
import { chip } from '../ui/kit/controls.ts';
import { h } from '../ui/dom.ts';
import { openImporter } from '../ui/importer.ts';
import { lessonPlayer } from './lesson.ts';
import { keyLabel, runSession } from './woodshed.ts';

export const setLine = (s: WeekSet) =>
  `${chapterTitle(s.chapter)} · tune ${s.tune?.title ?? '-'} · chunk ${chunkById(s.chunk)?.name ?? s.chunk} · keys ${s.keys.map(keyLabel).join(' and ')}${s.phrase ? ` · phrase: ${s.phrase}` : ''}`;

/** This week's Set: stored, else proposed from mastery and saved. */
export async function currentSet(m?: MasteryMap): Promise<WeekSet> {
  const week = weekOf(new Date());
  const have = await getSet(week);
  if (have) return have;
  const mastery = m ?? await loadMastery();
  const unit = app.settings.woodshedUnit ?? (COURSE.find((u) => u.skills.some((s) => KEY_ORDER.some((k) => get(mastery, s.id, k).box < 4))) ?? COURSE[0]).n;
  const s = proposeSet(mastery, unit, week, await lastSetBefore(week));
  await saveSet(s);
  return s;
}

const fmtWeek = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function mountToday(root: HTMLElement): () => void {
  let alive = true;
  let stop: (() => void) | null = null;

  const home = async () => {
    stop?.(); stop = null;
    const m = await loadMastery();
    const set = await currentSet(m);
    const [lesson, reply, plan, sessions] = await Promise.all([lessonInProgress(), latestReply(), latestPlan(), listSessions()]);
    if (!alive) return;
    setAskSet(setLine(set));
    draw(m, set, lesson, reply?.data.try ?? null, plan?.data ?? null, sessions.map((s) => s.date));
  };

  const draw = (m: MasteryMap, set: WeekSet, lesson: LessonRecord | null, replyTry: string | null, plan: Plan | null, days: string[]) => {
    const min = app.settings.sessionMinutes;
    const ch = chunkById(set.chunk)!;
    const planNow = plan && plan.week_of === set.weekOf ? plan : null;
    const day = buildDay(m, set, min, { lesson: lesson ? { id: lesson.id, title: lesson.lesson.title, step: lesson.step } : null, plan: planNow });

    // ---- the Set, five tiles on a thread ----
    const tile = (label: string, value: string, sub: string, open: () => void, focus = false) =>
      h('button', { class: `tile${focus ? ' focus' : ''}`, onclick: open },
        h('span', { class: 'lbl' }, label), h('b', {}, value), h('span', { class: 'tile-sub' }, sub));
    const chap = chapterByN(set.chapter);
    const page = app.settings.levinePages[String(set.chapter)];
    const tiles = h('div', { class: 'tiles' },
      h('div', { class: 'thread', 'aria-hidden': 'true' }),
      tile('Chapter', `Ch ${set.chapter}`, chap ? `${chap.title}${page ? ` · p.${page}` : ''}` : '', () => { location.hash = '#/library/course'; }),
      tile('Tune', set.tune?.title ?? '—', set.tune?.songId ? 'chart' : 'listen for the chunk', () => tuneSheet(set)),
      tile('Chunk', ch.name, numerals(ch).join(' | '), () => chunkSheet(m, set, () => void home())),
      tile('Phrase', set.phrase ? 'By ear' : '—', set.phrase ?? 'none yet', () => phraseSheet(set)),
      tile('Keys', set.keys.map(keyLabel).join(' · '), 'this week', () => keysSheet(set, () => void home())),
    );
    // The thread: drawn once, left to right, behind the tiles.
    tiles.querySelector('.thread')!.innerHTML = '<svg viewBox="0 0 100 2" preserveAspectRatio="none"><line class="thread-line" x1="0" y1="1" x2="100" y2="1" pathLength="1"/></svg>';

    // ---- check-in: energy and minutes, remembered as the defaults (B6.1) ----
    const checkin = h('section', { class: 'checkin', 'aria-label': 'Check-in' },
      h('div', { class: 'ci-row' }, h('span', { class: 'lbl' }, 'Energy'),
        h('div', { class: 'ci-chips' }, (['low', 'steady', 'high'] as const).map((v) =>
          chip(v[0].toUpperCase() + v.slice(1), { selected: app.settings.energy === v, onclick: async () => { await app.updateSettings({ energy: v }); void home(); } })))),
      h('div', { class: 'ci-row' }, h('span', { class: 'lbl' }, 'Minutes'),
        h('div', { class: 'ci-chips' }, DAY_LENGTHS.map((v) =>
          chip(String(v), { selected: v === min, onclick: async () => { await app.updateSettings({ sessionMinutes: v }); void home(); } })))));
    const startBtn = h('button', { class: 'primary hero-start', onclick: () => start(m, set, day, lesson) },
      h('span', {}, `Start ${min} min`), h('span', { class: 'mono' }, 'Five short blocks'));
    const blocks = h('ol', { class: 'blocks' }, day.segments.map((s) =>
      h('li', {}, h('span', { class: 'plan-min' }, `${s.minutes}′`), h('b', {}, SEGMENT_TITLE[s.kind]),
        h('span', {}, s.lesson ? `Lesson: ${s.lesson.title}, step ${s.lesson.step + 1}` : s.items.map((i) => i.drill.id === 'daily.play' ? `Daily Play · ${ch.name} in ${keyLabel(i.key)}` : `${i.drill.title} · ${i.chunk ? `${ch.name} ` : ''}${keyLabel(i.key)}`).join(', ')))),
      day.closeMinutes ? h('li', {}, h('span', { class: 'plan-min' }, `${day.closeMinutes}′`), h('b', {}, 'Close'), h('span', {}, 'Win · Fix · Try')) : '');

    // ---- the teacher's line: the last word, the plan, or the week's note ----
    const quiet = replyTry ?? (planNow ? planNow.focus : null) ?? set.note;
    const practised = new Set(days);
    const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${set.weekOf}T12:00:00`); d.setDate(d.getDate() + i); return dayOf(d); });
    const last = [...practised].sort().at(-1);
    const away = last ? Math.floor((Date.parse(dayOf(new Date())) - Date.parse(last)) / 86400000) : 0;
    const teacherLine = away >= 3
      ? 'Welcome back. Two minutes to start?'
      : quiet || 'Nothing from Second Ears yet. Ask from any screen; paste the reply with Import.';

    // ---- the Set: one row of five dots that opens to the five tiles in portrait ----
    const setWrap = h('section', { class: 'set-wrap', 'data-open': '0' },
      h('button', { type: 'button', class: 'set-toggle', 'aria-expanded': 'false', onclick: (e: Event) => {
        const open = setWrap.dataset.open !== '1';
        setWrap.dataset.open = open ? '1' : '0';
        (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(open));
      } },
        h('span', { class: 'lbl' }, 'This week’s Set'),
        h('span', { class: 'set-dots', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(() => h('i', {}))),
        h('span', { class: 'set-sum' }, `Ch ${set.chapter} · ${ch.name} · ${set.keys.map(keyLabel).join(' ')}`)),
      tiles);

    root.replaceChildren(h('div', { class: 'today' },
      h('header', { class: 'today-head' },
        h('div', {}, h('div', { class: 'eyebrow' }, `Week of ${fmtWeek(set.weekOf)}${set.source === 'coach' ? ' · from Second Ears' : ''}`),
          h('p', { class: 'teacher-text teacher-line' }, teacherLine)),
        h('span', { class: 'spacer' }),
        h('button', { class: 'chip', onclick: () => openImporter('', (t) => t && void home()) }, 'Import')),
      checkin,
      h('section', { class: 'start-zone' }, startBtn, blocks),
      setWrap,
      h('section', { class: 'today-foot' },
        h('div', { class: 'quiet' }, h('span', { class: 'lbl' }, 'The week'), h('p', {}, 'Days you played are filled in. No streaks.')),
        h('div', { class: 'foot-right' },
          miniRing(m, set),
          h('div', { class: 'weekdots', 'aria-label': 'Days practised this week' }, week.map((d) => h('i', { class: practised.has(d) ? 'on' : d === dayOf(new Date()) ? 'today' : '' }))))),
      h('nav', { class: 'today-links' },
        h('a', { class: 'chip', href: '#/library/lessons' }, lesson ? `Lessons · ${lesson.lesson.title}` : 'Lessons'),
        h('a', { class: 'chip', href: '#/library/course' }, 'Course map')),
    ));
    void clipboardBanner(() => void home());
  };

  const start = async (m: MasteryMap, set: WeekSet, plan: SessionPlan, lesson: LessonRecord | null) => {
    stop?.();
    root.replaceChildren();
    document.body.dataset.session = '1';
    const ch = chunkById(set.chunk)!;
    stop = runSession(root, plan, m, () => { delete document.body.dataset.session; void home(); }, {
      label: `${ch.name} · ${set.keys.map(keyLabel).join(' ')}`,
      lesson: lesson ? (ref, done, track) => lessonPlayer({ ...lesson, step: ref.step }, { embedded: true, onExit: done, track }) : undefined,
      nextHint: () => `Tomorrow: the same Set. ${ch.name} in ${set.keys.map(keyLabel).join(' and ')}, a notch faster when it lands.`,
    });
  };

  void home();
  return () => { alive = false; stop?.(); band.stop(); delete document.body.dataset.session; };
}

/** Twelve dots round a ring: the week's chunk box in each key, this week's two keys marked. */
function miniRing(m: MasteryMap, set: WeekSet): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-30 -30 60 60');
  svg.setAttribute('class', 'miniring');
  svg.setAttribute('aria-label', 'Key ring');
  KEY_ORDER.forEach((k, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const it = get(m, `chunk:${set.chunk}`, k);
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', (Math.cos(a) * 22).toFixed(1));
    c.setAttribute('cy', (Math.sin(a) * 22).toFixed(1));
    c.setAttribute('r', set.keys.includes(k) ? '4' : '3');
    c.setAttribute('class', `b${it.seen ? it.box : 0}${set.keys.includes(k) ? ' week' : ''}`);
    svg.append(c);
  });
  return svg;
}

// ---------- tile sheets ----------
function sheet(title: string, eyebrow: string, ...body: (Node | string)[]): () => void {
  document.querySelector('.sheet')?.remove();
  const scrim = h('div', { class: 'scrim' });
  const s = h('section', { class: 'sheet', role: 'dialog', 'aria-label': title },
    h('div', { class: 'sheet-head' }, h('div', {}, h('div', { class: 'eyebrow' }, eyebrow), h('h2', {}, title)),
      h('button', { class: 'icon ghost', 'aria-label': 'Close', onclick: () => close() }, '✕')),
    ...body);
  const close = () => { s.remove(); scrim.remove(); window.removeEventListener('hashchange', close); band.stop(); };
  scrim.addEventListener('click', close);
  window.addEventListener('hashchange', close);
  document.body.append(scrim, s);
  return close;
}

function links(id: string, sets: WeekSet[] = []): HTMLElement {
  const g = buildGraph(sets);
  const on = buildsOn(g, id);
  const used = usedIn(g, id);
  return h('div', { class: 'links' },
    on.length ? h('p', {}, h('span', { class: 'lbl' }, 'Builds on '), on.map((n) => n.title).join(' · ')) : '',
    used.length ? h('p', {}, h('span', { class: 'lbl' }, 'Used in '), used.map((n) => n.title).join(' · ')) : '');
}

function chunkSheet(m: MasteryMap, set: WeekSet, changed: () => void) {
  const ch = chunkById(set.chunk)!;
  const unit = COURSE.find((u) => u.n === set.unit) ?? COURSE[0];
  const listen = (k: Key) => { band.volume = app.settings.bandVolume; band.start(realise(ch, k), 100); setTimeout(() => band.stop(), (1 + ch.bars.length * 2) * 2400); };
  const close = sheet(ch.name, 'Chunk',
    h('p', {}, ch.what),
    h('ol', { class: 'prog' }, numerals(ch).map((n) => h('li', {}, n))),
    ...set.keys.map((k) => h('div', { class: 'row' }, h('span', { class: 'lbl' }, keyLabel(k)),
      h('ol', { class: 'prog' }, chunkSymbols(ch, k, keyAcc(k)).map((s) => h('li', {}, s))),
      h('button', { onclick: () => listen(k) }, 'Listen'))),
    h('p', { class: 'dim' }, `Box in ${set.keys.map((k) => `${keyLabel(k)} ${get(m, `chunk:${ch.id}`, k).box}`).join(', ')}. Loops over it in Language and Play.`),
    links(`chunk:${ch.id}`, [set]),
    h('span', { class: 'lbl' }, 'Swap the chunk'),
    h('div', { class: 'swap' }, CHUNKS.filter((c) => unit.chunks.includes(c.id) || c.id === set.chunk).map((c) =>
      h('button', { class: 'chip', 'aria-pressed': String(c.id === set.chunk), onclick: async () => {
        await saveSet({ ...set, chunk: c.id, source: 'alex' }); close(); changed();
      } }, c.name))));
}

function keysSheet(set: WeekSet, changed: () => void) {
  let pick: Key[] = [...set.keys];
  const grid = h('div', { class: 'keygrid' });
  const save = h('button', { class: 'primary' }, 'Use these two');
  const paint = () => {
    grid.replaceChildren(...KEY_ORDER.map((k) => h('button', { 'aria-pressed': String(pick.includes(k)), onclick: () => {
      pick = pick.includes(k) ? pick.filter((x) => x !== k) : [...pick, k].slice(-2);
      paint();
    } }, keyLabel(k))));
    save.disabled = pick.length !== 2;
  };
  paint();
  const close = sheet('Key pair', 'Keys',
    h('p', {}, 'Two keys a week, round the cycle of fourths. Next week moves on by itself.'),
    grid,
    h('div', { class: 'row' }, h('button', { onclick: () => { pick = [...nextPair(set.keys[1])]; paint(); } }, 'Next two in the cycle'), h('span', { class: 'spacer' }), save));
  save.addEventListener('click', async () => { await saveSet({ ...set, keys: [pick[0], pick[1]], source: 'alex' }); close(); changed(); });
}

function tuneSheet(set: WeekSet) {
  const ch = chunkById(set.chunk)!;
  sheet(set.tune?.title ?? 'No tune', 'Tune',
    h('p', {}, `This week’s tune for hearing the ${ch.name.toLowerCase()} in context. Charts arrive in Stage 4: you will import one from a photo through Second Ears.`),
    h('p', { class: 'dim' }, `The chunk is also heard in ${ch.heardIn.join(', ')}.`),
    set.tune ? links(tuneId(set.tune.title), [set]) : '');
}

function phraseSheet(set: WeekSet) {
  sheet('Phrase', 'By ear',
    h('p', { class: 'paper' }, set.phrase ?? 'No phrase this week.'),
    h('p', { class: 'dim' }, 'The Phrase Lab (Stage 6) will let you load the recording on this phone, loop and slow it, and capture the line as your own MIDI. Recordings never leave the phone.'));
}

// ---------- clipboard banner ----------
/** Only when the phone already allows clipboard reads; never asks on its own. */
async function clipboardBanner(onImported: () => void) {
  document.querySelector('.clip-banner')?.remove();
  try {
    const st = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    if (st.state !== 'granted') return;
    const text = await navigator.clipboard.readText();
    if (!hasBlock(text)) return;
    const main = document.querySelector('.today');
    if (!main) return;
    const bar = h('div', { class: 'clip-banner card' },
      h('span', {}, 'A block from Second Ears is on the clipboard.'),
      h('button', { class: 'primary', onclick: () => { bar.remove(); openImporter(text, (t) => t && onImported()); } }, 'Import'),
      h('button', { class: 'ghost icon', 'aria-label': 'Dismiss', onclick: () => bar.remove() }, '✕'));
    main.prepend(bar);
  } catch { /* not allowed: the Import button is there */ }
}
