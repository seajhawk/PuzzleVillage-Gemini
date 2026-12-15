import type { GameConfig } from '../config/types';
import type { BuildingId, GameState } from '../engine/types';
import { BUILDING_CATALOG, BUILDING_IDS, canUpgradeBuilding } from '../engine/villageEngine';

interface Villager {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  shirt: string;
}

export interface VillageCanvasCallbacks {
  onSelectBuilding: (buildingId: BuildingId) => void;
  onEnterFarm?: () => void;
  onEnterMine?: () => void;
}

export class VillageCanvasController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState;
  private config: GameConfig;
  private callbacks: VillageCanvasCallbacks;

  private dpr = 1;
  private width = 640;
  private height = 420;
  private elapsed = 0;
  private lastTs = 0;
  private rafId = 0;
  private hoveredId: BuildingId | 'farm_gate' | 'mine_gate' | null = null;
  private villagers: Villager[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    state: GameState,
    config: GameConfig,
    callbacks: VillageCanvasCallbacks,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Village Canvas 2D unavailable');
    this.ctx = ctx;
    this.state = state;
    this.config = config;
    this.callbacks = callbacks;

    this.syncVillagers();
    this.measure();
    this.bindEvents();
    this.startLoop();
  }

  updateProps(state: GameState, config: GameConfig): void {
    this.state = state;
    this.config = config;
    this.syncVillagers();
  }

  private syncVillagers(): void {
    const desired = Math.min(12, 3 + this.state.buildings.cottage + Math.floor(this.state.hiredWorkers.length / 2));
    const shirts = ['#c9453b', '#3b73b5', '#d99b26', '#4a9e52', '#8f4fa8'];
    while (this.villagers.length < desired) {
      const x = 0.25 + Math.random() * 0.5;
      const y = 0.45 + Math.random() * 0.35;
      this.villagers.push({
        x,
        y,
        targetX: 0.2 + Math.random() * 0.6,
        targetY: 0.42 + Math.random() * 0.38,
        speed: 0.02 + Math.random() * 0.022,
        shirt: shirts[this.villagers.length % shirts.length],
      });
    }
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(280, rect.width || 600);
    const h = Math.max(240, rect.height || 400);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = w;
    this.height = h;
    const tw = Math.round(w * this.dpr);
    const th = Math.round(h * this.dpr);
    if (this.canvas.width !== tw || this.canvas.height !== th) {
      this.canvas.width = tw;
      this.canvas.height = th;
    }
  }

  private getPlotScreenPos(id: BuildingId): { x: number; y: number } {
    const p = BUILDING_CATALOG[id].plotPos;
    return { x: p.x * this.width, y: p.y * this.height };
  }

  private hitTest(clientX: number, clientY: number): BuildingId | 'farm_gate' | 'mine_gate' | null {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    // Check buildings closest-first
    let bestId: BuildingId | null = null;
    let bestDist = Math.max(30, Math.min(this.width, this.height) * 0.088);
    for (const id of BUILDING_IDS) {
      const pos = this.getPlotScreenPos(id);
      const d = Math.hypot(px - pos.x, py - pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    if (bestId) return bestId;

    // Farm meadow portal (bottom-left) & Mine entrance (top-right hillside)
    if (Math.hypot(px - this.width * 0.11, py - this.height * 0.84) < 40) return 'farm_gate';
    if (Math.hypot(px - this.width * 0.89, py - this.height * 0.25) < 42) return 'mine_gate';

    return null;
  }

  private handlePointerMove = (ev: PointerEvent): void => {
    const hit = this.hitTest(ev.clientX, ev.clientY);
    this.hoveredId = hit;
    this.canvas.style.cursor = hit ? 'pointer' : 'default';
  };

  private handleClick = (ev: MouseEvent): void => {
    const hit = this.hitTest(ev.clientX, ev.clientY);
    if (!hit) return;
    if (hit === 'farm_gate') {
      this.callbacks.onEnterFarm?.();
    } else if (hit === 'mine_gate') {
      this.callbacks.onEnterMine?.();
    } else {
      this.callbacks.onSelectBuilding(hit);
    }
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('click', this.handleClick);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measure());
      this.resizeObserver.observe(this.canvas);
    }
  }

  private startLoop(): void {
    const loop = (ts: number) => {
      const dt = this.lastTs === 0 ? 0.016 : Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.elapsed += dt;
      if (!this.config.display.reducedMotion) {
        for (const v of this.villagers) {
          const dx = v.targetX - v.x;
          const dy = v.targetY - v.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.015) {
            v.targetX = 0.18 + Math.random() * 0.64;
            v.targetY = 0.42 + Math.random() * 0.38;
          } else {
            v.x += (dx / dist) * v.speed * dt;
            v.y += (dy / dist) * v.speed * dt;
          }
        }
      }
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const season = this.state.farm.season;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Sky gradient by season
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
    if (season === 'winter') {
      sky.addColorStop(0, '#7ba0c4');
      sky.addColorStop(1, '#cde0f0');
    } else if (season === 'autumn') {
      sky.addColorStop(0, '#c9885b');
      sky.addColorStop(1, '#f5d5a7');
    } else if (season === 'summer') {
      sky.addColorStop(0, '#4f9fe0');
      sky.addColorStop(1, '#bae2fa');
    } else {
      sky.addColorStop(0, '#69b4e8');
      sky.addColorStop(1, '#d6f0fa');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Drifting storybook clouds
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i++) {
      const cx = (((i * 0.28 + (this.config.display.reducedMotion ? 0 : this.elapsed * 0.008)) % 1.2) - 0.1) * w;
      const cy = h * (0.08 + (i % 2) * 0.055);
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 5, 22, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Distant mountains + rocky Mine ridge on the right
    ctx.fillStyle = season === 'winter' ? '#8c9eb0' : '#6f827c';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.35);
    ctx.lineTo(w * 0.18, h * 0.17);
    ctx.lineTo(w * 0.36, h * 0.3);
    ctx.lineTo(w * 0.54, h * 0.14);
    ctx.lineTo(w * 0.72, h * 0.26);
    ctx.lineTo(w * 0.89, h * 0.11);
    ctx.lineTo(w, h * 0.24);
    ctx.lineTo(w, h * 0.44);
    ctx.lineTo(0, h * 0.44);
    ctx.closePath();
    ctx.fill();

    // 3. Rolling meadow hills
    const meadow = ctx.createLinearGradient(0, h * 0.28, 0, h);
    if (season === 'winter') {
      meadow.addColorStop(0, '#dce8f0');
      meadow.addColorStop(1, '#b6cad9');
    } else if (season === 'autumn') {
      meadow.addColorStop(0, '#b5a14e');
      meadow.addColorStop(1, '#7c823b');
    } else if (season === 'summer') {
      meadow.addColorStop(0, '#78bd4f');
      meadow.addColorStop(1, '#4b8f34');
    } else {
      meadow.addColorStop(0, '#85c95b');
      meadow.addColorStop(1, '#509c3b');
    }
    ctx.fillStyle = meadow;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.36);
    ctx.quadraticCurveTo(w * 0.28, h * 0.24, w * 0.55, h * 0.31);
    ctx.quadraticCurveTo(w * 0.82, h * 0.38, w, h * 0.28);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 4. Winding village river
    ctx.save();
    ctx.strokeStyle = season === 'winter' ? '#8ebde0' : '#4fa3d9';
    ctx.lineWidth = Math.max(16, w * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.04, h * 0.96);
    ctx.bezierCurveTo(w * 0.24, h * 0.84, w * 0.72, h * 0.88, w * 0.98, h * 0.72);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 14]);
    ctx.lineDashOffset = this.config.display.reducedMotion ? 0 : -this.elapsed * 16;
    ctx.stroke();
    ctx.restore();

    // 5. Dirt roads connecting the village square
    ctx.save();
    ctx.strokeStyle = season === 'winter' ? '#b8a993' : '#cfa978';
    ctx.lineWidth = Math.max(9, w * 0.018);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.8);
    ctx.quadraticCurveTo(w * 0.38, h * 0.65, w * 0.5, h * 0.56);
    ctx.quadraticCurveTo(w * 0.65, h * 0.45, w * 0.85, h * 0.28);
    ctx.moveTo(w * 0.5, h * 0.56);
    ctx.lineTo(w * 0.49, h * 0.28);
    ctx.moveTo(w * 0.5, h * 0.56);
    ctx.lineTo(w * 0.75, h * 0.66);
    ctx.stroke();
    ctx.restore();

    // 6. Farm Meadow Portal (bottom-left) & Mine Entrance Portal (top-right)
    this.drawPortalSign(ctx, w * 0.11, h * 0.84, 'Farm', '#6ec445', this.hoveredId === 'farm_gate');
    this.drawMineTunnel(ctx, w * 0.89, h * 0.25, this.hoveredId === 'mine_gate');

    // 7. Strolling villagers
    for (const v of this.villagers) {
      const vx = v.x * w;
      const vy = v.y * h;
      const bob = this.config.display.reducedMotion ? 0 : Math.abs(Math.sin(this.elapsed * 7 + v.speed * 100)) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(vx, vy + 4, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = v.shirt;
      ctx.fillRect(vx - 3, vy - 5 - bob, 6, 7);
      ctx.fillStyle = '#f5cfa8';
      ctx.beginPath();
      ctx.arc(vx, vy - 8 - bob, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Draw all 13 building plots sorted back-to-front by Y coordinate
    const sorted = [...BUILDING_IDS].sort(
      (a, b) => BUILDING_CATALOG[a].plotPos.y - BUILDING_CATALOG[b].plotPos.y,
    );
    const scale = Math.max(0.76, Math.min(1.18, Math.min(w, h) / 430));

    for (const id of sorted) {
      const pos = this.getPlotScreenPos(id);
      const level = this.state.buildings[id];
      const check = canUpgradeBuilding(this.state, id, this.config);
      const hovered = this.hoveredId === id;
      this.drawBuildingPlot(ctx, id, pos.x, pos.y, level, check.ok, hovered, scale);
    }

    ctx.restore();
  }

  private drawPortalSign(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    accent: string,
    hovered: boolean,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    if (hovered) ctx.scale(1.08, 1.08);
    // Wooden fence + golden wheat patch
    ctx.fillStyle = '#e0b743';
    ctx.beginPath();
    ctx.ellipse(0, 8, 28, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6e4422';
    ctx.fillRect(-3, -12, 6, 20);
    ctx.fillStyle = '#f4e8c8';
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-28, -24, 56, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-18, -14, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d2410';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 3, -14);
    ctx.restore();
  }

  private drawMineTunnel(ctx: CanvasRenderingContext2D, x: number, y: number, hovered: boolean): void {
    ctx.save();
    ctx.translate(x, y);
    if (hovered) ctx.scale(1.08, 1.08);
    // Rocky cave arch
    ctx.fillStyle = '#595552';
    ctx.strokeStyle = '#2e2b29';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 4, 24, Math.PI, 0);
    ctx.lineTo(24, 14);
    ctx.lineTo(-24, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dark tunnel opening
    ctx.fillStyle = '#1c1714';
    ctx.beginPath();
    ctx.arc(0, 6, 14, Math.PI, 0);
    ctx.lineTo(14, 14);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    // Timber supports & warm lantern glow
    ctx.strokeStyle = '#7d4d25';
    ctx.lineWidth = 3;
    ctx.strokeRect(-14, -4, 28, 18);
    ctx.fillStyle = '#ffcf54';
    ctx.beginPath();
    ctx.arc(-16, 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Label pill
    ctx.fillStyle = '#24180e';
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-24, 16, 48, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe599';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Mine', 0, 24.5);
    ctx.restore();
  }

  private drawBuildingPlot(
    ctx: CanvasRenderingContext2D,
    id: BuildingId,
    x: number,
    y: number,
    level: number,
    canUpgrade: boolean,
    hovered: boolean,
    scale: number,
  ): void {
    const def = BUILDING_CATALOG[id];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(hovered ? scale * 1.09 : scale, hovered ? scale * 1.09 : scale);

    // Ground pad shadow
    ctx.fillStyle = 'rgba(30, 20, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 14, id === 'castle' ? 36 : 24, id === 'castle' ? 12 : 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upgradeable golden aura pulse
    if (canUpgrade) {
      const pulse = this.config.display.reducedMotion ? 0.7 : 0.45 + Math.sin(this.elapsed * 4.2) * 0.35;
      ctx.strokeStyle = `rgba(255, 224, 92, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 12, id === 'castle' ? 38 : 26, id === 'castle' ? 14 : 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (level === 0) {
      // Unbuilt signpost
      ctx.fillStyle = '#734a26';
      ctx.fillRect(-2.5, -14, 5, 26);
      ctx.fillStyle = '#e8d5ae';
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-16, -20, 32, 13, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5c3a21';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Build', 0, -13.5);
    } else {
      this.drawConstructedBuilding(ctx, id, level);
    }

    // Name & level tag below plot
    const shortName = id === 'lumber_mill' ? 'Lumber' : id === 'castle' ? 'Castle' : def.name;
    const tag = level > 0 ? `${shortName} ${level}` : shortName;
    ctx.font = 'bold 10px system-ui, sans-serif';
    const tw = ctx.measureText(tag).width + 12;
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, 16, tw, 15, 6);
    ctx.fillStyle = level > 0 ? 'rgba(42, 26, 14, 0.88)' : 'rgba(60, 44, 28, 0.74)';
    ctx.fill();
    ctx.strokeStyle = canUpgrade ? '#ffd54a' : '#8a6845';
    ctx.lineWidth = canUpgrade ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = canUpgrade ? '#ffe999' : '#f4e8c8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, 24);

    // Small upgrade arrow badge
    if (canUpgrade) {
      const bob = this.config.display.reducedMotion ? 0 : Math.sin(this.elapsed * 5) * 2;
      ctx.fillStyle = '#ffd54a';
      ctx.strokeStyle = '#472c08';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(18, -20 + bob, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3d2408';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText('+', 18, -19.5 + bob);
    }

    ctx.restore();
  }

  private drawSmoke(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (this.config.display.reducedMotion) return;
    for (let i = 0; i < 3; i++) {
      const t = (this.elapsed * 0.5 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(245, 240, 232, ${(1 - t) * 0.55})`;
      ctx.beginPath();
      ctx.arc(x + Math.sin(t * 5 + i) * 4, y - t * 20, 3 + t * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawConstructedBuilding(ctx: CanvasRenderingContext2D, id: BuildingId, level: number): void {
    const ornate = level >= 3;
    ctx.strokeStyle = '#3b2412';
    ctx.lineWidth = 1.6;

    switch (id) {
      case 'castle': {
        // Stage 1: Keep, Stage 2: Grand Walls + Twin Towers, Stage 3: Royal Spire + Gold Banners
        if (level >= 2) {
          // Outer curtain walls & flanking towers
          ctx.fillStyle = '#9aa3ad';
          ctx.fillRect(-32, -8, 64, 22);
          ctx.strokeRect(-32, -8, 64, 22);
          ctx.fillRect(-35, -24, 14, 38);
          ctx.strokeRect(-35, -24, 14, 38);
          ctx.fillRect(21, -24, 14, 38);
          ctx.strokeRect(21, -24, 14, 38);
          // Blue roofs
          ctx.fillStyle = '#2d579a';
          ctx.beginPath();
          ctx.moveTo(-37, -24);
          ctx.lineTo(-28, -37);
          ctx.lineTo(-19, -24);
          ctx.moveTo(19, -24);
          ctx.lineTo(28, -37);
          ctx.lineTo(37, -24);
          ctx.fill();
          ctx.stroke();
        }
        // Central Keep
        ctx.fillStyle = '#bcc4cc';
        ctx.fillRect(-18, -26, 36, 40);
        ctx.strokeRect(-18, -26, 36, 40);
        // Gate arch
        ctx.fillStyle = '#472c18';
        ctx.beginPath();
        ctx.arc(0, 14, 8, Math.PI, 0);
        ctx.fill();
        if (level >= 3) {
          // Royal central spire & fluttering gold banner
          ctx.fillStyle = '#d4a017';
          ctx.fillRect(-10, -42, 20, 16);
          ctx.strokeRect(-10, -42, 20, 16);
          ctx.fillStyle = '#2d579a';
          ctx.beginPath();
          ctx.moveTo(-13, -42);
          ctx.lineTo(0, -58);
          ctx.lineTo(13, -42);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Fluttering pennant
          const wave = this.config.display.reducedMotion ? 0 : Math.sin(this.elapsed * 6) * 2;
          ctx.fillStyle = '#e63946';
          ctx.beginPath();
          ctx.moveTo(0, -58);
          ctx.lineTo(13, -55 + wave);
          ctx.lineTo(0, -51);
          ctx.fill();
        }
        break;
      }

      case 'windmill': {
        // Tower body
        ctx.fillStyle = '#e8dcc3';
        ctx.beginPath();
        ctx.moveTo(-12, 14);
        ctx.lineTo(-8, -18);
        ctx.lineTo(8, -18);
        ctx.lineTo(12, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Roof cap
        ctx.fillStyle = '#a84432';
        ctx.beginPath();
        ctx.moveTo(-10, -18);
        ctx.lineTo(0, -28);
        ctx.lineTo(10, -18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Rotating wooden sails!
        ctx.save();
        ctx.translate(0, -14);
        ctx.rotate(this.config.display.reducedMotion ? 0.4 : this.elapsed * 1.1);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.fillStyle = '#f5e8cc';
          ctx.strokeStyle = '#5c3a21';
          ctx.lineWidth = 1.4;
          ctx.fillRect(2, -3, 18, 6);
          ctx.strokeRect(2, -3, 18, 6);
        }
        ctx.restore();
        break;
      }

      case 'watchtower': {
        ctx.fillStyle = '#8b9199';
        ctx.fillRect(-10, -24, 20, 38);
        ctx.strokeRect(-10, -24, 20, 38);
        ctx.fillStyle = '#6c737d';
        ctx.fillRect(-13, -30, 26, 7);
        ctx.strokeRect(-13, -30, 26, 7);
        // Flag
        ctx.fillStyle = level >= 2 ? '#d4a017' : '#c9453b';
        ctx.beginPath();
        ctx.moveTo(0, -30);
        ctx.lineTo(0, -40);
        ctx.lineTo(10, -36);
        ctx.lineTo(0, -33);
        ctx.fill();
        break;
      }

      case 'chapel': {
        ctx.fillStyle = '#ebe3d3';
        ctx.fillRect(-14, -12, 28, 26);
        ctx.strokeRect(-14, -12, 28, 26);
        ctx.fillStyle = '#4e5d8c';
        ctx.beginPath();
        ctx.moveTo(-16, -12);
        ctx.lineTo(0, -24);
        ctx.lineTo(16, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Steeple & rose window
        ctx.fillStyle = '#ebe3d3';
        ctx.fillRect(-5, -36, 10, 16);
        ctx.strokeRect(-5, -36, 10, 16);
        ctx.fillStyle = '#f2c230';
        ctx.beginPath();
        ctx.arc(0, -2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'market': {
        // Timber posts & striped awning
        ctx.fillStyle = '#7a4d24';
        ctx.fillRect(-18, -6, 4, 20);
        ctx.fillRect(14, -6, 4, 20);
        ctx.fillStyle = '#c4965a';
        ctx.fillRect(-18, 4, 36, 10);
        ctx.strokeRect(-18, 4, 36, 10);
        // Striped red & cream canopy
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#c93832' : '#fff3d6';
          ctx.fillRect(-21 + i * 7, -15, 7, 11);
        }
        ctx.strokeRect(-21, -15, 42, 11);
        break;
      }

      case 'blacksmith': {
        ctx.fillStyle = '#756c66';
        ctx.fillRect(-16, -10, 32, 24);
        ctx.strokeRect(-16, -10, 32, 24);
        ctx.fillStyle = '#4a3d36';
        ctx.beginPath();
        ctx.moveTo(-19, -10);
        ctx.lineTo(0, -23);
        ctx.lineTo(19, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing forge hearth
        ctx.fillStyle = '#ff7b24';
        ctx.beginPath();
        ctx.arc(-4, 6, 5.5, Math.PI, 0);
        ctx.fill();
        this.drawSmoke(ctx, 11, -20);
        break;
      }

      case 'treasury': {
        ctx.fillStyle = '#d4cdc0';
        ctx.fillRect(-16, -10, 32, 24);
        ctx.strokeRect(-16, -10, 32, 24);
        // Gilded dome
        ctx.fillStyle = '#e8b923';
        ctx.beginPath();
        ctx.arc(0, -10, 14, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(-4, 2, 8, 12);
        break;
      }

      default: {
        // Cottage, Granary, Lumber Mill, Bakery, Tavern, Workshop — distinct roof colors & chimney smoke
        const roofColors: Partial<Record<BuildingId, string>> = {
          cottage: ornate ? '#b83c2a' : '#c98e42',
          granary: '#a6382b',
          lumber_mill: '#527a3b',
          bakery: '#cc6e33',
          tavern: '#7a3548',
          workshop: '#3b6d8c',
        };
        const wallColors: Partial<Record<BuildingId, string>> = {
          cottage: '#f2e4c7',
          granary: '#c2633c',
          lumber_mill: '#b58450',
          bakery: '#ebdac0',
          tavern: '#dec69b',
          workshop: '#cfd6db',
        };
        const rw = ornate ? 18 : 15;
        ctx.fillStyle = wallColors[id] ?? '#efe0c2';
        ctx.fillRect(-rw, -10, rw * 2, 24);
        ctx.strokeRect(-rw, -10, rw * 2, 24);

        // Chimney
        ctx.fillStyle = '#735847';
        ctx.fillRect(rw - 8, -24, 6, 14);
        ctx.strokeRect(rw - 8, -24, 6, 14);
        if (id === 'cottage' || id === 'bakery' || id === 'tavern' || id === 'workshop') {
          this.drawSmoke(ctx, rw - 5, -26);
        }

        // Pitched roof
        ctx.fillStyle = roofColors[id] ?? '#a64232';
        ctx.beginPath();
        ctx.moveTo(-(rw + 4), -10);
        ctx.lineTo(0, ornate ? -27 : -23);
        ctx.lineTo(rw + 4, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Warm glowing window & door
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(-3.5, 2, 7, 12);
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(-rw + 4, -4, 6, 6);
        ctx.fillRect(rw - 10, -4, 6, 6);
        break;
      }
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('click', this.handleClick);
    this.resizeObserver?.disconnect();
  }
}
