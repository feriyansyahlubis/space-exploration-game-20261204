// The survey ship ISV Lumen: Newtonian thrust and drift, fuel burn, hull and
// the upgrades a station can fit. No arcade snap-to: velocity persists, so
// every burn is a decision about fuel and time.
import { clampNumber } from './rng.js';

export const SHIP_THRUST = 240;
export const SHIP_MAX_SPEED = 300;

export function createShip() {
  return {
    // Spawn in open space east of the inner system: clear of Kestrel Gate's
    // dock range (the old spawn sat inside it, so holding E to scan Thren
    // docked the ship instead) and clear of the storm ring, a short hop
    // from the first survey site.
    x: 900,
    y: -260,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    thrusting: false,
    fuel: 100,
    fuelMax: 100,
    hull: 100,
    hullMax: 100,
    shield: 0,
    shieldMax: 0,
    credits: 40,
    ore: 0,
    ice: 0,
    bio: 0,
    relic: 0,
    data: 0,
    upgrades: { tank: 0, scanner: 0, engine: 0, shield: 0 },
    dockedAt: null,
    stranded: false,
  };
}

export function scannerRange(ship) {
  return 230 + ship.upgrades.scanner * 90;
}

export function scannerSpeed(ship) {
  return 1 + ship.upgrades.scanner * 0.8;
}

export function fuelBurnRate(ship) {
  return 6.5 * (1 - ship.upgrades.engine * 0.3);
}

export function applyThrust(ship, input, dt) {
  let ax = 0;
  let ay = 0;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  const mag = Math.sqrt(ax * ax + ay * ay);
  ship.thrusting = mag > 0 && ship.fuel > 0;
  if (!ship.thrusting) return;
  ax /= mag;
  ay /= mag;
  ship.vx += ax * SHIP_THRUST * dt;
  ship.vy += ay * SHIP_THRUST * dt;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.fuel = Math.max(0, ship.fuel - fuelBurnRate(ship) * dt);
  if (ship.fuel <= 0) ship.stranded = true;
}

export function updateShipDrift(ship, world, dt) {
  // Gentle pull of Vela Prime inside its gravity well.
  const dx = world.star.x - ship.x;
  const dy = world.star.y - ship.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > world.star.radius + 40 && d < 900) {
    const pull = 46 * (1 - d / 900);
    ship.vx += (dx / d) * pull * dt;
    ship.vy += (dy / d) * pull * dt;
  }
  if (ship.dockedAt) {
    ship.vx = 0;
    ship.vy = 0;
    return;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft drag so a cut engine still settles; drift stays visible.
  ship.vx *= Math.pow(0.995, dt * 60);
  ship.vy *= Math.pow(0.995, dt * 60);
  const half = 3150;
  ship.x = clampNumber(ship.x, -half, half);
  ship.y = clampNumber(ship.y, -half, half);
}

export function brakeShip(ship, dt) {
  const f = Math.pow(0.02, dt);
  ship.vx *= f;
  ship.vy *= f;
  if (Math.abs(ship.vx) < 2) ship.vx = 0;
  if (Math.abs(ship.vy) < 2) ship.vy = 0;
}

export function damageShip(ship, amount, log) {
  let left = amount;
  if (ship.shield > 0) {
    const absorbed = Math.min(ship.shield, left);
    ship.shield -= absorbed;
    left -= absorbed;
  }
  if (left > 0) {
    ship.hull = Math.max(0, ship.hull - left);
    if (log) log(`Hull hit —${Math.round(left)} integrity`, 'danger');
  } else if (log) {
    log('Shield absorbed the impact', 'info');
  }
}

export function shipSpeed(ship) {
  return Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
}
