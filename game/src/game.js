// Game state: the mission clock, hazards, win/lose, the discovery log and the
// nav target. One mission: survey all 8 primary sites, then bring the data
// home to Kestrel Gate before the window closes.
import { generateWorld, updateWorld, primaryScannedCount, allSites } from './world.js';
import { createShip, applyThrust, updateShipDrift, brakeShip, damageShip, shipSpeed } from './ship.js';
import { updateScanning } from './scan.js';
import { nearestStation, tryDock, undock, buyItem, rechargeShield, SHOP_ITEMS } from './upgrades.js';
import { distanceBetween, clampNumber } from './rng.js';

export const MISSION_SECONDS = 540;
export const WORLD_SEED = 20261204;

export function createGame() {
  const world = generateWorld(WORLD_SEED);
  updateWorld(world, 0);
  const state = {
    mode: 'title',
    world,
    ship: createShip(),
    input: null,
    audio: null,
    time: 0,
    clock: MISSION_SECONDS,
    log: [],
    logSeq: 0,
    scanTarget: null,
    scanProgress: 0,
    navTarget: null,
    banner: null,
    lastDiscovery: null,
    discoveryFx: null,
    discoveries: 0,
    shopOpen: false,
    endReason: '',
    endStats: null,
    audioEvent: null,
    audioTick: false,
    collisionCooldown: 0,
    stormCooldown: 0,
    dockCooldown: 0,
    alarmed: false,
    shotMode: null,
  };
  state.addLog = (text, kind) => {
    state.log.unshift({ id: ++state.logSeq, text, kind: kind || 'info', at: state.clock });
    if (state.log.length > 9) state.log.length = 9;
  };
  state.addLog('Mission start: survey the 8 primary sites of the Vela Reach, then return to Kestrel Gate.', 'info');
  state.addLog('Tip: hold E near a planet to scan it. Click a planet to plot a course.', 'info');
  return state;
}

export function startMission(state) {
  state.mode = 'playing';
  state.addLog('ISV Lumen is away. Survey window open — 9:00 on the clock.', 'info');
}

