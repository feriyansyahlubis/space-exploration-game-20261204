# Lumen Drift — A Deep-Space Survey

[![Make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/feriyansyahlubis/space-exploration-game-20261204/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![Make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/feriyansyahlubis/space-exploration-game-20261204/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![Make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun)

An original 2D space exploration game for the [make.fun](https://make.fun) best space exploration game bounty ([bounty page](https://make.fun/bounty/best-space-exploration-game-20261204-1200)). No libraries, no network requests — plain canvas, plain JavaScript, synthesised WebAudio sound.

## The mission

You are the survey pilot of the **ISV Lumen**, charting the unmapped **Vela Reach** star system. Survey all **8 primary sites** — rocky Thren, volcanic Kaveth, ocean Ilyra, gas giant Solmar, ice world Nyx, desert Voss, the anomaly called The Hollow, and the Astraeus Derelict — then bring the data home to **Kestrel Gate** before the 9-minute survey window closes.

## Why every flight is a decision

- **Fuel + time are the puzzle.** Thrust burns fuel; the far dark pays best. A long leg to Nyx or The Hollow costs fuel you cannot get back without docking.
- **Scanning answers.** Hold **E** inside scanner range and the survey beam fills. A finished scan logs a discovery, pays credits and cargo — and often reveals a **hidden site** (Crystal Field, Bloom Reef, Old Relay) that changes where you fly next.
- **Hazards.** The asteroid belt bites hull on impact, the solar storm ring around Vela Prime scrambles your scanner and burns hull, and the star's gravity well pulls at every close pass.
- **Stations.** Dock at Kestrel Gate or Pell Outpost to refuel, repair and fit upgrades: bigger tanks, a Mk II scanner, an efficient ion engine, a shield array.
- **Win / lose.** Complete the survey and dock home to win. Lose the hull, run dry adrift, or let the window close and the Reach stays uncharted.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Thrust (Newtonian drift — velocity persists) |
| Space | Brake |
| E (hold) | Scan a site in range / dock at a station |
| Click a planet/station | Plot a course (distance + fuel estimate in the log) |
| 1–6 while docked | Buy fuel, repairs, upgrades |
| Q while docked | Undock |
| P | Pause |
| M | Mute |
| R | Restart mission |
| Enter / click | Launch from the title screen |

## Screenshots

Deterministic renders of the game's own code (`?shot=cover|title|discovery|end` freezes a fixed state): the cover shows a mid-mission flight beside ringed gas giant Solmar with a scan in progress, a full resource HUD and a populated discovery log.

## Play it

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```sh
cd game && python3 -m http.server 8080
```

## Files

- `game/src/world.js` — the Vela Reach: star, planets, stations, belt, hidden sites
- `game/src/ship.js` — thrust, drift, fuel, hull, shield
- `game/src/scan.js` — survey beam, discoveries, leads
- `game/src/upgrades.js` — station shop and docking
- `game/src/game.js` — mission clock, hazards, win/lose, log, navigation
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised WebAudio SFX and ambient music
- `game/src/hud.js` — instrument bar, log, minimap, shop
- `game/src/render.js` — canvas drawing and overlay screens
- `game/src/shots.js` — deterministic screenshot presets
- `game/src/main.js` — bootstrap and game loop
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

## License

MIT — see [LICENSE](LICENSE).
