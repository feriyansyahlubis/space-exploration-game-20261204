// Rendering: the starfield, Vela Prime, planets with their own look, stations,
// asteroids, the ISV Lumen and every overlay screen — all drawn in code, no
// image files. The camera follows the ship across the 6400-unit chart.
import { drawTopBar, drawObjective, drawDiscoveryLog, drawMinimap, drawScanMeter, drawBanner, drawHints, drawShop, drawNavReadout } from './hud.js';
import { allSites, WORLD_HALF } from './world.js';
import { scannerRange, shipSpeed } from './ship.js';
import { distanceBetween, mulberry32, rangeRandom } from './rng.js';

// Deterministic screen-space starfield: fixed positions from a seeded RNG,
// drawn in screen space with parallax so every frame reads as a dense sky
// even where the world starfield is sparse. Positions are fractions of the
// canvas so the layer works at any viewport size; twinkle is a function of
// mission time, so a frozen screenshot state always renders the same frame.
const SCREEN_STARS = (() => {
  const rng = mulberry32(20261204);
  const stars = [];
  for (let i = 0; i < 220; i++) {
    const layer = i % 3;
    stars.push({
      fx: rng(),
      fy: rng(),
      // Bigger and brighter than v2 so the sky reads at thumbnail scale:
      // most stars 2-3 px, a third of them warm/blue tinted.
      size: layer === 0 ? rangeRandom(rng, 2.2, 3.4) : layer === 1 ? rangeRandom(rng, 1.6, 2.6) : rangeRandom(rng, 1.0, 1.8),
      parallax: [0.12, 0.28, 0.5][layer],
      twinkle: rangeRandom(rng, 0, Math.PI * 2),
      tint: rng() < 0.16 ? '#ffd9a0' : rng() < 0.3 ? '#a8c8ff' : '#ffffff',
    });
  }
  return stars;
})();

// Faint colour fields in screen space so the sky never reads as flat black.
const SCREEN_NEBULAE = [
  { fx: 0.16, fy: 0.2, radius: 520, color: '#1e6a6a' },
  { fx: 0.86, fy: 0.78, radius: 560, color: '#5e2a6e' },
  { fx: 0.72, fy: 0.14, radius: 420, color: '#6e4a1e' },
];

export function cameraFor(state, W, H) {
  const x = Math.max(-WORLD_HALF, Math.min(WORLD_HALF - W, state.ship.x - W / 2));
  const y = Math.max(-WORLD_HALF, Math.min(WORLD_HALF - H, state.ship.y - H / 2));
  return { x, y };
}

