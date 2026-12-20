// The route map (spec B2). Pure: no DOM. Old routes redirect for one release.
//
//   #/today
//   #/play[/free | /drill/:id | /piece/:id | /loop/:chunk | /hear | /deck]
//   #/library[/pieces | /tunes | /lessons | /chunks | /decks | /course]
//   #/you[/tendencies | /skills | /takes | /goals | /notebook]
//   #/drawer/(settings | diagnostics | import | data)
//   #/scan[/verify/:id]
//   #/take/:id

export type Dest = 'today' | 'play' | 'library' | 'you' | 'drawer' | 'take';
export const DESTINATIONS = ['today', 'play', 'library', 'you'] as const;
export type Destination = (typeof DESTINATIONS)[number];

export interface Route {
  dest: Dest;
  /** Second segment, or null. */
  sub: string | null;
  /** Everything after the second segment (decoded), or null. */
  arg: string | null;
  /** The hash this route should have, without '#'. Differs from the typed hash when an alias was used. */
  canonical: string;
  /** True when the typed hash was an old route or was unknown. */
  redirected: boolean;
}

const SUBS: Record<string, readonly string[]> = {
  today: [],
  play: ['free', 'drill', 'piece', 'loop', 'hear', 'deck', 'along'],
  library: ['pieces', 'tunes', 'lessons', 'chunks', 'decks', 'course'],
  you: ['tendencies', 'skills', 'takes', 'goals', 'notebook', 'learning', 'calendar', 'notes', 'compare'],
  drawer: ['settings', 'diagnostics', 'import', 'data', 'kit'],
  take: [],
};

/** Old route -> new route. Kept for one release. */
export const ALIASES: Record<string, string> = {
  woodshed: 'library/course',
  progress: 'you',
  live: 'play',
  lessons: 'library/lessons',
  diagnostics: 'drawer/diagnostics',
  settings: 'drawer/settings',
};

export function parseRoute(hash: string): Route {
  const typed = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const parts = typed.split('/').filter(Boolean);
  let first = parts[0] ?? '';
  let rest = parts.slice(1);
  let redirected = false;
  if (first in ALIASES) {
    const a = ALIASES[first].split('/');
    first = a[0];
    rest = [...a.slice(1), ...rest];
    redirected = true;
  }
  if (!(first in SUBS)) {
    return { dest: 'today', sub: null, arg: null, canonical: 'today', redirected: typed !== 'today' };
  }
  const dest = first as Dest;
  let sub: string | null = rest[0] ?? null;
  let arg: string | null = rest.length > 1 ? rest.slice(1).map(safeDecode).join('/') : null;
  if (dest === 'take') {
    // #/take/:id: the second segment is the id.
    arg = sub ? safeDecode(sub) : null;
    sub = null;
    if (!arg) return { dest: 'you', sub: 'takes', arg: null, canonical: 'you/takes', redirected: true };
  } else if (sub && !SUBS[dest].includes(sub)) {
    // Unknown sub-route: fall back to the destination's own page.
    sub = null; arg = null; redirected = true;
  }
  const canonical = [dest, dest === 'take' ? encodeURIComponent(arg!) : sub, dest !== 'take' && arg ? arg.split('/').map(encodeURIComponent).join('/') : null]
    .filter((x) => x !== null && x !== '').join('/');
  return { dest, sub, arg, canonical, redirected: redirected || (typed !== canonical && typed !== '') };
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** The bottom-bar item a route belongs to. Drawer pages and takes have none of their own. */
export function destinationOf(r: Route, from?: Destination): Destination {
  if (r.dest === 'drawer') return from ?? 'today';
  if (r.dest === 'take') return 'you';
  return r.dest;
}

export type Layout = 'compact-portrait' | 'compact-landscape' | 'medium';
/** B3.1: height under 500 is a phone on the piano; width of 600 or more is medium and up. */
export function layoutOf(width: number, height: number): Layout {
  if (height < 500) return 'compact-landscape';
  if (width >= 600) return 'medium';
  return 'compact-portrait';
}
