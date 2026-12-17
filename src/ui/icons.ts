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
};

export function icon(name: keyof typeof PATHS): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[name]);
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}
