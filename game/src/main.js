// Bootstrap: canvas, game loop, pause/restart keys, click-to-navigate and the
// deterministic screenshot mode (`?shot=cover|title|discovery|end`).
import { createGame, startMission, updateGame, setNavTarget, clockText } from './game.js';
import { renderGame, renderTitle, cameraFor } from './render.js';
import { createInput, attachInput, consumeKey } from './input.js';
import { nearestStation, tryDock } from './upgrades.js';
import { distanceBetween } from './rng.js';
import { createAudio, ensureAudio, setThrustSound, toggleMute, playScanTick, playDiscovery, playDock, playBuy, playAlarm, playThud, playClick } from './audio.js';
import { applyShotPreset } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const state = createGame();
const input = createInput();
const audio = createAudio();
state.input = input;
state.audio = audio;
// Debug handle for automated play-testing (harmless in normal play).
window.__lumenState = state;

function worldFromScreen(sx, sy) {
  const cam = cameraFor(state, W, H);
  return { x: sx + cam.x, y: sy + cam.y };
}

attachInput(input, canvas, {
  onKey(code) {
    ensureAudio(audio);
    if (code === 'Enter' && state.mode === 'title') {
      playClick(audio);
      startMission(state);
    } else if (code === 'KeyP' && (state.mode === 'playing' || state.mode === 'paused')) {
      state.mode = state.mode === 'playing' ? 'paused' : 'playing';
      playClick(audio);
    } else if (code === 'KeyM') {
      toggleMute(audio);
    } else if (code === 'KeyE' && state.mode === 'playing' && !state.ship.dockedAt) {
      // A tap of E right on a station docks at once (a frame-loop check alone
      // can miss a quick tap); holding E near a planet still scans instead.
      const station = nearestStation(state);
      if (station && distanceBetween(state.ship.x, state.ship.y, station.x, station.y) < station.size + 60) {
        tryDock(state);
        playDock(audio);
      }
    } else if (code === 'KeyR' && state.mode !== 'title') {
      restartMission();
    }
  },
  onClick(sx, sy) {
    ensureAudio(audio);
    if (state.mode === 'title') {
      playClick(audio);
      startMission(state);
      return;
    }
    if (state.mode === 'gameover' || state.mode === 'complete') {
      restartMission();
      return;
    }
    if (state.mode === 'paused') {
      state.mode = 'playing';
      return;
    }
    if (state.ship.dockedAt) return;
    const w = worldFromScreen(sx, sy);
    setNavTarget(state, w.x, w.y);
  },
});

function restartMission() {
  const fresh = createGame();
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh);
  state.input = input;
  state.audio = audio;
  state.mode = 'playing';
  state.addLog('New survey launched. 8 sites, 12:00 on the clock.', 'info');
}

function drainAudioEvents() {
  if (state.audioTick) {
    state.audioTick = false;
    playScanTick(audio);
  }
  if (!state.audioEvent) return;
  const event = state.audioEvent;
  state.audioEvent = null;
  if (event === 'discovery') playDiscovery(audio);
  else if (event === 'dock') playDock(audio);
  else if (event === 'buy') playBuy(audio);
  else if (event === 'alarm') playAlarm(audio);
  else if (event === 'thud') playThud(audio);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.mode === 'playing') {
    updateGame(state, dt, input);
    setThrustSound(audio, state.ship.thrusting && !state.ship.dockedAt);
    drainAudioEvents();
  } else {
    state.time += dt;
    setThrustSound(audio, false);
  }
  if (state.mode === 'title') renderTitle(ctx, state, W, H);
  else renderGame(ctx, state, W, H);
  requestAnimationFrame(frame);
}

if (shot) {
  // Deterministic screenshot: freeze the world, apply the preset, render once.
  applyShotPreset(state, shot);
  state.time = state.time || 0;
  renderGameOrTitle();
  document.title = `Lumen Drift — shot ${shot}`;
} else {
  requestAnimationFrame(frame);
}

function renderGameOrTitle() {
  if (state.mode === 'title') renderTitle(ctx, state, W, H);
  else renderGame(ctx, state, W, H);
}

// Keep the mission clock honest in the tab title while playing.
setInterval(() => {
  if (state.mode === 'playing') document.title = `Lumen Drift — T-${clockText(state)}`;
}, 1000);
