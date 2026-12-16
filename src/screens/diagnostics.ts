// Diagnostics: live MIDI log, Program Change log, clock, audio meter, ports.
// This screen answers the Stage 0 [T] questions on the phone itself.
import { app } from '../app.ts';
import { describe, digitaktPattern, fmtT } from '../core/format.ts';
import { classifyPort } from '../core/settings.ts';
import { audio } from '../io/audio.ts';
import { batteryReport } from '../io/battery.ts';
import { midi, type MidiStatus } from '../io/midi.ts';
import { setWakeLock, wakeLockOn, wakeLockSupported, onWakeLock } from '../io/wakelock.ts';
import { h, rafThrottle, toast } from '../ui/dom.ts';
import { connectMidi, setListen, startAudio } from './shared.ts';

export function mountDiagnostics(root: HTMLElement): () => void {
  const cleanups: (() => void)[] = [];

  // ---------- Kawai checks ----------
  const kawai = h('details', { class: 'checks' },
    h('summary', {}, 'Not hearing the Kawai NV10S?'),
    h('ol', {},
      h('li', {}, h('b', {}, 'The right port. '), 'Use the square ', h('b', {}, 'USB to Host'), ' port on the piano (USB-B), not the flat USB to Device port, which is for memory sticks.'),
      h('li', {}, h('b', {}, 'A data cable. '), 'A USB-C to USB-B cable that carries data. Many cables only charge. If you use an adapter, it must be an OTG adapter.'),
      h('li', {}, h('b', {}, 'Bluetooth MIDI off. '), 'On Kawai pianos, Bluetooth MIDI can take over from USB MIDI. Turn it off in the piano’s Bluetooth settings, then unplug and replug the cable. [T]'),
      h('li', {}, h('b', {}, 'The phone must be the host. '), 'When you plug in, pull down the notifications and tap the USB one. Choose “USB controlled by: This device”, and set “Use USB for” to “No data transfer”, not “MIDI”. (“MIDI” makes the phone behave like a keyboard plugged into a computer: you then see only “USB Peripheral Port”.)'),
      h('li', {}, h('b', {}, 'Bluetooth instead. '), 'Chrome cannot pair Bluetooth MIDI itself. Connect the piano with a free helper app such as “MIDI BLE Connect”, then tap Rescan: it should appear here. Expect less precise timing than USB. [T]'),
      h('li', {}, h('b', {}, 'Rescan. '), 'Plug in first, then tap Rescan above. If that fails, swipe the app away and reopen it.'),
      h('li', {}, h('b', {}, 'Second opinion. '), 'Try a free MIDI monitor app from the Play Store. If it also sees nothing, the cable, phone or piano setting is the cause, not this app.'),
      h('li', {}, h('b', {}, 'Channel. '), 'Any channel works except 12 to 16, which belong to the rig. The NV10S sends on channel 1 by default; leave it there.'),
    ),
  );

  // ---------- MIDI ports ----------
  const portBody = h('div', { class: 'grid' });
  const renderPorts = (s: MidiStatus) => {
    if (s.state === 'unsupported') {
      portBody.replaceChildren(h('p', { class: 'note-amber' }, 'This browser has no Web MIDI. Use Chrome on Android.'));
      return;
    }
    if (s.state === 'idle' || s.state === 'denied') {
      portBody.replaceChildren(
        s.state === 'denied'
          ? h('p', { class: 'note-amber' }, `MIDI access was refused (${s.message}). In Chrome: ⋮ > Settings > Site settings > MIDI devices, allow this site, then tap Connect.`)
          : h('p', {}, 'The app needs permission to hear your MIDI devices.'),
        h('button', { class: 'primary', onclick: () => void connectMidi() }, 'Connect MIDI'),
      );
      return;
    }
    kawai.open = s.ports.length === 0 || [...app.perPort.values()].every((n) => n === 0);
    const sel = h('select', { 'aria-label': 'Listen to' },
      h('option', { value: '' , selected: s.mode === 'all' }, 'All inputs (recommended)'),
      ...s.ports.map((p) => h('option', { value: p.id, selected: s.mode === 'one' && p.id === s.selectedId }, `Only ${p.name}`)),
    );
    sel.addEventListener('change', () => void setListen(sel.value ? 'one' : 'all', sel.value || null));
    portBody.replaceChildren(
      s.ports.length
        ? h('ul', { class: 'ports' },
            ...s.ports.map((p) => {
              const c = classifyPort(p.name);
              const n = app.perPort.get(p.name) ?? 0;
              const tag = p.error ? 'cannot open'
                : !p.listening ? (c === 'avoid' ? 'mixer port · ignored' : c === 'self' ? 'the phone itself · ignored' : 'not listening')
                : n ? `receiving · ${n}` : 'listening · silent';
              return h('li', {},
                h('span', { class: `dot ${p.listening && n ? 'on' : p.listening ? '' : 'off'}` }),
                h('span', {}, p.name, p.manufacturer ? h('span', { class: 'dim' }, ` · ${p.manufacturer}`) : ''),
                h('span', { class: 'lbl' }, tag),
              );
            }))
        : '',
      !s.ports.length
        ? h('p', { class: 'note-amber' }, 'No MIDI inputs found. Work through the checks below, then tap Rescan.')
        : s.ports.every((p) => ['self', 'avoid'].includes(classifyPort(p.name)))
          ? h('p', { class: 'note-amber' },
              s.ports.some((p) => classifyPort(p.name) === 'self')
                ? 'The phone is acting as a USB device, not hosting the piano, so only its own port shows. Unplug, plug the piano back in, then pull down the notifications: under USB, choose “USB controlled by: This device” and set “Use USB for” to “No data transfer”, not MIDI. Then tap Rescan.'
                : 'Only the mixer control ports are showing. Tap Rescan.')
          : '',
      ...s.ports.filter((p) => p.error).map((p) => h('p', { class: 'dim' }, `${p.name}: ${p.error}`)),
      h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Listen to'), sel),
      h('div', { class: 'row' },
        h('button', { onclick: () => void connectMidi(true) }, 'Rescan'),
        h('span', { class: 'dim' }, `Last scan ${new Date(s.scannedAt).toLocaleTimeString([], { hour12: false })}`)),
    );
  };
  const rerenderPorts = rafThrottle(() => renderPorts(midi.status));
  cleanups.push(midi.onStatus(renderPorts));
  cleanups.push(app.onChange(rerenderPorts));

  // ---------- Clock ----------
  const bpm = h('div', { class: 'bpm none' }, 'NO CLOCK');
  const clockInfo = h('table', { class: 'kv' });
  const drawClock = () => {
    const c = app.clock.state(performance.now());
    bpm.textContent = c.present && c.bpm ? c.bpm.toFixed(1) : 'NO CLOCK';
    bpm.classList.toggle('none', !c.present);
    clockInfo.replaceChildren(
      kv('Transport', c.transport === 'unknown' ? 'no start seen' : c.transport),
      kv('Ticks', c.present ? String(app.counts.clock) : `${app.counts.clock} (none in the last second)`),
      kv('Fallback', `visual metronome at ${app.settings.fallbackTempo} BPM`),
    );
  };

  // ---------- Audio ----------
  const audioSel = h('select', { 'aria-label': 'Audio input' });
  const audioBtn = h('button', { class: 'primary' }, 'Start audio');
  const meters = h('div');
  const audioInfo = h('table', { class: 'kv' });
  const refreshDevices = async () => {
    const list = await audio.devices();
    audioSel.replaceChildren(
      h('option', { value: '' }, 'Default input'),
      ...list.map((d) => h('option', { value: d.id, selected: d.id === app.settings.audioInputId }, d.label)),
    );
  };
  void refreshDevices();
  const drawAudioInfo = () => {
    const r = audio.report;
    audioBtn.textContent = audio.running ? 'Stop audio' : 'Start audio';
    audioBtn.className = audio.running ? '' : 'primary';
    audioInfo.replaceChildren(
      ...(r
        ? [
            kv('Device', r.label || '—'),
            kv('Channels', `${r.channelCount ?? '?'} track · ${r.contextChannels} in graph${r.contextChannels >= 2 ? ' · stereo' : ' · MONO'}`),
            kv('Sample rate', r.sampleRate ? `${r.sampleRate} Hz` : '?'),
            kv('Echo · noise · gain', [r.echoCancellation, r.noiseSuppression, r.autoGainControl].map((v) => (v === null ? '?' : v ? 'ON' : 'off')).join(' · ')),
          ]
        : [kv('Status', 'Stopped')]),
    );
    if (!r) meters.replaceChildren();
  };
  audioBtn.addEventListener('click', async () => {
    if (audio.running) {
      audio.stop();
    } else {
      const id = audioSel.value || null;
      const label = audioSel.selectedOptions[0]?.textContent ?? null;
      await app.updateSettings({ audioInputId: id, audioInputLabel: id ? label : null });
      await startAudio();
      await refreshDevices(); // labels appear once permission is granted
    }
    drawAudioInfo();
  });
  drawAudioInfo();
  const meterRows: { rms: HTMLElement; peak: HTMLElement; val: HTMLElement }[] = [];
  const drawMeters = () => {
    const lv = audio.levels();
    if (!lv) return;
    if (meterRows.length !== lv.peakDb.length || !meters.childElementCount) {
      meterRows.length = 0;
      meters.replaceChildren(
        ...lv.peakDb.map((_, i) => {
          const rms = h('div', { class: 'rms' });
          const peak = h('div', { class: 'peak' });
          const val = h('span', { class: 'val' });
          meterRows.push({ rms, peak, val });
          return h('div', { class: 'meter' },
            h('span', { class: 'lbl' }, lv.peakDb.length === 1 ? 'M' : i ? 'R' : 'L'),
            h('div', { class: 'bar' }, rms, peak), val);
        }),
      );
    }
    // Map -60..0 dBFS onto the bar.
    const pct = (db: number) => `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`;
    lv.peakDb.forEach((p, i) => {
      const row = meterRows[i];
      row.rms.style.width = pct(lv.rmsDb[i]);
      row.peak.style.left = pct(p);
      row.peak.classList.toggle('hot', p > -1);
      row.val.textContent = p <= -119 ? '-∞ dB' : `${p.toFixed(1)} dB`;
    });
  };

  // ---------- Program Change ----------
  const pcList = h('ul', { class: 'log' });
  const pcCount = h('span', { class: 'lbl' });
  const drawPc = () => {
    pcCount.textContent = `${app.pcLog.length} received`;
    pcList.replaceChildren(
      ...(app.pcLog.length
        ? app.pcLog.slice(0, 40).map((r) =>
            h('li', { class: 'pc' },
              h('span', { class: 't' }, r.at.toLocaleTimeString([], { hour12: false })),
              h('span', {}, `CH ${r.ch}`),
              h('span', {}, `PC ${r.program}`),
              h('span', { class: r.role === 'pattern' ? 'teal' : r.ch === app.settings.channels.pattern ? 'dim' : 'amber' },
                r.role === 'pattern' ? `pattern ${digitaktPattern(r.program)}`
                  : r.ch === app.settings.channels.pattern ? 'from the piano' : 'not the pattern channel'),
            ))
        : [h('li', { class: 'empty' }, 'None yet. Change pattern on the Digitakt to see one arrive.')]),
    );
  };

  // ---------- Live log ----------
  const logList = h('ul', { class: 'log', 'aria-label': 'MIDI log' });
  const logCounts = h('span', { class: 'lbl' });
  const drawLog = () => {
    const o = { naming: app.settings.naming, accidentals: app.settings.accidentals };
    logCounts.textContent = `${app.counts.total} events · ${app.counts.clock} clock · ${app.counts.activeSensing} sensing (hidden)`;
    logList.replaceChildren(
      ...(app.log.length
        ? app.log.slice(0, 120).map((r) =>
            h('li', { class: `${r.role}${r.e.kind === 'programChange' ? ' pc' : ''}` },
              h('span', { class: 't' }, fmtT(r.t)),
              h('span', { title: r.e.src ?? '' }, 'ch' in r.e ? `CH${r.e.ch}` : 'SYS'),
              h('span', { class: 'r' }, r.role),
              h('span', {}, describe(r.e, o)),
            ))
        : [h('li', { class: 'empty' }, 'Waiting for MIDI. Play a note.')]),
    );
  };

  // ---------- Device ----------
  const wakeBtn = h('button', {}, '');
  const drawWake = () => {
    wakeBtn.textContent = wakeLockOn() ? 'Screen stays on' : 'Keep screen on';
    wakeBtn.setAttribute('aria-pressed', String(wakeLockOn()));
    wakeBtn.className = wakeLockOn() ? 'primary' : '';
  };
  wakeBtn.disabled = !wakeLockSupported();
  wakeBtn.addEventListener('click', () => void setWakeLock(!wakeLockOn()));
  cleanups.push(onWakeLock(drawWake));
  drawWake();

  const copyBtn = h('button', { onclick: () => void copyReport() }, 'Copy report');
  const clearBtn = h('button', { onclick: () => app.clearLog() }, 'Clear logs');

  root.append(
    h('div', { class: 'eyebrow' }, 'Diagnostics'),
    h('div', { class: 'grid diag' },
      h('div', { class: 'col' },
        h('section', { class: 'panel rise' }, h('span', { class: 'lbl' }, 'MIDI input'), portBody, kawai),
        h('section', { class: 'panel rise' },
          h('span', { class: 'lbl' }, 'Clock · 24 PPQN'), bpm, clockInfo),
        h('section', { class: 'panel rise' },
          h('span', { class: 'lbl' }, 'Audio input'),
          h('div', { class: 'grid' }, audioSel, audioBtn, meters, audioInfo)),
        h('section', { class: 'panel rise' },
          h('span', { class: 'lbl' }, 'This phone'),
          h('div', { class: 'row' }, wakeBtn, copyBtn, clearBtn)),
      ),
      h('div', { class: 'col' },
        h('section', { class: 'panel rise' },
          h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Program Change'), h('span', { class: 'spacer' }), pcCount),
          pcList),
        h('section', { class: 'panel rise' },
          h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Live MIDI'), logCounts),
          logList),
      ),
    ),
  );

  const draw = rafThrottle(() => { drawLog(); drawPc(); });
  cleanups.push(app.onChange(draw));
  draw();

  let raf = 0;
  let lastClock = 0;
  const loop = (now: number) => {
    drawMeters();
    if (now - lastClock > 250) { drawClock(); lastClock = now; }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  cleanups.push(() => cancelAnimationFrame(raf));

  return () => cleanups.forEach((fn) => fn());
}

function kv(k: string, v: string) {
  return h('tr', {}, h('td', {}, k), h('td', {}, v));
}

/** Plain-text report Alex can paste back to answer the Stage 0 [T] questions. */
async function copyReport() {
  const s = midi.status;
  const c = app.clock.state(performance.now());
  const r = audio.report;
  const pcs = app.pcLog.slice(0, 10).map((p) => `  CH ${p.ch} PC ${p.program} (${p.role})`).join('\n') || '  none';
  const text = [
    `SECOND EAR · Stage 0 diagnostics · ${new Date().toISOString()}`,
    `Build: ${__BUILD__}`,
    `Device: ${navigator.userAgent}`,
    `Screen: ${screen.width}x${screen.height} @${devicePixelRatio} · installed: ${matchMedia('(display-mode: standalone)').matches}`,
    `MIDI: ${s.state}`,
    ...(s.state === 'ready'
      ? [`  mode: ${s.mode}, ${s.ports.length} input(s)`, ...s.ports.map((p) => `  port "${p.name}" maker="${p.manufacturer}" state=${p.state} conn=${p.connection}${p.listening ? ' [LISTENING]' : ''} msgs=${app.perPort.get(p.name) ?? 0}${p.error ? ` error="${p.error}"` : ''} (${classifyPort(p.name)})`)]
      : []),
    `Events: ${app.counts.total} total, ${app.counts.clock} clock, ${app.counts.activeSensing} active sensing`,
    `Clock: ${c.present && c.bpm ? `${c.bpm.toFixed(2)} BPM` : 'none'} · transport ${c.transport}`,
    `Program Changes (latest 10):\n${pcs}`,
    `Audio: ${r ? `"${r.label}" ${r.channelCount ?? '?'}ch track, ${r.contextChannels}ch graph, ${r.sampleRate} Hz, EC ${r.echoCancellation} NS ${r.noiseSuppression} AGC ${r.autoGainControl}` : 'not started'}`,
    `Wake lock: ${wakeLockSupported() ? (wakeLockOn() ? 'on' : 'off') : 'unsupported'}`,
    await batteryReport(),
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast('Report copied');
  } catch {
    toast('Copy failed: clipboard blocked');
  }
}
