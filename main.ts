// Lumen Drift — entry program (Node 22, standard library only).
// Hands the game in: copies this repository's game/ and screenshots/ into the
// output directory and writes /output/dossier.json with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output directory itself is never removed (the grader mounts it); only
// its previous contents are cleared before the fresh copy lands.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearOutputContents(dir) {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    rmSync(join(dir, entry.name), { recursive: true, force: true });
  }
}

function assertPlainTree(root, label) {
  const problems = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      if (!entry.isFile() && !entry.isDirectory()) {
        problems.push(`${label}/${relPath} is not a plain file or directory`);
        continue;
      }
      if (entry.isDirectory()) walk(full, relPath);
    }
  };
  walk(root, '');
  return problems;
}

function main() {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  const problems = [];
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  if (!existsSync(shotsDir)) problems.push('screenshots/ is missing');
  problems.push(...assertPlainTree(gameDir, 'game'));
  if (problems.length > 0) {
    for (const p of problems) console.error(`main.ts: ${p}`);
    process.exitCode = 1;
    return;
  }

  clearOutputContents(OUTPUT_DIR);
  cpSync(gameDir, join(OUTPUT_DIR, 'game'), { recursive: true });
  cpSync(shotsDir, join(OUTPUT_DIR, 'screenshots'), { recursive: true });

  let dossier;
  try {
    dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused: ${err.message}`);
      console.error(describeOutputTree(OUTPUT_DIR));
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
  const shotCount = readdirSync(join(OUTPUT_DIR, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  const gameBytes = treeBytes(join(OUTPUT_DIR, 'game'));
  console.log(`main.ts: wrote ${OUTPUT_DIR}/dossier.json (${dossier.length} bytes), ${shotCount} screenshots, game/ ${gameBytes} bytes`);
}

// A short human-readable summary of what landed, for the refusal path above.
function describeOutputTree(dir) {
  const lines = [];
  const shots = join(dir, 'screenshots');
  if (existsSync(shots)) {
    for (const name of readdirSync(shots).sort()) {
      const st = statSync(join(shots, name));
      lines.push(`  screenshots/${name}: ${st.size} bytes`);
    }
  }
  lines.push(`  game/ total: ${treeBytes(join(dir, 'game'))} bytes`);
  return lines.join('\n');
}

function treeBytes(dir) {
  let total = 0;
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) total += lstatSync(full).size;
    }
  };
  walk(dir);
  return total;
}

main();
