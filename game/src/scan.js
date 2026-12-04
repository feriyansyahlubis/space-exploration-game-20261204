// Scanning: hold E inside scanner range and the survey beam answers. A
// finished scan logs a discovery, pays credits and cargo, and may reveal a
// hidden site — every discovery changes what is worth flying to next.
import { distanceBetween } from './rng.js';
import { scannerRange, scannerSpeed } from './ship.js';
import { allSites } from './world.js';

export function nearestScannableSite(state) {
  const ship = state.ship;
  const range = scannerRange(ship);
  let best = null;
  let bestD = Infinity;
  for (const site of allSites(state.world)) {
    if (site.scanned) continue;
    const d = distanceBetween(ship.x, ship.y, site.x, site.y) - site.size;
    if (d < range && d < bestD) {
      best = site;
      bestD = d;
    }
  }
  return best;
}

export function updateScanning(state, dt) {
  const ship = state.ship;
  const site = nearestScannableSite(state);
  state.scanTarget = site;
  if (!site) {
    state.scanProgress = 0;
    return;
  }
  if (state.input.scanHeld && !ship.dockedAt) {
    const before = state.scanProgress;
    state.scanProgress += (dt / 4.5) * scannerSpeed(ship);
    if (Math.floor(state.scanProgress * 10) !== Math.floor(before * 10)) {
      state.audioTick = true;
    }
    if (state.scanProgress >= 1) {
      completeScan(state, site);
      state.scanProgress = 0;
    }
  } else {
    state.scanProgress = Math.max(0, state.scanProgress - dt * 0.25);
  }
}

export function completeScan(state, site) {
  const ship = state.ship;
  site.scanned = true;
  site.scanProgress = 1;
  const credits = 25 + site.amount * 8;
  ship.credits += credits;
  ship[site.resource] += site.amount;
  ship.data += 1;
  state.audioEvent = 'discovery';
  state.discoveries += 1;
  state.lastDiscovery = site;
  // Expanding burst at the site so the discovery visibly lands in the world.
  state.discoveryFx = { x: site.x, y: site.y, at: state.time, size: site.size, color: site.glow };
  state.banner = {
    title: `DISCOVERY — ${site.name.toUpperCase()}`,
    sub: `${site.yieldText}  •  +${credits} cr  •  +${site.amount} ${site.resource.toUpperCase()}`,
    until: state.time + 4.5,
  };
  state.addLog(`Surveyed ${site.name}: ${site.yieldText}. +${credits} cr, +${site.amount} ${site.resource}.`, 'discovery');
  if (site.lead) {
    const hidden = state.world.hidden.find((h) => h.id === site.lead);
    if (hidden && !hidden.revealed) {
      hidden.revealed = true;
      state.addLog(`New lead! Long-range sensors found ${hidden.name} — a ${hidden.kind} worth reaching.`, 'lead');
      state.banner.sub += `  •  NEW LEAD: ${hidden.name}`;
    }
  }
  if (site.kind === 'anomaly') {
    state.addLog('The Hollow answered the scan with a signal in our own code. Command wants it decoded.', 'lead');
  }
}
