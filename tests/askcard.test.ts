import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAskCard, claudeLink, CARD_LIMIT } from '../src/core/askcard.ts';
import { Ear } from '../src/core/ear.ts';
import { metronomeGrid } from '../src/core/timing.ts';

const ctx = { question: '', date: new Date(2026, 11, 16), unit: null, mode: 'Live · free play', tempo: '120 BPM metronome', backing: null, split: 60, naming: {} };

function played(n: number) {
  const g = metronomeGrid(0, 120);
  const e = new Ear({ split: 60, accidentals: 'flat', grid: () => g, wallClock: () => new Date(2026, 11, 16, 21, 30).getTime() });
  for (let i = 0; i < n; i++) {
    const t = 1000 + i * 500;
    const shape = i % 2 ? [43, 53, 59] : [50, 53, 60];
    shape.forEach((x) => e.push({ kind: 'noteOn', ch: 1, note: x, vel: 64, t }, 'player'));
    e.flush(t + 70);
    e.push({ kind: 'noteOn', ch: 1, note: 74, vel: 80, t: t + 250 }, 'player');
    e.flush(t + 320);
    [...shape, 74].forEach((x) => e.push({ kind: 'noteOff', ch: 1, note: x, vel: 0, t: t + 480 }, 'player'));
  }
  return e.take;
}

test('ask card header matches the Coach Project contract', () => {
  const card = buildAskCard(played(4), ctx);
  const [first, second] = card.split('\n');
  assert.match(first, /^SECOND EAR PACKET v1 · ask · 2026-12-16 · Unit - · take t20261216-2130-01$/);
  assert.equal(second, 'Please review as my jazz teacher');
  assert.match(card, /Question: Give me feedback on this take/);
  assert.match(card, /Dm7 · shell 1-3-7/);
  assert.match(card, /G7 · shell 1-7-3/);
  assert.match(card, /7th→3rd yes/);
  assert.match(card, /D3\(50\)/);
});

test('long takes are trimmed under the limit, newest kept', () => {
  const card = buildAskCard(played(300), ctx);
  assert.ok(card.length <= CARD_LIMIT, String(card.length));
  assert.match(card, /earlier events left out/);
});

test('claude link carries the project when set', () => {
  assert.match(claudeLink('hi there', 'abc'), /^https:\/\/claude\.ai\/new\?project=abc&q=hi%20there$/);
  assert.equal(claudeLink('x', ''), 'https://claude.ai/new?q=x');
});

import { parseProjectId } from '../src/core/askcard.ts';

test('parseProjectId reads a pasted Project link or a bare id', () => {
  const id = '0f3c2a1b-4d5e-6f70-8a9b-c0d1e2f3a4b5';
  assert.equal(parseProjectId(`https://claude.ai/project/${id}`), id);
  assert.equal(parseProjectId(`  https://claude.ai/project/${id.toUpperCase()}?tab=chats `), id);
  assert.equal(parseProjectId(id), id);
  assert.equal(parseProjectId('Second Ears'), '');
  assert.equal(parseProjectId(''), '');
});
