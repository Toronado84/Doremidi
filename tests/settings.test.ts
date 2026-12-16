import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, choosePort, classifyPort, normaliseSettings, roleOf } from '../src/core/settings.ts';

const s = DEFAULT_SETTINGS;

test('channel roles from the default rig map', () => {
  assert.equal(roleOf({ kind: 'noteOn', ch: 12, note: 38, vel: 90 }, s), 'bass');
  assert.equal(roleOf({ kind: 'noteOn', ch: 14, note: 60, vel: 90 }, s), 'chords');
  assert.equal(roleOf({ kind: 'noteOn', ch: 13, note: 60, vel: 90 }, s), 'synth');
  assert.equal(roleOf({ kind: 'noteOn', ch: 15, note: 60, vel: 90 }, s), 'synth');
  assert.equal(roleOf({ kind: 'noteOn', ch: 16, note: 60, vel: 90 }, s), 'ignore');
  assert.equal(roleOf({ kind: 'clock' }, s), 'system');
});

test('ch 1 notes are the player, ch 1 program change is the pattern', () => {
  assert.equal(roleOf({ kind: 'noteOn', ch: 1, note: 60, vel: 90 }, s), 'player');
  assert.equal(roleOf({ kind: 'programChange', ch: 1, program: 3 }, s), 'pattern');
  assert.equal(roleOf({ kind: 'programChange', ch: 5, program: 3 }, s), 'ignore');
});

test('explicit player channels', () => {
  const t = { ...s, playerChannels: [3] };
  assert.equal(roleOf({ kind: 'noteOn', ch: 3, note: 60, vel: 90 }, t), 'player');
  assert.equal(roleOf({ kind: 'noteOn', ch: 1, note: 60, vel: 90 }, t), 'ignore');
});

test('L6max port choice avoids the mixer control and editor ports', () => {
  const ports = [
    { id: 'a', name: 'ZOOM L6max Mixer Control' },
    { id: 'b', name: 'ZOOM L6max for L6 Editor' },
    { id: 'c', name: 'ZOOM L6max MIDI I/O Port' },
  ];
  assert.equal(classifyPort(ports[0].name), 'avoid');
  assert.equal(choosePort(ports, null, null)?.id, 'c');
  assert.equal(choosePort(ports, 'gone', 'ZOOM L6max MIDI I/O Port')?.id, 'c');
  assert.equal(choosePort([{ id: 'k', name: 'Kawai USB-MIDI' }], null, null)?.id, 'k');
  assert.equal(choosePort(ports.slice(0, 2), null, null), null);
});

test('settings normalise drops bad values', () => {
  const n = normaliseSettings({ channels: { bass: 99, chords: 10 }, naming: 'weird', playerChannels: [0, 2, 2], handSplit: 64 });
  assert.equal(n.channels.bass, 12);
  assert.equal(n.channels.chords, 10);
  assert.equal(n.naming, 'scientific');
  assert.deepEqual(n.playerChannels, [2]);
  assert.equal(n.handSplit, 64);
});

test('listen-all mode takes the Kawai and the rig port, never the control ports', async () => {
  const { listenablePorts } = await import('../src/core/settings.ts');
  const ports = [
    { id: 'a', name: 'ZOOM L6max Mixer Control' },
    { id: 'b', name: 'ZOOM L6max for L6 Editor' },
    { id: 'c', name: 'ZOOM L6max MIDI I/O Port' },
    { id: 'k', name: 'USB-MIDI' },
  ];
  assert.deepEqual(listenablePorts(ports).map((p) => p.id), ['c', 'k']);
});

test('listen mode defaults to all and survives normalising', () => {
  assert.equal(normaliseSettings({}).midiListen, 'all');
  assert.equal(normaliseSettings({ midiListen: 'one' }).midiListen, 'one');
  assert.equal(normaliseSettings({ midiListen: 'x' }).midiListen, 'all');
});

test("Android's own USB Peripheral Port is never listened to", async () => {
  const { listenablePorts, classifyPort, choosePort } = await import('../src/core/settings.ts');
  assert.equal(classifyPort('USB Peripheral Port'), 'self');
  assert.deepEqual(listenablePorts([{ id: 's', name: 'USB Peripheral Port' }]), []);
  assert.equal(choosePort([{ id: 's', name: 'USB Peripheral Port' }, { id: 'k', name: 'KAWAI USB-MIDI' }], null, null)?.id, 'k');
  const n = normaliseSettings({ midiListen: 'one', midiInputName: 'USB Peripheral Port', midiInputId: 'x' });
  assert.equal(n.midiListen, 'all');
});
