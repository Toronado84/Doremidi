// Pieces (B6.4, B6.5): the list, the piece sheet, scan, send, and the verify screen.
import { app } from '../app.ts';
import { claudeLink } from '../core/askcard.ts';
import { LAYERS, layerNotes } from '../core/layers.ts';
import { barsToCheck, checkAll, type Piece } from '../core/piece.ts';
import { pieceFromMusicXml, xmlTextOf } from '../core/musicxml.ts';
import { band } from '../io/band.ts';
import { deletePiece, getDraft, getPiece, getScan, getPendingScan, latestScan, listPieces, savePiece, saveScan, setDraft, setPendingScan, type Scan } from '../store/pieces.ts';
import { h, toast } from '../ui/dom.ts';
import { openImporter } from '../ui/importer.ts';
import { button, emptyState, progressRing } from '../ui/kit/controls.ts';
import { confirmSheet, openSheet } from '../ui/kit/sheet.ts';

const when = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// ---------- the list ----------
export function mountPieces(body: HTMLElement): () => void {
  const list = h('div', {});
  const file = h('input', { type: 'file', accept: '.musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/xml,text/xml', hidden: true, 'aria-label': 'MusicXML file' }) as HTMLInputElement;
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const piece = pieceFromMusicXml(await xmlTextOf(new Uint8Array(await f.arrayBuffer())), `piece-${Date.now().toString(36)}`);
      setDraft({ piece });
      location.hash = '#/library/pieces/verify';
    } catch (e) { toast((e as Error).message.slice(0, 160)); }
    file.value = '';
  });
  body.append(
    h('div', { class: 'row' },
      button('Scan a piece', { kind: 'primary', onclick: () => { location.hash = '#/library/pieces/scan'; } }),
      button('Open MusicXML', { kind: 'secondary', onclick: () => file.click() }),
      button('I have a reply', { kind: 'quiet', onclick: () => openImporter('', (t) => { if (t === 'PIECE') return; }) })),
    file, list,
    h('p', { class: 'hint' }, 'Pieces stay on this phone. A photo is never uploaded unless you tap Send, and it is never in the backup file.'));
  let alive = true;
  void listPieces().then((ps) => {
    if (!alive) return;
    if (!ps.length) { list.replaceChildren(emptyState('No pieces yet. Photograph a lead sheet, or open a MusicXML file from your notation app.')); return; }
    list.replaceChildren(h('ul', { class: 'list' }, ps.map((p) => h('li', {}, h('a', { class: 'row-card', href: `#/library/pieces/${p.id}` },
      progressRing((p.layersDone?.length ?? 0) / LAYERS.length, `${p.layersDone?.length ?? 0}/5`, 48),
      h('span', { class: 'grow' }, h('b', {}, p.title), h('span', { class: 'tag' }, `${p.key} · ${p.time} · ${p.bars.length} bars · ${p.kind}${p.lastPlayed ? ` · played ${when(p.lastPlayed)}` : ''}`)))))));
  });
  return () => { alive = false; };
}

// ---------- the piece sheet ----------
export function mountPieceSheet(root: HTMLElement, id: string): () => void {
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'), body));
  let alive = true;
  const draw = async () => {
    const p = await getPiece(id);
    if (!alive) return;
    if (!p) { body.replaceChildren(emptyState('That piece is not on this phone.')); return; }
    const done = new Set(p.layersDone ?? []);
    body.replaceChildren(
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.kind} · ${p.key} · ${p.time} · ${p.tempo} BPM`), h('h1', {}, p.title)),
      h('div', { class: 'row' }, button('Start', { kind: 'primary', onclick: () => { location.hash = `#/play/piece/${p.id}`; } }), progressRing(done.size / LAYERS.length, `${done.size}/5`)),
      h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Layers'),
        h('ol', { class: 'milestones' }, LAYERS.map((l) => {
          const dis = l.id === 'melody' && p.kind === 'chart';
          return h('li', { class: done.has(l.id) ? 'done' : '' }, h('button', { type: 'button', class: 'ms', disabled: dis, 'aria-pressed': String(done.has(l.id)), 'aria-label': `${l.name}: ${l.what}. ${done.has(l.id) ? 'Learned' : 'Not yet'}`, onclick: async () => {
            const next = new Set(done); if (next.has(l.id)) next.delete(l.id); else next.add(l.id);
            await savePiece({ ...p, layersDone: [...next] }); void draw();
          } }, h('i', {}, done.has(l.id) ? '✓' : '·'), h('span', {}, `${l.name} · ${dis ? 'a chart has no melody' : l.what}`)));
        })),
        h('p', { class: 'hint' }, 'Tap a layer when you can play it clean. The teacher never marks one for you.')),
      h('p', { class: 'hint' }, p.notes ?? ''),
      h('p', { class: 'hint' }, `Read ${when(p.createdAt)} from ${p.source === 'photo' ? 'a photo' : p.source === 'musicxml' ? 'MusicXML' : 'your own entry'}. ${p.bars.length} bars.`),
      h('div', { class: 'row' }, button('Delete this piece', { kind: 'secondary', destructive: true, onclick: () => confirmSheet({ title: 'Delete this piece', line: 'The piece and its photo are removed from this phone. Takes of it stay.', confirmLabel: 'Delete', cancelLabel: 'Keep it', destructive: true, onConfirm: async () => { await deletePiece(p.id); location.hash = '#/library/pieces'; } }) })),
    );
  };
  void draw();
  return () => { alive = false; };
}

