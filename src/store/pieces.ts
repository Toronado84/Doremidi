// Pieces and scans live on the phone only. `scans` never leaves it (it is LOCAL_ONLY); `pieces` are in the export.
import { withBoss } from '../core/form.ts';
import { db } from './db.ts';
import type { Piece } from '../core/piece.ts';

export const listPieces = async (): Promise<Piece[]> => ((await (await db()).getAll('pieces')) as Piece[]).sort((a, b) => (b.lastPlayed ?? b.createdAt) - (a.lastPlayed ?? a.createdAt));
export const getPiece = async (id: string): Promise<Piece | null> => ((await (await db()).get('pieces', id)) as Piece | undefined) ?? null;
export const savePiece = async (p: Piece): Promise<void> => { await (await db()).put('pieces', p); };
export async function deletePiece(id: string): Promise<void> {
  const d = await db();
  const p = (await d.get('pieces', id)) as Piece | undefined;
  await d.delete('pieces', id);
  if (p?.scanId) await d.delete('scans', p.scanId);
}

export interface Scan { id: string; createdAt: number; image: string; width: number; height: number }
export const saveScan = async (s: Scan): Promise<void> => { await (await db()).put('scans', s); };
export const getScan = async (id: string): Promise<Scan | null> => ((await (await db()).get('scans', id)) as Scan | undefined) ?? null;
export const latestScan = async (): Promise<Scan | null> => ((await (await db()).getAll('scans')) as Scan[]).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;

/** The piece being checked: held in memory until Alex confirms. Nothing is saved before that. */
let draft: { piece: Piece; scanId?: string; scanIds?: string[] } | null = null;
export const setDraft = (d: typeof draft) => { draft = d; };
export const getDraft = () => draft;
/** The photo just taken, waiting for its reading to come back. */
let pendingScans: string[] = [];
export const setPendingScan = (id: string | null) => { pendingScans = id ? [id] : []; };
/** Several photos of one piece, in page order. */
export const addPendingScan = (id: string) => { pendingScans = [...pendingScans, id]; };
export const getPendingScans = () => pendingScans;
export const getPendingScan = () => pendingScans[0] ?? null;

/** One boss tune at a time. Pass null to clear it. */
export async function setBoss(id: string | null): Promise<void> {
  const all = await listPieces();
  for (const p of withBoss(all, id)) if (!!p.boss !== !!all.find((x) => x.id === p.id)!.boss) await savePiece(p);
}
