// HUD: the top instrument bar, objective tracker, discovery log, minimap,
// scan meter, station shop and discovery banner — all drawn on the canvas so
// every screenshot carries the full state of the mission.
import { clockText, objectiveText } from './game.js';
import { primaryScannedCount, allSites } from './world.js';
import { scannerRange } from './ship.js';
import { SHOP_ITEMS } from './upgrades.js';
import { distanceBetween } from './rng.js';

const PANEL = 'rgba(8, 16, 32, 0.78)';
const PANEL_EDGE = 'rgba(120, 180, 255, 0.35)';
const TEXT = '#dceaff';
const DIM = '#8fa8c8';
const ACCENT = '#5fd8ff';
const WARN = '#ffb347';
const DANGER = '#ff6a5e';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function bar(ctx, x, y, w, h, frac, fill, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#06101f';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 5, y + h / 2 + 0.5);
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 5, y + h / 2 + 0.5);
}

export function drawTopBar(ctx, state, W) {
  const ship = state.ship;
  ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
  ctx.fillRect(0, 0, W, 54);
  ctx.fillStyle = PANEL_EDGE;
  ctx.fillRect(0, 54, W, 1);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 17px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LUMEN DRIFT', 14, 18);
  ctx.fillStyle = DIM;
  ctx.font = '10px monospace';
  ctx.fillText('ISV LUMEN  •  VELA REACH SURVEY', 14, 38);

  bar(ctx, 250, 12, 170, 15, ship.fuel / ship.fuelMax, ship.fuel < 25 ? DANGER : '#e8a33d', 'FUEL', `${Math.round(ship.fuel)}/${ship.fuelMax}`);
  bar(ctx, 250, 31, 170, 15, ship.hull / ship.hullMax, ship.hull < 30 ? DANGER : '#5fd88a', 'HULL', `${Math.round(ship.hull)}`);
  if (ship.shieldMax > 0) {
    bar(ctx, 430, 31, 90, 15, ship.shield / ship.shieldMax, '#8a7dff', 'SHIELD', `${Math.round(ship.shield)}`);
  }
  ctx.fillStyle = TEXT;
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`◈ ${ship.credits} cr`, 440, 20);
  ctx.font = '13px monospace';
  ctx.fillStyle = DIM;
  ctx.fillText(`ORE ${ship.ore}   ICE ${ship.ice}   BIO ${ship.bio}   RELIC ${ship.relic}`, 560, 20);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`DATA ${ship.data} / 8`, 560, 40);
  const scanned = primaryScannedCount(state.world);
  ctx.fillStyle = scanned === 8 ? '#5fd88a' : DIM;
  ctx.fillText(`SITES ${scanned}/8`, 690, 40);
  ctx.fillStyle = state.clock < 120 ? DANGER : TEXT;
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`T-${clockText(state)}`, W - 16, 20);
  ctx.fillStyle = DIM;
  ctx.font = '10px monospace';
  ctx.fillText('MISSION WINDOW', W - 16, 38);
  ctx.textAlign = 'left';
}

export function drawObjective(ctx, state) {
  panel(ctx, 14, 64, 320, 46);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('OBJECTIVE', 24, 78);
  ctx.fillStyle = TEXT;
  ctx.font = '13px monospace';
  ctx.fillText(objectiveText(state), 24, 97);
}

export function drawDiscoveryLog(ctx, state, W) {
  const x = W - 300;
  const y = 64;
  const h = 260;
  panel(ctx, x, y, 286, h);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 16);
  ctx.fillStyle = DIM;
  ctx.font = '11px monospace';
  ctx.fillText(`${state.discoveries} discoveries`, x + 12, y + 33);
  let ly = y + 54;
  ctx.font = '12px monospace';
  for (const entry of state.log.slice(0, 6)) {
    const color = entry.kind === 'discovery' ? '#7ae8a8' : entry.kind === 'lead' ? '#ffd76a' : entry.kind === 'danger' ? DANGER : DIM;
    ctx.fillStyle = color;
    const wrapped = wrapText(ctx, entry.text, 260);
    for (const line of wrapped.slice(0, 2)) {
      ctx.fillText(line, x + 12, ly);
      ly += 15;
    }
    ly += 5;
    if (ly > y + h - 12) break;
  }
}