// ---------- scan: camera or gallery, rotate and crop on a canvas ----------
const MAX_SIDE = 1800;
export function mountScan(root: HTMLElement): () => void {
  const canvas = h('canvas', { class: 'scan-canvas', 'aria-label': 'The page, cropped' }) as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  let img: HTMLImageElement | null = null;
  let rot = 0;
  const crop = { l: 0, t: 0, r: 0, b: 0 };
  const draw = () => {
    if (!img) return;
    const sw = rot % 2 ? img.height : img.width, sh = rot % 2 ? img.width : img.height;
    const k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const w = Math.round(sw * k), hh = Math.round(sh * k);
    const full = document.createElement('canvas'); full.width = w; full.height = hh;
    const fc = full.getContext('2d')!;
    fc.translate(w / 2, hh / 2); fc.rotate((rot * Math.PI) / 2);
    const dw = rot % 2 ? hh : w, dh = rot % 2 ? w : hh;
    fc.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    const cx = Math.round((w * crop.l) / 100), cy = Math.round((hh * crop.t) / 100);
    const cw = Math.max(40, Math.round(w * (1 - (crop.l + crop.r) / 100))), ch = Math.max(40, Math.round(hh * (1 - (crop.t + crop.b) / 100)));
    canvas.width = cw; canvas.height = ch;
    ctx.drawImage(full, cx, cy, cw, ch, 0, 0, cw, ch);
  };
  const slider = (label: string, key: keyof typeof crop) => h('label', { class: 'slider-row' }, h('span', { class: 'lbl' }, label),
    h('input', { type: 'range', min: 0, max: 40, value: 0, 'aria-label': `Crop ${label}`, oninput: (e: Event) => { crop[key] = Number((e.target as HTMLInputElement).value); draw(); } }));
  const use = button('Use this photo', { kind: 'primary', disabled: true, onclick: async () => {
    const id = `scan-${Date.now().toString(36)}`;
    const s: Scan = { id, createdAt: Date.now(), image: canvas.toDataURL('image/jpeg', 0.82), width: canvas.width, height: canvas.height };
    await saveScan(s); setPendingScan(id);
    sendSheet(s);
  } });
  const pick = (capture: boolean) => {
    const f = h('input', { type: 'file', accept: 'image/*', ...(capture ? { capture: 'environment' } : {}), hidden: true }) as HTMLInputElement;
    f.addEventListener('change', () => {
      const file = f.files?.[0];
      if (!file) return;
      const i = new Image();
      i.onload = () => { img = i; rot = 0; Object.assign(crop, { l: 0, t: 0, r: 0, b: 0 }); body.hidden = false; use.disabled = false; draw(); };
      i.onerror = () => toast('That file is not a picture the phone can open.');
      i.src = URL.createObjectURL(file);
    });
    document.body.append(f); f.click(); setTimeout(() => f.remove(), 60000);
  };
  const body = h('div', { class: 'stack', hidden: true }, h('div', { class: 'scan-frame' }, canvas),
    h('div', { class: 'row' }, button('Rotate', { kind: 'secondary', onclick: () => { rot = (rot + 1) % 4; draw(); } })),
    slider('Left', 'l'), slider('Top', 't'), slider('Right', 'r'), slider('Bottom', 'b'), use);
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'),
    h('header', {}, h('div', { class: 'eyebrow' }, 'Scan'), h('h1', {}, 'Photograph the page')),
    h('p', { class: 'hint' }, 'Flat, in good light, the whole page. Printed lead sheets read well; handwriting, shadows and dense piano scores will have mistakes, and the next step lets you check every one.'),
    h('div', { class: 'row' }, button('Take a photo', { kind: 'primary', onclick: () => pick(true) }), button('From the gallery', { kind: 'secondary', onclick: () => pick(false) })), body));
  return () => {};
}

