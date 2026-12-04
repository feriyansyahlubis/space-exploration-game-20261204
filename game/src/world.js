// The Vela Reach star system: the star, its planets, stations, asteroid belt,
// storm ring and the hidden sites that discoveries reveal. Positions are fixed
// by the seed; planets drift slowly along their orbits for a living map.
import { mulberry32, rangeRandom } from './rng.js';

export const WORLD_SIZE = 6400;
export const WORLD_HALF = WORLD_SIZE / 2;

const PRIMARY_SITES = [
  { id: 'thren', name: 'Thren', kind: 'rocky', orbit: 620, size: 46, color: '#c98a4b', glow: '#e8b06a', yieldText: 'Ferric ore veins', resource: 'ore', amount: 3, lead: 'crystal-field' },
  { id: 'kaveth', name: 'Kaveth', kind: 'volcanic', orbit: 940, size: 40, color: '#d84a2a', glow: '#ff7a3c', yieldText: 'Magma-forged alloys', resource: 'ore', amount: 4, lead: null },
  { id: 'ilyra', name: 'Ilyra', kind: 'ocean', orbit: 1330, size: 58, color: '#2f7fc9', glow: '#5fb2ff', yieldText: 'Plankton bloom samples', resource: 'bio', amount: 3, lead: 'bloom-reef' },
  { id: 'solmar', name: 'Solmar', kind: 'gas giant', orbit: 1780, size: 96, color: '#d8b06a', glow: '#f0d08a', yieldText: 'Helium-3 scoops', resource: 'ice', amount: 4, lead: null },
  { id: 'nyx', name: 'Nyx', kind: 'ice world', orbit: 2250, size: 50, color: '#a8d8e8', glow: '#d8f0ff', yieldText: 'Ancient glacier cores', resource: 'ice', amount: 3, lead: 'old-relay' },
  { id: 'voss', name: 'Voss', kind: 'desert', orbit: 2620, size: 54, color: '#d8c08a', glow: '#f0e0a8', yieldText: 'Buried relic vault', resource: 'relic', amount: 2, lead: null },
  { id: 'hollow', name: 'The Hollow', kind: 'anomaly', orbit: 2980, size: 44, color: '#8a5fd8', glow: '#b78aff', yieldText: 'Signal that answers back', resource: 'relic', amount: 3, lead: 'crystal-field' },
  { id: 'derelict', name: 'Astraeus Derelict', kind: 'derelict', orbit: 1520, size: 34, color: '#8a94a8', glow: '#c8d0e0', yieldText: 'Pre-Collapse flight recorder', resource: 'relic', amount: 2, lead: 'old-relay' },
];

const HIDDEN_SITES = [
  { id: 'crystal-field', name: 'Crystal Field', kind: 'crystal field', orbit: 2050, size: 30, color: '#5fe8c8', glow: '#8affdd', yieldText: 'Resonant crystal shards', resource: 'ore', amount: 5, lead: null, hidden: true },
  { id: 'bloom-reef', name: 'Bloom Reef', kind: 'bio reef', orbit: 1170, size: 30, color: '#7ae87a', glow: '#a8ff9a', yieldText: 'Living reef spores', resource: 'bio', amount: 5, lead: null, hidden: true },
  { id: 'old-relay', name: 'Old Relay', kind: 'relay', orbit: 2830, size: 26, color: '#e8d85f', glow: '#fff08a', yieldText: 'Century-old data cache', resource: 'relic', amount: 4, lead: null, hidden: true },
];

export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const planets = PRIMARY_SITES.map((site, i) => ({
    ...site,
    angle: (i / PRIMARY_SITES.length) * Math.PI * 2 + rangeRandom(rng, -0.3, 0.3),
    orbitSpeed: rangeRandom(rng, 0.004, 0.009) * (rng() > 0.5 ? 1 : -1),
    scanned: false,
    revealed: true,
    scanProgress: 0,
    x: 0,
    y: 0,
  }));
  const hidden = HIDDEN_SITES.map((site, i) => ({
    ...site,
    angle: (i / HIDDEN_SITES.length) * Math.PI * 2 + 1.1,
    orbitSpeed: rangeRandom(rng, 0.003, 0.006),
    scanned: false,
    revealed: false,
    scanProgress: 0,
    x: 0,
    y: 0,
  }));

  const asteroids = [];
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2;
    const r = rangeRandom(rng, 1900, 2150);
    asteroids.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      vx: rangeRandom(rng, -14, 14),
      vy: rangeRandom(rng, -14, 14),
      radius: rangeRandom(rng, 7, 22),
      spin: rangeRandom(rng, -0.6, 0.6),
      rot: rng() * Math.PI * 2,
      rich: rng() < 0.25,
    });
  }

  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({
      x: rangeRandom(rng, -WORLD_HALF, WORLD_HALF),
      y: rangeRandom(rng, -WORLD_HALF, WORLD_HALF),
      size: rangeRandom(rng, 0.6, 2.2),
      twinkle: rangeRandom(rng, 0, Math.PI * 2),
      tint: rng() < 0.12 ? '#ffd9a0' : rng() < 0.2 ? '#a8c8ff' : '#ffffff',
    });
  }

  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rangeRandom(rng, -WORLD_HALF, WORLD_HALF),
      y: rangeRandom(rng, -WORLD_HALF, WORLD_HALF),
      radius: rangeRandom(rng, 500, 1100),
      color: ['#243a6b', '#4b2a5e', '#1e4a4a', '#5e2a3a'][i % 4],
    });
  }

  return {
    seed,
    star: { x: 0, y: 0, radius: 190, name: 'Vela Prime' },
    planets,
    hidden,
    stations: [
      { id: 'kestrel', name: 'Kestrel Gate', kind: 'station', x: 430, y: -260, size: 30, home: true },
      { id: 'pell', name: 'Pell Outpost', kind: 'station', x: -1980, y: 1560, size: 26, home: false },
    ],
    asteroids,
    stars,
    nebulae,
    stormInner: 420,
    stormOuter: 780,
    beltInner: 1900,
    beltOuter: 2150,
  };
}

export function planetPosition(planet) {
  return {
    x: Math.cos(planet.angle) * planet.orbit,
    y: Math.sin(planet.angle) * planet.orbit,
  };
}

export function updateWorld(world, dt) {
  for (const p of [...world.planets, ...world.hidden]) {
    p.angle += p.orbitSpeed * dt;
    const pos = planetPosition(p);
    p.x = pos.x;
    p.y = pos.y;
  }
  for (const a of world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    const d = Math.sqrt(a.x * a.x + a.y * a.y);
    if (d > world.beltOuter + 260 || d < world.beltInner - 260) {
      a.vx = -a.vx;
      a.vy = -a.vy;
      a.x += a.vx * dt * 2;
      a.y += a.vy * dt * 2;
    }
  }
}

export function allSites(world) {
  return [...world.planets, ...world.hidden.filter((h) => h.revealed)];
}

export function primaryScannedCount(world) {
  return world.planets.filter((p) => p.scanned).length;
}
