# Puzzle Village

Play live & install offline on GitHub Pages: **https://seajhawk.github.io/pvg/**
Source repository: **https://github.com/seajhawk/PuzzleVillage-Gemini**

**Puzzle Village** is a cozy medieval tile-linking village builder built as a 100% offline-first Progressive Web App (PWA) with zero external art/audio dependencies, zero ads, and zero in-app purchases.

## Highlights

- **6×6 8-Directional Tile-Linking:** Silky 60fps touch & mouse dragging with diagonal hitbox forgiveness, backtracking, long-chain bonuses (6–8: 1.5× & 2 evolutions; 9+: 2.0× & 3 evolutions), spring-eased drops, and deadlock auto-reshuffle.
- **4-Season Farm & Deep Mine:** Harvest Food and Wood across Spring, Summer, Autumn, and Winter (with Frozen tiles, Rats, Wolves, Bandits, and Annual Tax Day), then spend Food to mount Mine expeditions for Stone, Coal, Iron, Silver, Gold, Gems, and Treasure Chests (including 3-Chest Mega Jackpots!) while dodging Boulders, Poison Gas, and Cave-Ins.
- **Village Progression:** 13 procedural medieval buildings culminating in the 3-stage **Royal Castle** (plus Endless Empire Mode), 10 hireable Farm & Mine Workers with separate loadouts, 9 zero-turn Blacksmith tools with expandable Toolbelt slots, a dynamic Village Market, 22 Quests, 18 Local Trophies, and Lifetime Statistics.
- **Settings & Balance Studio:** Live 5-tab editor for audio/haptics/speed, per-season Farm & Mine spawn weights with real-time normalized `%` previews, economy/tax/yield multipliers, hazard tuning, 3 presets (*Classic Baseline*, *Cozy / Relaxed*, *Hardcore Taxman*), and validated JSON import/export for both configs and saves.
- **Installable Offline PWA:** Subpath-isolated service worker (`pv-sw.js`) and relative `manifest.webmanifest` so you can install Puzzle Village directly from `seajhawk.github.io/pvg/` onto desktop or mobile without colliding with sibling GitHub Pages apps.

## Local Development

```powershell
npm install
npm run dev        # Dev server on http://localhost:3004
npm run typecheck  # Strict TypeScript check
npm test           # Vitest unit & integration suite
npm run build      # Typecheck + Vite production build + offline pv-sw.js
npm run preview    # Preview production PWA build on http://localhost:3004
```

To build locally for the GitHub Pages subpath (`/pvg/`):

```powershell
$env:VITE_BASE="/pvg/"
npm run build
```
