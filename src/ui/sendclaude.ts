// Send a packet to Second Ears: copy it, open the Project (or a new chat) with it, and fall back to
// the share sheet. Nothing leaves the phone except on this tap.
import { app } from '../app.ts';
import { claudeLink } from '../core/askcard.ts';
import { toast } from './dom.ts';

export async function sendToClaude(text: string): Promise<void> {
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch { /* the link may still carry it */ }
  const w = window.open(claudeLink(text, app.settings.coachProjectId), '_blank');
  if (w) { w.opener = null; toast(copied ? `${app.settings.coachProjectId ? 'Opened Second Ears' : 'Opened a new Claude chat'} · take also copied` : 'Opened Claude'); return; }
  try { await navigator.share({ text }); } catch { toast(copied ? 'Take copied. Paste it into Second Ears.' : 'Could not copy. Try Share from the Ask card.'); }
}
