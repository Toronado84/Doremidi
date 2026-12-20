// Line icons, 24px, 2px stroke. Geometric, per the brand.
const NS = 'http://www.w3.org/2000/svg';

const PATHS: Record<string, string> = {
  // A stack of practice: three bars rising: Woodshed.
  woodshed: 'M4 20V13M10 20V9M16 20V5M2 20h20',
  // Five tiles on a thread: Today.
  today: 'M2 12h20M4 9h3v6H4zM10.5 9h3v6h-3zM17 9h3v6h-3z',
  // A ring with a filled arc: Progress.
  progress: 'M12 3a9 9 0 1 1-9 9M12 3v4M12 3a9 9 0 0 0-9 9h4',
  // Three keys, the middle one pressed: Play.
  play: 'M3 5h18v14H3zM9 5v14M15 5v14M7 5v7h4V5M13 5v7h4V5',
  // A wave settling into a line: Live.
  live: 'M2 12c2-6 4 6 6 0s3-3 4 0 2 0 3 0h7',
  // Pulse trace: Diagnostics.
  diag: 'M2 12h4l2-6 4 12 2-6h8',
  // Sliders: Settings.
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  // Shell (Design System v3): one stroke set, 2 px, round caps, 24 px grid.
  library: 'M5 4v16M10 4v16M15 5l4 14.5M3 20h18',
  you: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-3.6 3.1-6 7-6s7 2.4 7 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  record: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z',
  stop: 'M7 7h10v10H7z',
  resume: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  loop: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
  hear: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  teacher: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H6a2 2 0 0 1-2-2z',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  dot: 'M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 1.5',
  metronome: 'M8 21l2-17h4l2 17zM12 17L16 7M9 21h6',
  import: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
  share: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M6 12v7h12v-7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  data: 'M5 6c0-1.1 3.1-2 7-2s7 .9 7 2-3.1 2-7 2-7-.9-7-2zM5 6v12c0 1.1 3.1 2 7 2s7-.9 7-2V6M5 12c0 1.1 3.1 2 7 2s7-.9 7-2',
  info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01',
  calibrate: 'M12 4v3M12 17v3M4 12h3M17 12h3M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  copy: 'M9 9h10v11H9zM5 15V4h10',
};

export type IconName = keyof typeof PATHS;
export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ic');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[name]);
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}
