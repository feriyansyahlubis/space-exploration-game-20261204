// Synthesised WebAudio sound: no audio files, everything is oscillators and
// filtered noise. A slow ambient pad loops under play; effects answer scans,
// discoveries, docking and damage.
export function createAudio() {
  return {
    ctx: null,
    master: null,
    musicNodes: null,
    muted: false,
    thrustOsc: null,
    thrustGain: null,
    started: false,
  };
}

export function ensureAudio(audio) {
  if (audio.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.started = true;
    startAmbientMusic(audio);
  } catch {
    audio.started = false;
  }
}

function startAmbientMusic(audio) {
  const ctx = audio.ctx;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.05;
  padGain.connect(audio.master);
  const freqs = [110, 164.81, 220, 277.18];
  const oscs = freqs.map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i % 2 === 0 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i - 1.5) * 4;
    o.connect(padGain);
    o.start();
    return o;
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain);
  lfoGain.connect(padGain.gain);
  lfo.start();
  audio.musicNodes = { oscs, lfo, padGain };
}

function tone(audio, freq, dur, type, vol, when = 0, slideTo = null) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Audio is cosmetic; never break the game.
  }
}

export function playScanTick(audio) {
  tone(audio, 880, 0.08, 'sine', 0.12);
}

export function playDiscovery(audio) {
  tone(audio, 523.25, 0.18, 'sine', 0.2);
  tone(audio, 659.25, 0.18, 'sine', 0.2, 0.1);
  tone(audio, 783.99, 0.4, 'sine', 0.22, 0.2);
  tone(audio, 1046.5, 0.5, 'sine', 0.14, 0.32);
}

export function playDock(audio) {
  tone(audio, 392, 0.15, 'triangle', 0.18);
  tone(audio, 523.25, 0.25, 'triangle', 0.18, 0.12);
}

export function playBuy(audio) {
  tone(audio, 987.77, 0.1, 'square', 0.08);
  tone(audio, 1318.5, 0.16, 'square', 0.08, 0.08);
}

export function playAlarm(audio) {
  tone(audio, 220, 0.22, 'sawtooth', 0.14, 0, 180);
}

export function playThud(audio) {
  tone(audio, 90, 0.25, 'sine', 0.3, 0, 45);
}

export function playClick(audio) {
  tone(audio, 1200, 0.05, 'sine', 0.1);
}

export function setThrustSound(audio, on) {
  if (!audio.ctx) return;
  try {
    if (on && !audio.thrustOsc) {
      const osc = audio.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = audio.ctx.createGain();
      gain.gain.value = 0.0;
      gain.gain.linearRampToValueAtTime(0.06, audio.ctx.currentTime + 0.1);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      osc.start();
      audio.thrustOsc = osc;
      audio.thrustGain = gain;
    } else if (!on && audio.thrustOsc) {
      const osc = audio.thrustOsc;
      const gain = audio.thrustGain;
      gain.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.15);
      osc.stop(audio.ctx.currentTime + 0.2);
      audio.thrustOsc = null;
      audio.thrustGain = null;
    }
  } catch {
    audio.thrustOsc = null;
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master && audio.ctx) {
    audio.master.gain.value = audio.muted ? 0 : 0.5;
  }
  return audio.muted;
}
