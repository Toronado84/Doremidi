// Pieces (B6.4, B6.5): the list, the piece sheet, scan, send, and the verify screen.
import { app } from '../app.ts';
import { claudeLink } from '../core/askcard.ts';
import { layerNotes } from '../core/layers.ts';
import { ladderOf, RUNGS, toggleRung } from '../core/form.ts';
import { tagLine, tagsOf } from '../core/tags.ts';
import { KEYS } from '../core/theory.ts';
import { barsToCheck, checkAll, type Piece } from '../core/piece.ts';
import { pieceFromMusicXml, xmlTextOf } from '../core/musicxml.ts';
import { band } from '../io/band.ts';
import { addPendingScan, deletePiece, getDraft, getPiece, getScan, getPendingScan, getPendingScans, latestScan, listPieces, savePiece, saveScan, setBoss, setDraft, setPendingScan, type Scan } from '../store/pieces.ts';
import { h, toast } from '../ui/dom.ts';
import { pinchView, type View } from '../ui/pinchview.ts';
import { openImporter } from '../ui/importer.ts';
import { button, emptyState, progressRing, segmented } from '../ui/kit/controls.ts';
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
      progressRing(ladderOf(p).rungs.filter((r) => r.done).length / RUNGS.length, `${ladderOf(p).rungs.filter((r) => r.done).length}/8`, 48),
      h('span', { class: 'grow' }, h('b', {}, p.title, p.boss ? h('span', { class: 'badge' }, 'Boss tune') : ''), h('span', { class: 'tag' }, `${p.key} · ${p.time} · ${p.bars.length} bars · ${p.kind}${p.lastPlayed ? ` · played ${when(p.lastPlayed)}` : ''}`),
        tagsOf(p).length ? h('span', { class: 'tag' }, tagLine(tagsOf(p), 2)) : ''))))));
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
    const lad = ladderOf(p);
    const doneN = lad.rungs.filter((r) => r.done).length;
    const tags = tagsOf(p);
    body.replaceChildren(
      h('header', {}, h('div', { class: 'eyebrow' }, `${p.kind} · ${p.key} · ${p.time} · ${p.tempo} BPM${p.boss ? ' · boss tune' : ''}`), h('h1', {}, p.title)),
      h('div', { class: 'row' }, button('Start', { kind: 'primary', onclick: () => { location.hash = `#/play/piece/${p.id}`; } }), progressRing(doneN / RUNGS.length, `${doneN}/8`)),
      h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'The ladder'),
        h('ol', { class: 'milestones' }, lad.rungs.map((r) => {
          return h('li', { class: r.done ? 'done' : '' }, h('button', { type: 'button', class: 'ms', disabled: r.na, 'aria-pressed': String(r.done), 'aria-label': `Rung ${r.n}, ${r.name}: ${r.what}. ${r.na ? 'Not applicable to a chart' : r.done ? 'Done' : 'Not yet'}`, onclick: async () => {
            await savePiece({ ...p, layersDone: toggleRung(p.layersDone, r.id) }); void draw();
          } }, h('i', {}, r.done ? '✓' : String(r.n)), h('span', {}, `${r.name} · ${r.na ? 'a chart has no melody' : r.what}`)));
        })),
        h('p', { class: 'hint' }, lad.cleared ? 'All eight rungs. This tune is yours.' : `Next rung: ${lad.current!.name}. Tap a rung when you can do it clean. The teacher never marks one for you.`)),
      h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Boss tune'),
        h('p', { class: 'hint' }, p.boss ? (lad.cleared ? 'Boss tune cleared. Choose another when you are ready.' : 'This is your boss tune: the one tune you are taking up all eight rungs.') : 'Pick one tune to take all the way up the ladder. One at a time.'),
        button(p.boss ? 'Let it go' : 'Make this my boss tune', { kind: 'secondary', onclick: async () => { await setBoss(p.boss ? null : p.id); void draw(); } })),
      tags.length ? h('section', { class: 'card' }, h('span', { class: 'lbl' }, 'Found in this tune'),
        h('ul', { class: 'list' }, tags.map((t) => h('li', {}, h('a', { class: 'row-card', href: `#/play/loop/${t.chunkId}/${KEYS[t.at[0].tonic]}/80/100` }, h('span', { class: 'grow' }, h('b', {}, t.name), h('span', { class: 'tag' }, `bars ${t.at.map((a) => a.from === a.to ? a.from : `${a.from}–${a.to}`).join(', ')}`)))))),
        h('p', { class: 'hint' }, 'Tap one to loop it in the key it appears in. Matched from the chord symbols, on this phone.')) : '',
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
  const canvas = h('canvas', { class: 'scan-canvas', 'aria-label': 'The page. Pinch to zoom, drag to move.' }) as HTMLCanvasElement;
  const frame = h('div', { class: 'scan-frame' }, canvas);
  let img: HTMLImageElement | null = null;
  let rot = 0;
  let aspect: 'page' | 'wide' | 'whole' = 'page';
  let full: HTMLCanvasElement | null = null;
  let view: View = { z: 1, tx: 0, ty: 0 };
  const pages: Scan[] = [];
  setPendingScan(null);
  const ratio = () => (aspect === 'page' ? 3 / 4 : aspect === 'wide' ? 4 / 3 : full ? full.width / full.height : 3 / 4);
  const vsize = () => { const w = frame.clientWidth || 320; return { w, h: Math.round(w / ratio()) }; };
  const fit = () => { const v = vsize(); return full ? Math.min(v.w / full.width, v.h / full.height) : 1; };
  const centre = () => {
    if (!full) return;
    const v = vsize(), f = fit();
    view = { z: 1, tx: (v.w - full.width * f) / 2, ty: (v.h - full.height * f) / 2 };
  };
  /** Draw the visible part of the page onto a canvas of the given width (CSS px of the frame times k). */
  const render = (cv: HTMLCanvasElement, k: number) => {
    if (!full) return;
    const v = vsize();
    cv.width = Math.round(v.w * k); cv.height = Math.round(v.h * k);
    const c = cv.getContext('2d')!;
    c.fillStyle = '#0B1114'; c.fillRect(0, 0, cv.width, cv.height);
    const s = fit() * view.z * k;
    c.drawImage(full, view.tx * k, view.ty * k, full.width * s, full.height * s);
  };
  const draw = () => { frame.style.aspectRatio = String(ratio()); render(canvas, Math.min(2, window.devicePixelRatio || 1)); };
  const rebuild = () => {
    if (!img) return;
    const sw = rot % 2 ? img.height : img.width, sh = rot % 2 ? img.width : img.height;
    const k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const w = Math.round(sw * k), hh = Math.round(sh * k);
    full = document.createElement('canvas'); full.width = w; full.height = hh;
    const fc = full.getContext('2d')!;
    fc.translate(w / 2, hh / 2); fc.rotate((rot * Math.PI) / 2);
    const dw = rot % 2 ? hh : w, dh = rot % 2 ? w : hh;
    fc.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    frame.style.aspectRatio = String(ratio());
    centre(); draw();
  };
  const unpinch = pinchView(frame, () => view, (v) => { view = v; draw(); }, { min: 0.5, max: 8 });
  const aspects = segmented([{ value: 'page' as const, label: 'Page' }, { value: 'wide' as const, label: 'Wide' }, { value: 'whole' as const, label: 'Whole' }], aspect, (id) => { aspect = id; frame.style.aspectRatio = String(ratio()); centre(); draw(); }, 'Shape of the picture');
  const use = button('Use this photo', { kind: 'primary', disabled: true, onclick: async () => {
    const id = `scan-${Date.now().toString(36)}`;
    const out = document.createElement('canvas');
    const vs = vsize();
    render(out, Math.min(1 / (fit() * view.z), MAX_SIDE / Math.max(vs.w, vs.h)));
    const s: Scan = { id, createdAt: Date.now(), image: out.toDataURL('image/jpeg', 0.82), width: out.width, height: out.height };
    await saveScan(s); addPendingScan(id); pages.push(s);
    // Ready for the next page: clear the frame, keep the pages already taken.
    img = null; full = null; body.hidden = true; use.disabled = true;
    paintPages();
    toast(`Page ${pages.length} added`);
  } });
  const pagesBox = h('div', { class: 'stack' });
  const paintPages = () => {
    pagesBox.replaceChildren(...(pages.length ? [
      h('p', { class: 'lbl' }, `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} ready, in this order`),
      h('div', { class: 'thumbs' }, pages.map((pg, i) => h('figure', { class: 'thumb' }, h('img', { src: pg.image, alt: `Page ${i + 1}` }), h('figcaption', {}, String(i + 1))))),
      button(pages.length === 1 ? 'Send this page' : `Send all ${pages.length} pages`, { kind: 'primary', onclick: () => sendSheet(pages) }),
      button('Start again', { kind: 'quiet', onclick: () => { pages.length = 0; setPendingScan(null); paintPages(); } }),
    ] : []));
    addBtn.textContent = pages.length ? 'Add another page' : 'From the gallery';
  };
  const addBtn = button('From the gallery', { kind: 'secondary', onclick: () => pick(false) });
  const pick = (capture: boolean) => {
    const f = h('input', { type: 'file', accept: 'image/*', ...(capture ? { capture: 'environment' } : {}), hidden: true }) as HTMLInputElement;
    f.addEventListener('change', () => {
      const file = f.files?.[0];
      if (!file) return;
      const i = new Image();
      i.onload = () => { img = i; rot = 0; body.hidden = false; use.disabled = false; rebuild(); setTimeout(() => frame.scrollIntoView({ block: 'center' }), 50); };
      i.onerror = () => toast('That file is not a picture the phone can open.');
      i.src = URL.createObjectURL(file);
    });
    document.body.append(f); f.click(); setTimeout(() => f.remove(), 60000);
  };
  const body = h('div', { class: 'stack', hidden: true }, aspects, frame,
    h('p', { class: 'hint' }, 'Pinch to zoom, drag to move, double-tap to zoom in. Fill the frame with the music.'),
    h('div', { class: 'row' }, button('Rotate', { kind: 'secondary', onclick: () => { rot = (rot + 1) % 4; rebuild(); } }), button('Reset', { kind: 'secondary', onclick: () => { centre(); draw(); } })), use);
  root.append(h('div', { class: 'page' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'),
    h('header', {}, h('div', { class: 'eyebrow' }, 'Scan'), h('h1', {}, 'Photograph the page')),
    h('p', { class: 'hint' }, 'Flat, in good light, the whole page. For a piece of several pages, photograph them one after another, in order, and send them together. Printed lead sheets read well; handwriting, shadows and dense piano scores will have mistakes, and the next step lets you check every one.'),
    h('div', { class: 'row' }, button('Take a photo', { kind: 'primary', onclick: () => pick(true) }), addBtn), pagesBox, body));
  paintPages();
  return () => { unpinch(); };
}