const REQUEST = `SECOND EAR PACKET v1 · photo
Please read this page of music as my jazz teacher and reply with one SECOND-EAR-PIECE v1 block.
- Mark every bar you are not sure of conf "check". Never mark a guess "sure".
- Chords and bar layout matter most. Melody notes only for a lead sheet or score I have in front of me.
- Tell me, in a line, anything you could not read.
The photo is attached.`;

function sendSheet(scan: Scan) {
  const blob = () => fetch(scan.image).then((r) => r.blob());
  const sheet = openSheet({ title: 'Send to Second Ears', eyebrow: 'Only when you tap', body: [
    h('p', {}, 'This sends the photo and a short request. Nothing is sent until you choose a route.'),
    h('pre', { class: 'request-card' }, REQUEST),
    h('div', { class: 'stack' },
      button('Share the photo and request', { kind: 'primary', onclick: async () => {
        try {
          const file = new File([await blob()], 'page.jpg', { type: 'image/jpeg' });
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: REQUEST }); return; }
          toast('This phone cannot share a photo. Use Open Second Ears, then attach it.');
        } catch (e) { if ((e as Error).name !== 'AbortError') toast('Could not share. Try Copy.'); }
      } }),
      button('Open Second Ears', { kind: 'secondary', onclick: async () => {
        try { await navigator.clipboard.writeText(REQUEST); } catch { /* the link carries it */ }
        const w = window.open(claudeLink(REQUEST, app.settings.coachProjectId), '_blank');
        if (w) w.opener = null;
        toast('Opened. Attach the photo there.');
      } }),
      button('Copy the request', { kind: 'secondary', onclick: async () => { try { await navigator.clipboard.writeText(REQUEST); toast('Copied'); } catch { toast('Could not copy'); } } }),
      button('I have the reply', { kind: 'quiet', onclick: () => { sheet.close(); setTimeout(() => openImporter(''), 400); } }))] });
}

