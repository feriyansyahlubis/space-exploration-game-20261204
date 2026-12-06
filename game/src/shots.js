// Deterministic screenshot presets: `?shot=cover|title|discovery|end` puts the
// game into a fixed, rich state and freezes it, so the four screenshots are
// reproducible renders of the game's own code — never edited or composited.
import { primaryScannedCount } from './world.js';
import { completeScan } from './scan.js';

function seedLog(state, entries) {
  for (const [text, kind] of entries) state.addLog(text, kind);
}

function markScanned(state, ids) {
  for (const id of ids) {
    const site = state.world.planets.find((p) => p.id === id);
    if (site && !site.scanned) completeScan(state, site);
  }
  state.banner = null;
}

function placeShipNear(state, siteId, dx, dy) {
  const site = state.world.planets.find((p) => p.id === siteId)
    || state.world.hidden.find((h) => h.id === siteId);
  if (!site) return null;
  state.ship.x = site.x + dx;
  state.ship.y = site.y + dy;
  state.ship.vx = 60;
  state.ship.vy = -30;
  state.ship.angle = Math.atan2(-30, 60);
  state.ship.thrusting = true;
  return site;
}

export function applyShotPreset(state, shot) {
  const ship = state.ship;
  state.shotMode = shot;
  if (shot === 'title') {
    // Shot 2 is a gameplay frame, not the title screen: the ISV Lumen on
    // final approach to Kestrel Gate, thrusting, with the station, the star
    // and the HUD + log all in frame. The live title screen is unchanged.
    state.mode = 'playing';
    state.time = 3.2;
    state.clock = 438;
    markScanned(state, ['thren', 'kaveth', 'ilyra']);
    ship.fuel = 80;
    ship.hull = 92;
    ship.credits = 120;
    ship.ore = 2;
    ship.ice = 1;
    ship.bio = 1;
    ship.relic = 0;
    ship.data = 3;
    const home = state.world.stations.find((s) => s.home);
    ship.x = home.x - 170;
    ship.y = home.y + 130;
    ship.vx = 65;
    ship.vy = -12;
    ship.angle = Math.atan2(-130, 170);
    ship.thrusting = true;
    ship.shotScale = 2;
    state.navTarget = home;
    seedLog(state, [
      ['Launched from Kestrel Gate.', 'info'],
      ['Surveyed Solmar: Helium-3 scoops. +57 cr, +4 ice.', 'good'],
      ['New lead! Long-range sensors found Crystal Field — a crystal field worth reaching.', 'lead'],
    ]);
    return;
  }
  if (shot === 'cover') {
    state.mode = 'playing';
    state.time = 42;
    state.clock = 498;
    markScanned(state, ['thren', 'kaveth', 'ilyra', 'solmar']);
    ship.fuel = 62;
    ship.hull = 84;
    ship.credits = 214;
    ship.ore = 7;
    ship.ice = 4;
    ship.bio = 3;
    ship.relic = 2;
    const site = placeShipNear(state, 'solmar', -210, -110);
    state.navTarget = state.world.planets.find((p) => p.id === 'solmar');
    state.scanTarget = site;
    state.scanProgress = 0.97;
    // Scan surge bursting around the target as the beam locks on.
    state.discoveryFx = { x: site.x, y: site.y, at: state.time - 0.55, size: site.size, color: '#f0d08a' };
    state.banner = {
      title: 'DISCOVERY — SOLMAR',
      sub: 'Helium-3 scoops  •  +57 cr  •  +4 ICE',
      until: state.time + 4.5,
    };
    seedLog(state, [
      ['Helium-3 scoops secured at Solmar — 4 ICE in the hold.', 'info'],
    ]);
    return;
  }
  if (shot === 'discovery') {
    state.mode = 'playing';
    state.time = 96;
    state.clock = 444;
    markScanned(state, ['thren', 'kaveth', 'ilyra', 'solmar', 'nyx', 'voss']);
    ship.fuel = 48;
    ship.hull = 91;
    ship.credits = 318;
    ship.ore = 9;
    ship.ice = 6;
    ship.bio = 5;
    ship.relic = 5;
    const hollow = state.world.planets.find((p) => p.id === 'hollow');
    hollow.revealed = true;
    const crystal = state.world.hidden.find((h) => h.id === 'crystal-field');
    if (crystal) crystal.revealed = true;
    // Lead marker: plot a course to the newly revealed Crystal Field, so the
    // frame points at the next destination instead of leaving the lead as text.
    state.navTarget = crystal;
    const site = placeShipNear(state, 'hollow', -90, 40);
    // Bigger ship, right against the anomaly: at thumbnail scale the frame
    // must read as "ship AT the anomaly", not "dot near a ball".
    ship.shotScale = 1.8;
    state.scanTarget = site;
    state.scanProgress = 0.97;
    // The discovery burst, frozen mid-expansion around The Hollow.
    state.discoveryFx = { x: site.x, y: site.y, at: state.time - 0.4, size: site.size, color: '#b78aff' };
    state.banner = {
      title: 'DISCOVERY — THE HOLLOW',
      sub: 'Signal that answers back  •  +49 cr  •  +3 RELIC  •  NEW LEAD: Crystal Field',
      until: state.time + 4.5,
    };
    seedLog(state, [
      ['Long-range scan: The Hollow is broadcasting on a loop. Something out there is listening.', 'lead'],
    ]);
    return;
  }
  if (shot === 'end') {
    state.mode = 'complete';
    state.time = 383;
    state.clock = 60 * 2 + 37;
    markScanned(state, ['thren', 'kaveth', 'ilyra', 'solmar', 'nyx', 'voss', 'hollow', 'derelict']);
    ship.fuel = 18;
    ship.hull = 76;
    ship.credits = 486;
    ship.ore = 12;
    ship.ice = 10;
    ship.bio = 8;
    ship.relic = 9;
    const station = state.world.stations[0];
    ship.dockedAt = station;
    ship.x = station.x;
    ship.y = station.y + station.size + 46;
    ship.vx = 0;
    ship.vy = 0;
    // Bigger docked ship so it reads at thumbnail scale under the station.
    ship.shotScale = 2;
    state.endReason = 'All 8 primary sites surveyed. The data is home — the Vela Reach is charted.';
    const cargo = ship.ore + ship.ice + ship.bio + ship.relic;
    state.endStats = {
      won: true,
      score: 8 * 100 + ship.credits + 157 * 2 + cargo * 5 + ship.relic * 12,
      surveyed: 8,
      discoveries: 8,
      credits: ship.credits,
      timeLeft: 157,
      cargo,
    };
    seedLog(state, [
      ['Docked at Kestrel Gate. Services available — fuel, repairs, upgrades.', 'info'],
    ]);
    return;
  }
  state.mode = 'title';
}