export function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawMinimap(ctx, state, W, H) {
  const size = 168;
  const x = 14;
  const y = H - size - 14;
  panel(ctx, x, y, size, size);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CHART — VELA REACH', x + 8, y + 13);
  const scale = (size - 24) / 6400;
  const cx = x + size / 2;
  const cy = y + size / 2 + 6;
  const dot = (wx, wy) => [cx + wx * scale, cy + wy * scale];
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,120,80,0.4)';
  ctx.beginPath();
  ctx.arc(cx, cy, 780 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,160,160,0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, 2025 * scale, 0, Math.PI * 2);
  ctx.stroke();
  for (const site of allSites(state.world)) {
    const [px, py] = dot(site.x, site.y);
    ctx.fillStyle = site.scanned ? '#5fd88a' : site.color;
    ctx.beginPath();
    ctx.arc(px, py, site.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of state.world.stations) {
    const [px, py] = dot(s.x, s.y);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }
  const [sx, sy] = dot(state.ship.x, state.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx, sy, 6, 0, Math.PI * 2);
  ctx.stroke();
  if (state.navTarget) {
    const [tx, ty] = dot(state.navTarget.x, state.navTarget.y);
    ctx.strokeStyle = ACCENT;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawScanMeter(ctx, state, W, H) {
  if (!state.scanTarget || state.scanProgress <= 0) return;
  const w = 340;
  const x = (W - w) / 2;
  const y = H - 64;
  panel(ctx, x, y, w, 44);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`SCANNING ${state.scanTarget.name.toUpperCase()}`, x + 12, y + 14);
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(state.scanProgress * 100)}%`, x + w - 12, y + 14);
  bar(ctx, x + 12, y + 26, w - 24, 10, state.scanProgress, ACCENT, '', '');
  ctx.textAlign = 'left';
}

export function drawBanner(ctx, state, W) {
  if (!state.banner) return;
  const w = 620;
  const x = (W - w) / 2;
  const y = 66;
  ctx.fillStyle = 'rgba(10, 30, 20, 0.88)';
  ctx.fillRect(x, y, w, 52);
  ctx.strokeStyle = '#5fd88a';
  ctx.lineWidth = 1.5;
  ctx.shadowColor = '#5fd88a';
  ctx.shadowBlur = 16;
  ctx.strokeRect(x + 0.5, y + 0.5, w, 52);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7ae8a8';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.banner.title, W / 2, y + 17);
  ctx.fillStyle = TEXT;
  ctx.font = '12px monospace';
  ctx.fillText(state.banner.sub, W / 2, y + 37);
  ctx.textAlign = 'left';
}

export function drawHints(ctx, state, W, H) {
  ctx.fillStyle = DIM;
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ship = state.ship;
  let hint = 'WASD / ARROWS thrust  •  SPACE brake  •  E scan / dock  •  CLICK planet to plot course  •  P pause  •  M mute';
  if (ship.dockedAt) hint = 'Docked — press 1–6 to buy, Q to undock';
  else if (state.scanTarget) hint = `In scan range of ${state.scanTarget.name} — HOLD E to scan  •  SPACE brake  •  P pause`;
  ctx.fillText(hint, W / 2, H - 14);
  ctx.textAlign = 'left';
}

export function drawShop(ctx, state, W, H) {
  if (!state.shopOpen || !state.ship.dockedAt) return;
  const station = state.ship.dockedAt;
  const w = 520;
  const h = 300;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${station.name.toUpperCase()} — SERVICES`, x + 18, y + 26);
  ctx.fillStyle = TEXT;
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`◈ ${state.ship.credits} cr`, x + w - 120, y + 26);
  ctx.fillStyle = DIM;
  ctx.font = '11px monospace';
  ctx.fillText('Press 1–6 to buy  •  Q to undock and fly on', x + 18, y + 48);
  let iy = y + 66;
  for (const item of SHOP_ITEMS) {
    const owned = item.once && state.ship.upgrades[item.upgrade] > 0;
    const afford = state.ship.credits >= item.cost;
    ctx.fillStyle = owned ? 'rgba(95,216,138,0.12)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x + 14, iy, w - 28, 32);
    ctx.fillStyle = owned ? '#5fd88a' : afford ? TEXT : DIM;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`[${item.key}] ${item.name}`, x + 24, iy + 11);
    ctx.fillStyle = DIM;
    ctx.font = '11px monospace';
    ctx.fillText(item.desc, x + 24, iy + 24);
    ctx.fillStyle = owned ? '#5fd88a' : afford ? '#ffd76a' : DANGER;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(owned ? 'INSTALLED' : `${item.cost} cr`, x + w - 24, iy + 16);
    ctx.textAlign = 'left';
    iy += 38;
  }
  if (station.home && primaryScannedCount(state.world) === 8) {
    ctx.fillStyle = '#7ae8a8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('✓ All 8 sites surveyed — docking here completes the mission.', x + 18, y + h - 16);
  }
}

export function drawNavReadout(ctx, state, cam, W) {
  if (!state.navTarget) return;
  const t = state.navTarget;
  const dist = Math.round(distanceBetween(state.ship.x, state.ship.y, t.x, t.y));
  const sx = t.x - cam.x;
  const sy = t.y - cam.y;
  if (sx < 0 || sy < 0 || sx > W || sy > 720) return;
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`▸ ${t.name.toUpperCase()} — ${dist}u`, sx, sy - t.size - 34);
  ctx.fillStyle = `rgba(95,216,255,${0.25 + 0.2 * Math.sin(state.time * 4)})`;
  ctx.beginPath();
  ctx.arc(sx, sy, t.size + 12 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'left';
}

export { scannerRange };