// ---------- verify (B6.5) ----------
export function mountVerify(root: HTMLElement): () => void {
  const d = getDraft();
  if (!d) { root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'), emptyState('Nothing to check. Import a reading first.'))); return () => {}; }
  const piece: Piece = structuredClone(d.piece);
  let cur = Math.max(0, piece.bars.findIndex((b) => !b.verified));
  if (cur < 0) cur = 0;
  let zoom = 1;
  const photo = h('div', { class: 'verify-photo' });
  const panel = h('div', { class: 'stack' });
  const banner = h('p', { class: 'banner', 'aria-live': 'polite' });
  const strip = h('ol', { class: 'barstrip', 'aria-label': 'Bars' });
  root.append(h('div', { class: 'page verify' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'),
    h('header', {}, h('div', { class: 'eyebrow' }, 'Check the reading'), h('h1', {}, piece.title)), banner, photo, strip, panel));
  let alive = true;
  const scanId = d.scanId ?? (piece.source === 'photo' ? getPendingScan() : null);
  void (scanId ? getScan(scanId) : piece.source === 'photo' ? latestScan() : Promise.resolve(null)).then((s) => {
    if (!alive || !s) return;
    piece.scanId = s.id;
    const im = h('img', { src: s.image, alt: 'Your photo of the page', style: 'width:100%' }) as HTMLImageElement;
    const z = h('input', { type: 'range', min: 1, max: 3, step: 0.25, value: 1, 'aria-label': 'Zoom the photo', oninput: (e: Event) => { zoom = Number((e.target as HTMLInputElement).value); im.style.width = `${zoom * 100}%`; } });
    photo.replaceChildren(h('div', { class: 'verify-scroll' }, im), z);
  });

  let previewing = false, previewTimer = 0;
  const preview = () => {
    if (previewing) { band.stop(); clearTimeout(previewTimer); previewing = false; paint(); return; }
    const notes = layerNotes(piece, 'together', piece.tempo);
    if (!notes.length) { toast('Nothing to play yet.'); return; }
    const ms = band.playTake(notes);
    previewing = true; paint();
    previewTimer = window.setTimeout(() => { previewing = false; paint(); }, ms + 300);
  };
  const check = () => checkAll(piece);
  const remaining = () => barsToCheck(piece);
  const paint = () => {
    const cs = check(), todo = remaining();
    banner.textContent = todo.length ? `${todo.length} ${todo.length === 1 ? 'bar' : 'bars'} to check` : 'Every flagged bar is checked.';
    strip.replaceChildren(...piece.bars.map((b, i) => h('li', {}, h('button', { type: 'button', class: `bar-cell l${todo.includes(b.n) ? 2 : 0}${i === cur ? ' cur' : ''}`, 'aria-label': `Bar ${b.n}${todo.includes(b.n) ? ', to check' : ', fine'}`, onclick: () => { cur = i; paint(); } }, h('i', {}, String(b.n)), h('b', { 'aria-hidden': 'true' }, todo.includes(b.n) ? '?' : '·')))));
    const b = piece.bars[cur], c = cs[cur];
    const field = (label: string, get: () => string, set: (v: string) => void) => h('label', { class: 'field' }, h('span', { class: 'lbl' }, label),
      h('input', { type: 'text', class: 'text-input', value: get(), 'aria-label': label, onchange: (e: Event) => { set((e.target as HTMLInputElement).value); b.verified = false; paint(); } }));
    const primary = todo.length
      ? button(`Confirm bar ${b.n}`, { kind: 'primary', disabled: c.issues.length > 0 && false, onclick: () => { b.verified = true; b.reread = false; const next = piece.bars.findIndex((x, j) => j !== cur && barsToCheck(piece).includes(x.n)); if (next >= 0) cur = next; paint(); } })
      : button('Save piece', { kind: 'primary', onclick: async () => { await savePiece({ ...piece, createdAt: Date.now() }); setDraft(null); setPendingScan(null); toast('Saved to Pieces'); location.hash = `#/library/pieces/${piece.id}`; } });
    panel.replaceChildren(
      h('section', { class: 'card' }, h('span', { class: 'lbl' }, `Bar ${b.n} · ${b.conf === 'check' ? 'the reader was unsure' : 'the reader was sure'}${b.verified ? ' · confirmed' : ''}`),
        ...c.issues.map((m) => h('p', { class: 'note-amber' }, m)),
        ...(c.chromatic.length ? [h('p', { class: 'hint' }, `Chromatic: ${c.chromatic.join('; ')}. That is fine if the page has accidentals.`)] : []),
        field('Chords', () => b.chords.join(' '), (v) => { b.chords = v.split(/[\s,]+/).filter(Boolean); }),
        piece.kind !== 'chart' ? field('Right hand', () => b.rh, (v) => { b.rh = v.trim(); }) : null,
        piece.kind === 'score' ? field('Left hand', () => b.lh, (v) => { b.lh = v.trim(); }) : null),
      h('div', { class: 'row' },
        button('Audition', { kind: 'secondary', onclick: () => {
          const one: Piece = { ...piece, bars: [{ ...b, n: 1 }], sections: { A: [1, 1] }, roadmap: ['A'] };
          band.playTake(layerNotes(one, 'together', piece.tempo));
        } }),
        button(b.reread ? 'Marked for re-read' : 'Mark for re-read', { kind: 'secondary', onclick: () => { b.reread = !b.reread; b.verified = false; paint(); } })),
      h('div', { class: 'row' }, button(previewing ? 'Stop the preview' : 'Preview the whole piece', { kind: 'secondary', onclick: () => preview() })),
      h('div', { class: 'row' }, button('Previous', { kind: 'quiet', disabled: cur === 0, onclick: () => { cur--; paint(); } }), button('Next', { kind: 'quiet', disabled: cur === piece.bars.length - 1, onclick: () => { cur++; paint(); } })),
      h('div', { class: 'row' }, primary),
      todo.length ? h('p', { class: 'hint' }, `${todo.length} to go before you can save.`) : h('p', { class: 'hint' }, 'Nothing is saved until you tap Save piece. The photo stays on this phone.'),
      todo.some((n) => piece.bars[n - 1].reread) ? button('Copy a re-read request', { kind: 'quiet', onclick: async () => {
        const bars = piece.bars.filter((x) => x.reread).map((x) => x.n);
        try { await navigator.clipboard.writeText(`Please read bars ${bars.join(', ')} of the page again, more carefully, and send a PIECE block with just those bars.`); toast('Copied'); } catch { toast('Could not copy'); }
      } }) : h('span', {}));
  };
  paint();
  return () => { alive = false; clearTimeout(previewTimer); band.stop(); };
}