function drawBackground(ctx, state, cam, W, H) {
  // Vertical gradient base so the sky is never flat black.
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#0a1024');
  base.addColorStop(0.55, '#060a18');
  base.addColorStop(1, '#04060f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  // Screen-space nebula wash: faint colour fields so the sky never reads black.
  for (const n of SCREEN_NEBULAE) {
    const nx = n.fx * W;
    const ny = n.fy * H;
    const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.radius);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(1, n.color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(nx - n.radius, ny - n.radius, n.radius * 2, n.radius * 2);
  }
  // Screen-space parallax starfield, wrapped so it tiles with the camera.
  for (const s of SCREEN_STARS) {
    const ox = (((s.fx * W - cam.x * s.parallax) % W) + W) % W;
    const oy = (((s.fy * H - cam.y * s.parallax) % H) + H) % H;
    const a = 0.5 + 0.5 * Math.sin(state.time * 1.5 + s.twinkle);
    ctx.globalAlpha = 0.6 + 0.4 * a;
    ctx.fillStyle = s.tint;
    ctx.fillRect(ox, oy, s.size, s.size);
  }
  ctx.globalAlpha = 1;
  for (const n of state.world.nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.radius || sx > W + n.radius || sy < -n.radius || sy > H + n.radius) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.radius);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(1, n.color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.radius, sy - n.radius, n.radius * 2, n.radius * 2);
  }
  for (const s of state.world.stars) {
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    if (sx < 0 || sx > W || sy < 0 || sy > H) continue;
    const a = 0.5 + 0.5 * Math.sin(state.time * 1.5 + s.twinkle);
    ctx.globalAlpha = 0.35 + 0.65 * a;
    ctx.fillStyle = s.tint;
    ctx.fillRect(sx, sy, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawStar(ctx, state, cam) {
  const star = state.world.star;
  const sx = star.x - cam.x;
  const sy = star.y - cam.y;
  // Corona: warm glow with a steep falloff so it never reads as a flat disc.
  const g = ctx.createRadialGradient(sx, sy, star.radius * 0.5, sx, sy, star.radius * 2.2);
  g.addColorStop(0, 'rgba(255, 210, 110, 0.4)');
  g.addColorStop(0.35, 'rgba(255, 150, 60, 0.14)');
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(sx - star.radius * 2.2, sy - star.radius * 2.2, star.radius * 4.4, star.radius * 4.4);
  // Corona rays: long thin spikes, fixed angles so a frozen frame is stable.
  ctx.fillStyle = 'rgba(255, 205, 110, 0.28)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    const len = star.radius * (1.9 + 0.55 * Math.sin(i * 2.7));
    const wdt = star.radius * 0.045;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const px = -dy * wdt;
    const py = dx * wdt;
    ctx.beginPath();
    ctx.moveTo(sx + dx * star.radius * 0.9 + px, sy + dy * star.radius * 0.9 + py);
    ctx.lineTo(sx + dx * len, sy + dy * len);
    ctx.lineTo(sx + dx * star.radius * 0.9 - px, sy + dy * star.radius * 0.9 - py);
    ctx.closePath();
    ctx.fill();
  }
  // Solar storm ring.
  ctx.strokeStyle = `rgba(255, 110, 60, ${0.25 + 0.12 * Math.sin(state.time * 2)})`;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(sx, sy, (state.world.stormInner + state.world.stormOuter) / 2, 0, Math.PI * 2);
  ctx.stroke();
  // Body: radial gradient (hot core to orange limb) instead of flat discs.
  const body = ctx.createRadialGradient(sx - star.radius * 0.25, sy - star.radius * 0.25, star.radius * 0.1, sx, sy, star.radius);
  body.addColorStop(0, '#fffbe8');
  body.addColorStop(0.55, '#ffd27a');
  body.addColorStop(0.85, '#ff9a3c');
  body.addColorStop(1, '#e86a1e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, star.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fa8c8';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VELA PRIME — storm ring: scanner fails, hull burns', sx, sy + star.radius + 18);
  ctx.textAlign = 'left';
}

function drawPlanet(ctx, site, cam, state) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  const r = site.size;
  // Atmosphere halo so the planet reads bigger and warmer against the dark.
  const halo = ctx.createRadialGradient(sx, sy, r * 0.9, sx, sy, r * 1.9);
  halo.addColorStop(0, site.glow + '30');
  halo.addColorStop(1, site.glow + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - r * 1.9, sy - r * 1.9, r * 3.8, r * 3.8);
  const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r * 1.15);
  g.addColorStop(0, site.glow);
  g.addColorStop(0.55, site.color);
  g.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks per kind: bands, clouds, craters, cracks — a place, not a disc.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (site.kind === 'gas giant') {
    ctx.fillRect(sx - r * 0.9, sy - r * 0.55, r * 1.8, r * 0.13);
    ctx.fillRect(sx - r * 0.9, sy - r * 0.25, r * 1.8, r * 0.16);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(sx - r * 0.9, sy - r * 0.02, r * 1.8, r * 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(sx - r * 0.9, sy + r * 0.3, r * 1.8, r * 0.12);
    ctx.fillRect(sx - r * 0.9, sy + r * 0.58, r * 1.8, r * 0.09);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.1, r * 0.28, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'ocean') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.25, sy + r * 0.45, r * 0.42, r * 0.24, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.2, sy - r * 0.3, r * 0.5, r * 0.16, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.35, r * 0.4, r * 0.14, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.35, sy + r * 0.15, r * 0.32, r * 0.1, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'anomaly') {
    ctx.strokeStyle = site.glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.55, state.time, state.time + 4.2);
    ctx.stroke();
  } else {
    // Craters with a lit rim, plus kind-specific cracks.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35 + 0.5;
      const cx = sx + Math.cos(a) * r * 0.45;
      const cy = sy + Math.sin(a) * r * 0.4;
      const cr = r * (0.1 + (i % 3) * 0.03);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
    }
    if (site.kind === 'ice world') {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.7, sy - r * 0.1);
      ctx.lineTo(sx - r * 0.1, sy + r * 0.2);
      ctx.lineTo(sx + r * 0.4, sy - r * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.2, sy - r * 0.6);
      ctx.lineTo(sx + r * 0.1, sy - r * 0.2);
      ctx.stroke();
    } else if (site.kind === 'volcanic') {
      ctx.strokeStyle = 'rgba(255,120,40,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.5, sy + r * 0.3);
      ctx.lineTo(sx, sy + r * 0.05);
      ctx.lineTo(sx + r * 0.45, sy + r * 0.35);
      ctx.stroke();
    }
  }
  // Terminator: soft shadow on the lower-right side so the sphere reads round.
  const shade = ctx.createRadialGradient(sx + r * 0.55, sy + r * 0.55, r * 0.2, sx + r * 0.3, sy + r * 0.3, r * 1.5);
  shade.addColorStop(0, 'rgba(0,0,0,0.34)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Bright atmosphere rim on the lit (upper-left) limb.
  ctx.strokeStyle = site.glow;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 2, Math.PI * 0.9, Math.PI * 1.6);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (site.kind === 'gas giant') {
    ctx.strokeStyle = 'rgba(240,208,138,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.45, r * 0.32, -0.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Scan-range ring while this is the active target.
  if (state.scanTarget === site) {
    ctx.strokeStyle = `rgba(95,216,255,${0.5 + 0.3 * Math.sin(state.time * 5)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, scannerRange(state.ship) + r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Label.
  ctx.fillStyle = site.scanned ? '#7ae8a8' : '#dceaff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${site.scanned ? '✓ ' : ''}${site.name}`, sx, sy - r - 10);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '11px monospace';
  ctx.fillText(site.kind, sx, sy + r + 16);
  ctx.textAlign = 'left';
  if (state.scanTarget === site && state.scanProgress > 0) {
    ctx.strokeStyle = '#5fd8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 8, -Math.PI / 2, -Math.PI / 2 + state.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawStation(ctx, station, cam, state) {
  const sx = station.x - cam.x;
  const sy = station.y - cam.y;
  ctx.strokeStyle = '#c8d8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, station.size, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1a2c48';
  ctx.fill();
  ctx.fillStyle = '#5fd8ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8fa8c8';
  ctx.beginPath();
  ctx.moveTo(sx - station.size, sy);
  ctx.lineTo(sx + station.size, sy);
  ctx.moveTo(sx, sy - station.size);
  ctx.lineTo(sx, sy + station.size);
  ctx.stroke();
  ctx.fillStyle = '#dceaff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(station.name + (station.home ? '  ★ HOME' : ''), sx, sy - station.size - 10);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '10px monospace';
  ctx.fillText('station — dock with E', sx, sy + station.size + 16);
  ctx.textAlign = 'left';
  if (state.ship.dockedAt === station) {
    ctx.strokeStyle = `rgba(95,216,255,${0.5 + 0.3 * Math.sin(state.time * 5)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, station.size + 10, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawAsteroids(ctx, state, cam, W, H) {
  for (const a of state.world.asteroids) {
    const sx = a.x - cam.x;
    const sy = a.y - cam.y;
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.rot);
    ctx.fillStyle = a.rich ? '#7a6a4a' : '#5a5a68';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const rr = a.radius * (0.75 + ((i * 37) % 10) / 40);
      const px = Math.cos(ang) * rr;
      const py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.stroke();
    if (a.rich) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(-2, -2, 4, 4);
    }
    ctx.restore();
  }
}

function drawShip(ctx, state, cam) {
  const ship = state.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  // Bright glow so the ship reads against dark space even at thumbnail size.
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 62);
  glow.addColorStop(0, 'rgba(160, 220, 255, 0.42)');
  glow.addColorStop(1, 'rgba(160, 220, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 62, sy - 62, 124, 124);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  // shotScale is set only by screenshot presets (title/discovery/end staging)
  // so the ship reads at thumbnail size; the live game always uses 1.
  const sc = 1.45 * (ship.shotScale || 1);
  ctx.scale(sc, sc);
  if (ship.thrusting) {
    // Flame flicker is a function of mission time, never Math.random, so a
    // frozen screenshot state always renders the same frame.
    const fl = 26 + 12 * (0.5 + 0.5 * Math.sin(state.time * 27 + 1.3));
    const g = ctx.createLinearGradient(0, 14, 0, 14 + fl);
    g.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    g.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + fl);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
  }
  // Distinctive dart silhouette: swept wings, twin pods, lit cockpit.
  ctx.fillStyle = '#e8eef8';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(5, -6);
  ctx.lineTo(16, 8);
  ctx.lineTo(9, 10);
  ctx.lineTo(4, 12);
  ctx.lineTo(-4, 12);
  ctx.lineTo(-9, 10);
  ctx.lineTo(-16, 8);
  ctx.lineTo(-5, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#2a4a7a';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(4, -4);
  ctx.lineTo(-4, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5fd8ff';
  ctx.beginPath();
  ctx.arc(0, -8, 2.6, 0, Math.PI * 2);
  ctx.fill();
  if (ship.shield > 0) {
    ctx.strokeStyle = `rgba(138, 125, 255, ${0.35 + 0.2 * Math.sin(state.time * 3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Speed + drift readout under the ship.
  ctx.fillStyle = '#c8dcf8';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(shipSpeed(ship))} u/s`, sx, sy + 42);
  ctx.textAlign = 'left';
}

function drawDiscoveryFx(ctx, state, cam) {
  const fx = state.discoveryFx;
  if (!fx) return;
  const p = (state.time - fx.at) / 1.4;
  if (p < 0 || p > 1) return;
  const sx = fx.x - cam.x;
  const sy = fx.y - cam.y;
  const fade = 1 - p;
  // Soft flash over the site, then an expanding ring with sparks.
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fx.size * 2.4);
  g.addColorStop(0, fx.color + Math.round(fade * 110).toString(16).padStart(2, '0'));
  g.addColorStop(1, fx.color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(sx - fx.size * 2.4, sy - fx.size * 2.4, fx.size * 4.8, fx.size * 4.8);
  ctx.strokeStyle = `rgba(255,255,255,${(0.9 * fade).toFixed(3)})`;
  ctx.lineWidth = 1 + 3 * fade;
  ctx.beginPath();
  ctx.arc(sx, sy, fx.size + p * 200, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = fx.color;
  ctx.globalAlpha = 0.8 * fade;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const r0 = fx.size + 6 + p * 90;
    const r1 = r0 + 26 + p * 60;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * r0, sy + Math.sin(a) * r0);
    ctx.lineTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawNavLine(ctx, state, cam, W, H) {
  if (!state.navTarget) return;
  const ship = state.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  const tx = state.navTarget.x - cam.x;
  const ty = state.navTarget.y - cam.y;
  ctx.strokeStyle = 'rgba(95,216,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  // Scan beam while scanning.
  if (state.scanTarget && state.scanProgress > 0) {
    const px = state.scanTarget.x - cam.x;
    const py = state.scanTarget.y - cam.y;
    const g = ctx.createLinearGradient(sx, sy, px, py);
    g.addColorStop(0, 'rgba(95,216,255,0.7)');
    g.addColorStop(1, 'rgba(95,216,255,0.05)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
  }
}

function overlayPanel(ctx, W, H, title, lines, accent, opts = {}) {
  ctx.fillStyle = `rgba(3, 6, 14, ${opts.dim ?? 0.72})`;
  ctx.fillRect(0, 0, W, H);
  const w = 640;
  const h = 120 + lines.length * 26;
  const x = (W - w) / 2;
  const y = opts.y ?? (H - h) / 2;
  ctx.fillStyle = 'rgba(8, 16, 32, 0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, y + 48);
  ctx.fillStyle = '#dceaff';
  ctx.font = opts.lineFont || '13px monospace';
  let ly = y + (opts.lineTop ?? 84);
  for (const line of lines) {
    ctx.fillText(line, W / 2, ly);
    ly += 26;
  }
  ctx.textAlign = 'left';
}

export function renderTitle(ctx, state, W, H) {
  // Frame the star left of the panel and keep Thren fully in frame at right.
  const cam = { x: -W / 2 + 150, y: -H / 2 + 10 };
  drawBackground(ctx, state, cam, W, H);
  drawStar(ctx, state, cam);
  for (const site of state.world.planets.slice(0, 4)) {
    const px = site.x - cam.x;
    const py = site.y - cam.y;
    if (px > -120 && px < W + 120 && py > -120 && py < H + 120) {
      drawPlanet(ctx, { ...site, x: site.x, y: site.y }, cam, state);
    }
  }
  // Stage the ISV Lumen and Kestrel Gate around the panel so the title frame
  // reads as gameplay, not a menu over black. (Render-only: ship state is
  // restored immediately after drawing.)
  const home = state.world.stations.find((s) => s.home) || state.world.stations[0];
  if (home) drawStation(ctx, home, cam, state);
  const _ship = state.ship;
  state.ship = { ..._ship, x: 560, y: 170, angle: -2.85, thrusting: true };
  drawShip(ctx, state, cam);
  state.ship = _ship;
  // Light dim only, so the star, planets and ship stay visible around the panel.
  ctx.fillStyle = 'rgba(3, 6, 14, 0.3)';
  ctx.fillRect(0, 0, W, H);
  // Narrower, semi-transparent panel: the game shows through around it.
  ctx.fillStyle = 'rgba(4, 9, 20, 0.82)';
  ctx.fillRect(360, 130, 560, 340);
  ctx.strokeStyle = 'rgba(95, 216, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(360.5, 130.5, 560, 340);
  ctx.fillStyle = '#5fd8ff';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('LUMEN DRIFT', W / 2, 178);
  ctx.fillStyle = '#dceaff';
  ctx.font = '16px monospace';
  ctx.fillText('A deep-space survey of the Vela Reach', W / 2, 210);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '13px monospace';
  ctx.fillText('Survey all 8 primary sites. Mind your fuel, mind the clock,', W / 2, 250);
  ctx.fillText('mind the storm — then bring the data home to Kestrel Gate.', W / 2, 272);
  ctx.fillStyle = '#5fd88a';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('8 primary sites  •  3 hidden sites  •  2 stations  •  4 upgrades', W / 2, 306);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('▶  PRESS ENTER OR CLICK TO LAUNCH', W / 2, 352);
  ctx.fillStyle = '#8fa8c8';
  ctx.font = '12px monospace';
  ctx.fillText('WASD / arrows — thrust    SPACE — brake    E — scan / dock    CLICK — plot course', W / 2, 392);
  ctx.fillText('P — pause    M — mute    R — restart', W / 2, 414);
  ctx.fillStyle = '#5fd88a';
  ctx.font = '12px monospace';
  ctx.fillText('Fuel, time and route are the puzzle. The far dark pays best.', W / 2, 448);
  ctx.textAlign = 'left';
}

export function renderPaused(ctx, state, W, H) {
  overlayPanel(ctx, W, H, 'PAUSED', [
    'The survey waits. The clock does not — well, right now it does.',
    '',
    'P or click to resume    •    R to restart the mission    •    M to mute',
  ], '#5fd8ff');
}

export function renderEnd(ctx, state, W, H) {
  const s = state.endStats;
  const won = state.mode === 'complete';
  // Bottom banner with ONE big-number line only: at thumbnail scale only the
  // heading and big numbers survive, small text always collapses to a smudge.
  // The docked ship, station and system stay visible above the banner.
  const lines = [
    `SCORE  ${s.score}    •    ${s.surveyed}/8 SITES    •    ${s.credits} cr`,
  ];
  overlayPanel(ctx, W, H, won ? 'MISSION COMPLETE' : 'MISSION LOST', lines, won ? '#5fd88a' : '#ff6a5e', { dim: 0.3, y: H - 120 - lines.length * 26 - 12, lineFont: 'bold 22px monospace', lineTop: 96 });
}

export function renderGame(ctx, state, W, H) {
  const cam = cameraFor(state, W, H);
  drawBackground(ctx, state, cam, W, H);
  drawStar(ctx, state, cam);
  drawAsteroids(ctx, state, cam, W, H);
  for (const site of allSites(state.world)) drawPlanet(ctx, site, cam, state);
  for (const station of state.world.stations) drawStation(ctx, station, cam, state);
  drawNavLine(ctx, state, cam, W, H);
  drawDiscoveryFx(ctx, state, cam);
  drawShip(ctx, state, cam);
  drawNavReadout(ctx, state, cam, W);
  drawTopBar(ctx, state, W);
  drawObjective(ctx, state);
  drawDiscoveryLog(ctx, state, W);
  drawMinimap(ctx, state, W, H);
  drawScanMeter(ctx, state, W, H);
  drawBanner(ctx, state, W);
  drawHints(ctx, state, W, H);
  drawShop(ctx, state, W, H);
  if (state.mode === 'paused') renderPaused(ctx, state, W, H);
  if (state.mode === 'gameover' || state.mode === 'complete') renderEnd(ctx, state, W, H);
}
