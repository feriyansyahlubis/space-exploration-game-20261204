// Station services: refuel, repair and the four ship upgrades. Docking is a
// decision too — every credit spent here is a credit not spent on fuel later,
// and every upgrade changes how far the next leg can reach.
import { distanceBetween } from './rng.js';

export const SHOP_ITEMS = [
  { id: 'fuel', name: 'Refuel 50', desc: 'Top up the tanks (+50 fuel)', cost: 25, key: '1' },
  { id: 'repair', name: 'Repair hull 50', desc: 'Patch plating (+50 hull)', cost: 30, key: '2' },
  { id: 'tank', name: 'Fuel Tank +50', desc: 'Bigger tanks, longer legs', cost: 60, key: '3', once: true, upgrade: 'tank' },
  { id: 'scanner', name: 'Scanner Mk II', desc: 'Scan farther and faster', cost: 80, key: '4', once: true, upgrade: 'scanner' },
  { id: 'engine', name: 'Ion Engine Tune', desc: 'Thrust burns 30% less fuel', cost: 90, key: '5', once: true, upgrade: 'engine' },
  { id: 'shield', name: 'Shield Array', desc: 'Absorbs impacts, recharges', cost: 70, key: '6', once: true, upgrade: 'shield' },
];

export function nearestStation(state) {
  const ship = state.ship;
  for (const s of state.world.stations) {
    if (distanceBetween(ship.x, ship.y, s.x, s.y) < s.size + 130) return s;
  }
  return null;
}

export function tryDock(state) {
  const ship = state.ship;
  // Grace after undocking: the docked berth sits inside dock range, so
  // without this a held E key re-docks the ship in the same breath.
  if (state.dockCooldown > 0) return false;
  const station = nearestStation(state);
  if (!station) return false;
  ship.dockedAt = station;
  ship.x = station.x;
  ship.y = station.y + station.size + 46;
  ship.vx = 0;
  ship.vy = 0;
  state.shopOpen = true;
  state.audioEvent = 'dock';
  state.addLog(`Docked at ${station.name}. Services available — fuel, repairs, upgrades.`, 'info');
  return true;
}

export function undock(state) {
  const ship = state.ship;
  if (!ship.dockedAt) return;
  state.addLog(`Departed ${ship.dockedAt.name}.`, 'info');
  ship.dockedAt = null;
  state.shopOpen = false;
  state.dockCooldown = 2.5;
}

export function buyItem(state, itemId) {
  const ship = state.ship;
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item || !ship.dockedAt) return false;
  if (item.once && ship.upgrades[item.upgrade] > 0) return false;
  if (ship.credits < item.cost) {
    state.addLog(`Cannot afford ${item.name} — need ${item.cost} cr.`, 'danger');
    return false;
  }
  ship.credits -= item.cost;
  if (item.id === 'fuel') ship.fuel = Math.min(ship.fuelMax, ship.fuel + 50);
  if (item.id === 'repair') ship.hull = Math.min(ship.hullMax, ship.hull + 50);
  if (item.upgrade === 'tank') {
    ship.upgrades.tank += 1;
    ship.fuelMax += 50;
    ship.fuel = ship.fuelMax;
  }
  if (item.upgrade === 'scanner') ship.upgrades.scanner += 1;
  if (item.upgrade === 'engine') ship.upgrades.engine += 1;
  if (item.upgrade === 'shield') {
    ship.upgrades.shield += 1;
    ship.shieldMax = 40;
    ship.shield = 40;
  }
  state.audioEvent = 'buy';
  state.addLog(`Purchased ${item.name} for ${item.cost} cr at ${ship.dockedAt.name}.`, 'info');
  return true;
}

export function rechargeShield(ship, dt) {
  if (ship.upgrades.shield > 0 && ship.shield < ship.shieldMax) {
    ship.shield = Math.min(ship.shieldMax, ship.shield + 2.5 * dt);
  }
}