const requestFor = (n: number) => `SECOND EAR PACKET v1 · photo
Please read ${n > 1 ? `these ${n} pages, which are one piece in page order,` : 'this page'} of music as my jazz teacher and reply with one SECOND-EAR-PIECE v1 block.${n > 1 ? `
- Number the bars continuously across the pages: page 2 carries on from the last bar of page 1. Give me the whole piece in the one block.` : ''}
- Mark every bar you are not sure of conf "check". Never mark a guess "sure".
- Chords and bar layout matter most. Melody notes only for a lead sheet or score I have in front of me.
- Tell me, in a line, anything you could not read.
The photo${n > 1 ? 's are' : ' is'} attached.`;

function sendSheet(scans: Scan[]) {
  const REQUEST = requestFor(scans.length);
  const files = () => Promise.all(scans.map(async (sc, i) => new File([await (await fetch(sc.image)).blob()], `page-${i + 1}.jpg`, { type: 'image/jpeg' })));
  const sheet = openSheet({ title: 'Send to Second Ears', eyebrow: 'Only when you tap', body: [
    h('p', {}, `This sends ${scans.length > 1 ? `the ${scans.length} photos` : 'the photo'} and a short request. Nothing is sent until you choose a route.`),
    h('pre', { class: 'request-card' }, REQUEST),
    h('div', { class: 'stack' },
      button(scans.length > 1 ? 'Share the photos and request' : 'Share the photo and request', { kind: 'primary', onclick: async () => {
        try {
          const fs = await files();
          if (navigator.canShare?.({ files: fs })) { await navigator.share({ files: fs, text: REQUEST }); return; }
          toast('This phone cannot share photos. Use Open Second Ears, then attach them.');
        } catch (e) { if ((e as Error).name !== 'AbortError') toast('Could not share. Try Copy.'); }
      } }),
      button('Open Second Ears', { kind: 'secondary', onclick: async () => {
        try { await navigator.clipboard.writeText(REQUEST); } catch { /* the link carries it */ }
        const w = window.open(claudeLink(REQUEST, app.settings.coachProjectId), '_blank');
        if (w) w.opener = null;
        toast(scans.length > 1 ? 'Opened. Attach the photos there, in order.' : 'Opened. Attach the photo there.');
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
  let unpinchPhoto: (() => void) | null = null;
  const photo = h('div', { class: 'verify-photo' });
  const panel = h('div', { class: 'stack' });
  const banner = h('p', { class: 'banner', 'aria-live': 'polite' });
  const strip = h('ol', { class: 'barstrip', 'aria-label': 'Bars' });
  root.append(h('div', { class: 'page verify' }, h('a', { class: 'back', href: '#/library/pieces' }, '← Pieces'),
    h('header', {}, h('div', { class: 'eyebrow' }, 'Check the reading'), h('h1', {}, piece.title)), banner, photo, strip, panel));
  let alive = true;
  const scanId = d.scanId ?? (piece.source === 'photo' ? getPendingScan() : null);
  const ids = d.scanIds?.length ? d.scanIds : getPendingScans();
  void (async () => {
    const many = (await Promise.all((piece.source === 'photo' ? ids : []).map((i) => getScan(i)))).filter((x): x is Scan => !!x);
    return many.length ? many : [await (scanId ? getScan(scanId) : piece.source === 'photo' ? latestScan() : Promise.resolve(null))].filter((x): x is Scan => !!x);
  })().then((list) => {
    if (!alive || !list.length) return;
    let pageNo = 0;
    const s = list[0];
    piece.scanId = s.id;
    const im = h('img', { src: s.image, alt: 'Your photo of the page', draggable: 'false' }) as HTMLImageElement;
    const vp = h('div', { class: 'verify-scroll' }, im);
    let v: View = { z: 1, tx: 0, ty: 0 };
    const apply = () => { im.style.transform = `translate(${v.tx}px, ${v.ty}px) scale(${v.z})`; };
    vp.style.aspectRatio = '4 / 3'; vp.style.maxHeight = '38vh';
    unpinchPhoto = pinchView(vp, () => v, (n) => { v = n; apply(); }, { min: 1, max: 8 });
    const tabs = list.length > 1 ? segmented(list.map((_, i) => ({ value: String(i), label: `Page ${i + 1}` })), '0', (val) => { pageNo = Number(val); im.src = list[pageNo].image; v = { z: 1, tx: 0, ty: 0 }; apply(); }, 'Page of the photo') : '';
    void pageNo;
    photo.replaceChildren(...(list.length > 1 ? [tabs] : []), vp, h('p', { class: 'hint' }, 'Pinch to zoom, drag to move, double-tap to zoom in.'));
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
  return () => { alive = false; unpinchPhoto?.(); clearTimeout(previewTimer); band.stop(); };
}