export function endMission(state, won, reason) {
  state.mode = won ? 'complete' : 'gameover';
  state.endReason = reason;
  const ship = state.ship;
  const timeLeft = Math.max(0, Math.round(state.clock));
  const score = ship.data * 100 + ship.credits + timeLeft * 2 + ship.ore * 5 + ship.ice * 5 + ship.bio * 8 + ship.relic * 12;
  state.endStats = {
    won,
    score,
    surveyed: primaryScannedCount(state.world),
    discoveries: state.discoveries,
    credits: ship.credits,
    timeLeft,
    cargo: ship.ore + ship.ice + ship.bio + ship.relic,
  };
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function clockText(state) {
  return formatClock(state.clock);
}

function checkHazards(state, dt) {
  const ship = state.ship;
  const world = state.world;
  state.collisionCooldown = Math.max(0, state.collisionCooldown - dt);
  state.stormCooldown = Math.max(0, state.stormCooldown - dt);
  if (ship.dockedAt) return;

  // Asteroid impacts in the belt.
  for (const a of world.asteroids) {
    const d = distanceBetween(ship.x, ship.y, a.x, a.y);
    if (d < a.radius + 14 && state.collisionCooldown <= 0) {
      damageShip(ship, 9, (t, k) => state.addLog(t, k));
      state.audioEvent = 'thud';
      state.collisionCooldown = 1.2;
      ship.vx += (ship.x - a.x) / (d || 1) * 90;
      ship.vy += (ship.y - a.y) / (d || 1) * 90;
      break;
    }
  }
  // Solar storm ring around Vela Prime scrambles the scanner and bites the hull.
  const starD = distanceBetween(ship.x, ship.y, world.star.x, world.star.y);
  if (starD > world.stormInner && starD < world.stormOuter) {
    // The storm scrambles the beam: scanning still works, but slowly — a
    // scanner upgrade outruns it. It must never make a site unscannable.
    state.scanProgress = Math.max(0, state.scanProgress - dt * 0.12);
    if (state.stormCooldown <= 0) {
      damageShip(ship, 4, null);
      state.stormCooldown = 2;
      if (state.ship.hull <= 30 && !state.alarmed) {
        state.alarmed = true;
        state.audioEvent = 'alarm';
        state.addLog('WARNING: hull critical. Find a station.', 'danger');
      }
    }
  }
  // The star itself is lethal up close.
  if (starD < world.star.radius + 30) {
    damageShip(ship, 30 * dt, null);
    if (state.stormCooldown <= 0) {
      state.audioEvent = 'alarm';
      state.stormCooldown = 1;
    }
  }
  if (ship.hull > 35) state.alarmed = false;
}

function checkWinLose(state) {
  const ship = state.ship;
  if (ship.hull <= 0) {
    endMission(state, false, 'The ISV Lumen broke apart. Hull integrity reached zero.');
    return;
  }
  if (ship.fuel <= 0 && !ship.dockedAt) {
    endMission(state, false, 'Out of fuel, adrift in the dark between worlds. No rescue in range.');
    return;
  }
  if (state.clock <= 0) {
    const done = primaryScannedCount(state.world) === 8;
    endMission(state, false, done
      ? 'The survey window closed before the data reached Kestrel Gate.'
      : `The survey window closed with ${primaryScannedCount(state.world)} of 8 sites surveyed.`);
    return;
  }
  if (primaryScannedCount(state.world) === 8 && ship.dockedAt && ship.dockedAt.home) {
    endMission(state, true, 'All 8 primary sites surveyed. The data is home — the Vela Reach is charted.');
  }
}

export function updateGame(state, dt, input) {
  state.input = input;
  if (state.mode === 'title' || state.mode === 'paused') return;
  if (state.mode === 'gameover' || state.mode === 'complete') {
    updateWorld(state.world, dt);
    return;
  }
  state.time += dt;
  state.clock -= dt;
  state.dockCooldown = Math.max(0, state.dockCooldown - dt);
  const ship = state.ship;

  if (state.banner && state.time > state.banner.until) state.banner = null;

  // Shop keys while docked.
  if (state.shopOpen && ship.dockedAt) {
    for (const item of SHOP_ITEMS) {
      if (input.pressedKeys.has(`Digit${item.key}`)) {
        input.pressedKeys.delete(`Digit${item.key}`);
        buyItem(state, item.id);
      }
    }
    if (input.pressedKeys.has('KeyQ')) {
      input.pressedKeys.delete('KeyQ');
      undock(state);
    }
  }

  if (!ship.dockedAt) {
    if (input.brake) brakeShip(ship, dt);
    else applyThrust(ship, input, dt);
    updateShipDrift(ship, state.world, dt);
    updateScanning(state, dt);
    // Docking wins when the ship is right on top of a station, even if a
    // planet is also in scan range (Kestrel Gate sits near Thren's orbit).
    if (input.scanHeld && !ship.dockedAt) {
      const station = nearestStation(state);
      if (station && distanceBetween(ship.x, ship.y, station.x, station.y) < station.size + 60) {
        tryDock(state);
      }
    }
    checkHazards(state, dt);
    rechargeShield(ship, dt);
  }
  updateWorld(state.world, dt);
  checkWinLose(state);
}

export function setNavTarget(state, worldX, worldY) {
  let best = null;
  let bestD = Infinity;
  for (const site of allSites(state.world)) {
    const d = distanceBetween(worldX, worldY, site.x, site.y);
    if (d < site.size + 40 && d < bestD) {
      best = site;
      bestD = d;
    }
  }
  if (!best) {
    for (const s of state.world.stations) {
      const d = distanceBetween(worldX, worldY, s.x, s.y);
      if (d < s.size + 60 && d < bestD) {
        best = s;
        bestD = d;
      }
    }
  }
  if (best) {
    state.navTarget = best;
    const dist = Math.round(distanceBetween(state.ship.x, state.ship.y, best.x, best.y));
    const fuelEst = Math.max(1, Math.round(dist / 90));
    state.addLog(`Course plotted to ${best.name} — ${dist} units, ~${fuelEst} fuel if flown clean.`, 'info');
  } else {
    state.navTarget = null;
  }
  return best;
}

export function objectiveText(state) {
  const n = primaryScannedCount(state.world);
  if (n < 8) return `Survey the Vela Reach — ${n}/8 sites`;
  return 'All surveyed — return to Kestrel Gate';
}
