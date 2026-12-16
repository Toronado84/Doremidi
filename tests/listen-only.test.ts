// Brief rule 1: the app never sends MIDI. Fail if output code appears in src.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|js)$/.test(f) ? [p] : [];
  });
}

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

test('no MIDI output, no SysEx anywhere in src', () => {
  for (const f of files('src')) {
    const code = stripComments(readFileSync(f, 'utf8'));
    assert.ok(!/\.outputs\b/.test(code), `${f} touches MIDI outputs`);
    assert.ok(!/MIDIOutput/.test(code), `${f} references MIDIOutput`);
    assert.ok(!/\.send\s*\(/.test(code), `${f} calls send()`);
    assert.ok(!/sysex\s*:\s*true/.test(code), `${f} requests SysEx`);
  }
});
