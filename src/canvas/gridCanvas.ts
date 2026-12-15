import type { GameConfig, ResourceId, Season } from '../config/types';
import {
  GRID_SIZE,
  TILE_META,
  canStartChain,
  coordsEqual,
  isWithinDiagonalHitRadius,
  tryExtendChain,
} from '../engine/gridEngine';
import type { ChainPreview } from '../engine/farmRules';
import type {
  BoardMode,
  Grid,
  GridCoord,
  HazardFeedbackEvent,
  PartialResources,
  TileKind,
  TileMoveEvent,
  TileSpawnEvent,
  ToolId,
} from '../engine/types';
import type { SoundEngine } from '../audio/soundEngine';
import { TILE_COLORS, drawTile } from './tileRenderer';

export interface GridFeedbackPayload {
  clearedCoords?: GridCoord[];
  clearedKind?: TileKind;
  movedTiles?: TileMoveEvent[];
  spawnedTiles?: TileSpawnEvent[];
  gainedResources?: PartialResources;
  evolvedCoords?: GridCoord[];
  hazardEvents?: HazardFeedbackEvent[];
  shake?: boolean;
  reshuffled?: boolean;
}

interface DropAnim {
  tileId: number;
  startYOffset: number; // in cell units (negative = above destination)
  elapsed: number;
  duration: number;
}

interface PopGhost {
  row: number;
  col: number;
  color: string;
  delay: number;
  elapsed: number;
  duration: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface WeatherMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

const RESOURCE_LABELS: Record<ResourceId, string> = {
  food: 'Food',
  wood: 'Wood',
  stone: 'Stone',
  coal: 'Coal',
  iron: 'Iron',
  silver: 'Silver',
  gems: 'Gem',
  gold: 'Gold',
};

export interface GridCanvasCallbacks {
  getPreview: (chain: GridCoord[]) => ChainPreview;
  onCommitChain: (chain: GridCoord[]) => void;
  onToolTarget: (coord: GridCoord) => void;
  onChainChanged?: (chain: GridCoord[], preview: ChainPreview | null) => void;
}

export class GridCanvasController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private callbacks: GridCanvasCallbacks;

  private grid: Grid;
  private mode: BoardMode;
  private season: Season;
  private config: GameConfig;
  private armedTool: ToolId | null = null;

  private activeChain: GridCoord[] = [];
  private activePointerId: number | null = null;
  private pointerX = 0;
  private pointerY = 0;
  private hoverCoord: GridCoord | null = null;
  private focusCoord: GridCoord | null = null;

  private dropAnims = new Map<number, DropAnim>();
  private popGhosts: PopGhost[] = [];
  private particles: Particle[] = [];
  private labels: FloatingLabel[] = [];
  private weather: WeatherMote[] = [];

  private shakeTime = 0;
  private shakeIntensity = 0;
  private reshuffleBannerTime = 0;

  private rafId = 0;
  private lastTs = 0;
  private elapsedSec = 0;
  private dpr = 1;
  private cssWidth = 360;
  private cssHeight = 360;
  private boardX = 0;
  private boardY = 0;
  private boardSize = 360;
  private cellSize = 60;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    initial: { grid: Grid; mode: BoardMode; season: Season; config: GameConfig },
    sound: SoundEngine,
    callbacks: GridCanvasCallbacks,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.sound = sound;
    this.callbacks = callbacks;

    this.grid = initial.grid;
    this.mode = initial.mode;
    this.season = initial.season;
    this.config = initial.config;

    this.initWeather();
    this.measure();
    this.bindEvents();
    this.startLoop();
  }

  updateProps(next: {
    grid: Grid;
    mode: BoardMode;
    season: Season;
    config: GameConfig;
    armedTool: ToolId | null;
  }): void {
    const modeOrSeasonChanged = next.mode !== this.mode || next.season !== this.season;
    this.grid = next.grid;
    this.mode = next.mode;
    this.season = next.season;
    this.config = next.config;
    this.armedTool = next.armedTool;
    if (modeOrSeasonChanged) {
      this.activeChain = [];
      this.initWeather();
    }
  }

  triggerFeedback(payload: GridFeedbackPayload): void {
    const speed = this.config.display.animationSpeed;
    const reduced = this.config.display.reducedMotion;

    if (payload.reshuffled) {
      this.reshuffleBannerTime = 1.8;
    }

    if (payload.shake && !reduced) {
      this.shakeTime = 0.28;
      this.shakeIntensity = 6.5;
    }

    if (!reduced && payload.clearedCoords && payload.clearedCoords.length > 0) {
      const color = payload.clearedKind ? TILE_COLORS[payload.clearedKind].particle : '#ffe58a';
      payload.clearedCoords.forEach((coord, i) => {
        const delay = (i * 0.035) / speed;
        this.popGhosts.push({
          row: coord.row,
          col: coord.col,
          color,
          delay,
          elapsed: 0,
          duration: 0.22 / speed,
        });
        const center = this.coordCenter(coord);
        for (let p = 0; p < 6; p++) {
          const angle = (Math.PI * 2 * p) / 6 + Math.random() * 0.6;
          const mag = 45 + Math.random() * 90;
          this.particles.push({
            x: center.x,
            y: center.y,
            vx: Math.cos(angle) * mag,
            vy: Math.sin(angle) * mag - 25,
            size: 3 + Math.random() * 3.5,
            color,
            life: 0,
            maxLife: (0.42 + Math.random() * 0.22) / speed,
          });
        }
      });
    }

    if (!reduced && payload.movedTiles) {
      for (const mv of payload.movedTiles) {
        const dist = mv.toRow - mv.fromRow;
        if (dist > 0) {
          this.dropAnims.set(mv.tileId, {
            tileId: mv.tileId,
            startYOffset: -dist,
            elapsed: 0,
            duration: (0.24 + dist * 0.04) / speed,
          });
        }
      }
    }

    if (!reduced && payload.spawnedTiles) {
      for (const sp of payload.spawnedTiles) {
        const dist = sp.row - sp.dropFromRow;
        this.dropAnims.set(sp.tile.id, {
          tileId: sp.tile.id,
          startYOffset: -Math.max(1, dist),
          elapsed: 0,
          duration: (0.28 + Math.max(1, dist) * 0.045) / speed,
        });
      }
    }

    if (payload.gainedResources) {
      const parts: string[] = [];
      for (const rk of Object.keys(payload.gainedResources) as ResourceId[]) {
        const amt = payload.gainedResources[rk];
        if (amt && amt > 0) {
          parts.push(`+${amt} ${RESOURCE_LABELS[rk]}`);
        }
      }
      if (parts.length > 0) {
        const anchor =
          payload.clearedCoords && payload.clearedCoords.length > 0
            ? this.coordCenter(payload.clearedCoords[payload.clearedCoords.length - 1])
            : { x: this.boardX + this.boardSize * 0.5, y: this.boardY + this.boardSize * 0.5 };
        this.labels.push({
          x: anchor.x,
          y: anchor.y - 8,
          text: parts.join('  '),
          color: '#fff4ba',
          life: 0,
          maxLife: 1.15 / speed,
        });
      }
    }

    if (payload.hazardEvents) {
      payload.hazardEvents.forEach((ev, idx) => {
        const pos = this.coordCenter(ev.coord);
        const color =
          ev.kind === 'chest_open'
            ? '#ffe066'
            : ev.kind === 'defeat' || ev.kind === 'hunter_shot' || ev.kind === 'thaw'
              ? '#98ffad'
              : '#ff8a8a';
        this.labels.push({
          x: pos.x,
          y: pos.y - 12 - idx * 14,
          text: ev.text,
          color,
          life: 0,
          maxLife: 1.25 / speed,
        });
      });
    }
  }

  private initWeather(): void {
    const count = 24;
    this.weather = [];
    for (let i = 0; i < count; i++) {
      this.weather.push({
        x: Math.random(),
        y: Math.random(),
        vx: this.mode === 'mine' ? (Math.random() - 0.5) * 0.04 : this.season === 'spring' ? -0.14 : (Math.random() - 0.5) * 0.06,
        vy:
          this.mode === 'mine'
            ? -(0.04 + Math.random() * 0.08)
            : this.season === 'spring'
              ? 0.45 + Math.random() * 0.25
              : 0.08 + Math.random() * 0.12,
        size: 1.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 360);
    const h = Math.max(240, rect.height || 360);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cssWidth = w;
    this.cssHeight = h;

    const targetW = Math.round(w * this.dpr);
    const targetH = Math.round(h * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const pad = 10;
    this.boardSize = Math.min(w - pad * 2, h - pad * 2);
    this.cellSize = this.boardSize / GRID_SIZE;
    this.boardX = (w - this.boardSize) * 0.5;
    this.boardY = (h - this.boardSize) * 0.5;
  }

  private coordCenter(c: GridCoord): { x: number; y: number } {
    return {
      x: this.boardX + (c.col + 0.5) * this.cellSize,
      y: this.boardY + (c.row + 0.5) * this.cellSize,
    };
  }

  private pointToCell(clientX: number, clientY: number): { coord: GridCoord; localX: number; localY: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    this.pointerX = x;
    this.pointerY = y;

    const bx = x - this.boardX;
    const by = y - this.boardY;
    if (bx < 0 || by < 0 || bx >= this.boardSize || by >= this.boardSize) return null;

    const col = Math.floor(bx / this.cellSize);
    const row = Math.floor(by / this.cellSize);
    if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return null;
    return {
      coord: { row, col },
      localX: bx - col * this.cellSize,
      localY: by - row * this.cellSize,
    };
  }

  private vibrateStep(): void {
    if (this.config.display.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  private handlePointerDown = (ev: PointerEvent): void => {
    this.sound.unlock();
    if (this.activePointerId !== null) return;
    const hit = this.pointToCell(ev.clientX, ev.clientY);
    if (!hit) return;

    ev.preventDefault();
    this.focusCoord = null;

    if (this.armedTool) {
      this.callbacks.onToolTarget(hit.coord);
      return;
    }

    if (!canStartChain(this.grid, hit.coord)) {
      this.sound.playError();
      return;
    }

    try {
      this.canvas.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore synthetic events
    }
    this.activePointerId = ev.pointerId;
    this.activeChain = [hit.coord];
    this.sound.playChainStep(0);
    this.vibrateStep();
    this.notifyChain();
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    const hit = this.pointToCell(ev.clientX, ev.clientY);
    this.hoverCoord = hit ? hit.coord : null;

    if (this.activePointerId !== ev.pointerId || this.activeChain.length === 0 || !hit) return;
    ev.preventDefault();

    const last = this.activeChain[this.activeChain.length - 1];
    if (coordsEqual(last, hit.coord)) return;

    // Apply inner circular hitbox forgiveness so dragging diagonally across corners never hits orthogonal neighbors
    if (!isWithinDiagonalHitRadius(hit.localX, hit.localY, this.cellSize, this.config.grid.diagonalHitRadius)) {
      return;
    }

    const res = tryExtendChain(this.grid, this.activeChain, hit.coord);
    if (res.action === 'append') {
      this.activeChain = res.chain;
      this.sound.playChainStep(this.activeChain.length - 1);
      this.vibrateStep();
      this.notifyChain();
    } else if (res.action === 'backtrack') {
      this.activeChain = res.chain;
      this.sound.playChainBacktrack();
      this.notifyChain();
    }
  };

  private finishPointer = (ev: PointerEvent): void => {
    if (this.activePointerId !== ev.pointerId) return;
    try {
      this.canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // Ignore
    }
    this.activePointerId = null;
    const chain = [...this.activeChain];
    this.activeChain = [];
    this.notifyChain();

    if (chain.length >= this.config.grid.minChainLength) {
      this.callbacks.onCommitChain(chain);
    }
  };

  private handlePointerLeave = (): void => {
    this.hoverCoord = null;
  };

  private handleKeyDown = (ev: KeyboardEvent): void => {
    this.sound.unlock();
    const cur = this.focusCoord ?? { row: 0, col: 0 };
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.focusCoord = { row: Math.max(0, cur.row - 1), col: cur.col };
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.focusCoord = { row: Math.min(GRID_SIZE - 1, cur.row + 1), col: cur.col };
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      this.focusCoord = { row: cur.row, col: Math.max(0, cur.col - 1) };
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      this.focusCoord = { row: cur.row, col: Math.min(GRID_SIZE - 1, cur.col + 1) };
    } else if (ev.key === 'Escape') {
      this.activeChain = [];
      this.notifyChain();
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      if (!this.focusCoord) {
        this.focusCoord = { row: 0, col: 0 };
        return;
      }
      if (this.armedTool) {
        this.callbacks.onToolTarget(this.focusCoord);
        return;
      }
      if (this.activeChain.length === 0) {
        if (canStartChain(this.grid, this.focusCoord)) {
          this.activeChain = [this.focusCoord];
          this.sound.playChainStep(0);
          this.notifyChain();
        }
      } else if (coordsEqual(this.activeChain[this.activeChain.length - 1], this.focusCoord)) {
        const chain = [...this.activeChain];
        this.activeChain = [];
        this.notifyChain();
        if (chain.length >= this.config.grid.minChainLength) {
          this.callbacks.onCommitChain(chain);
        }
      } else {
        const res = tryExtendChain(this.grid, this.activeChain, this.focusCoord);
        if (res.action === 'append') {
          this.activeChain = res.chain;
          this.sound.playChainStep(this.activeChain.length - 1);
          this.notifyChain();
        } else if (res.action === 'backtrack') {
          this.activeChain = res.chain;
          this.sound.playChainBacktrack();
          this.notifyChain();
        }
      }
    }
  };

  private notifyChain(): void {
    if (!this.callbacks.onChainChanged) return;
    if (this.activeChain.length === 0) {
      this.callbacks.onChainChanged([], null);
    } else {
      this.callbacks.onChainChanged([...this.activeChain], this.callbacks.getPreview(this.activeChain));
    }
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.finishPointer);
    this.canvas.addEventListener('pointercancel', this.finishPointer);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('keydown', this.handleKeyDown);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measure());
      this.resizeObserver.observe(this.canvas);
    }
  }

  private startLoop(): void {
    const tick = (ts: number) => {
      const dt = this.lastTs === 0 ? 0.016 : Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.elapsedSec += dt;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.reshuffleBannerTime > 0) this.reshuffleBannerTime = Math.max(0, this.reshuffleBannerTime - dt);

    for (const [id, anim] of this.dropAnims.entries()) {
      anim.elapsed += dt;
      if (anim.elapsed >= anim.duration) this.dropAnims.delete(id);
    }

    for (let i = this.popGhosts.length - 1; i >= 0; i--) {
      const g = this.popGhosts[i];
      if (g.delay > 0) {
        g.delay -= dt;
      } else {
        g.elapsed += dt;
        if (g.elapsed >= g.duration) this.popGhosts.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 210 * dt;
    }

    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      l.life += dt;
      if (l.life >= l.maxLife) {
        this.labels.splice(i, 1);
        continue;
      }
      l.y -= 34 * dt;
    }

    if (!this.config.display.reducedMotion) {
      for (const m of this.weather) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y > 1.05) {
          m.y = -0.05;
          m.x = Math.random();
        } else if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        if (m.x < -0.05) m.x = 1.05;
        if (m.x > 1.05) m.x = -0.05;
      }
    }
  }

  /** Springy bounce ease-out for gravity drops */
  private easeOutBack(t: number): number {
    if (t >= 1) return 1;
    const c1 = 1.15;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  private getChainColor(len: number): string {
    if (len >= this.config.grid.chainLongThreshold) return '#3ef5c5';
    if (len >= this.config.grid.chainMediumThreshold) return '#ffaa33';
    return '#ffe787';
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    // Micro-shake transform
    if (this.shakeTime > 0) {
      const mag = (this.shakeTime / 0.28) * this.shakeIntensity;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Seasonal / Mine board frame backdrop
    const frameBg = ctx.createLinearGradient(0, this.boardY, 0, this.boardY + this.boardSize);
    if (this.mode === 'mine') {
      frameBg.addColorStop(0, '#2a2220');
      frameBg.addColorStop(1, '#161110');
    } else if (this.season === 'winter') {
      frameBg.addColorStop(0, '#304963');
      frameBg.addColorStop(1, '#1f3045');
    } else if (this.season === 'autumn') {
      frameBg.addColorStop(0, '#5e3c24');
      frameBg.addColorStop(1, '#3b2415');
    } else if (this.season === 'summer') {
      frameBg.addColorStop(0, '#546b2c');
      frameBg.addColorStop(1, '#36471b');
    } else {
      frameBg.addColorStop(0, '#3b5c2c');
      frameBg.addColorStop(1, '#27401d');
    }

    const r = 14;
    ctx.beginPath();
    ctx.roundRect(this.boardX - 6, this.boardY - 6, this.boardSize + 12, this.boardSize + 12, r);
    ctx.fillStyle = frameBg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = this.mode === 'mine' ? '#57463b' : '#5c3a21';
    ctx.stroke();

    // Subtle checkered cell wells
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(
          this.boardX + col * this.cellSize,
          this.boardY + row * this.cellSize,
          this.cellSize,
          this.cellSize,
        );
      }
    }

    // 2. Render tiles with spring-eased drop offsets
    const chainColor = this.getChainColor(this.activeChain.length);
    const chainSet = new Set(this.activeChain.map(c => `${c.row},${c.col}`));

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.boardX - 4, this.boardY - 4, this.boardSize + 8, this.boardSize + 8);
    ctx.clip();

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const tile = this.grid[row]?.[col];
        if (!tile) continue;

        let yOffsetPx = 0;
        const anim = this.dropAnims.get(tile.id);
        if (anim) {
          const t = Math.min(1, anim.elapsed / anim.duration);
          const eased = this.easeOutBack(t);
          yOffsetPx = anim.startYOffset * (1 - eased) * this.cellSize;
        }

        const key = `${row},${col}`;
        const isSelected = chainSet.has(key);
        const isToolHover =
          this.armedTool !== null &&
          this.hoverCoord !== null &&
          coordsEqual(this.hoverCoord, { row, col });
        const isFocused = this.focusCoord !== null && coordsEqual(this.focusCoord, { row, col });

        drawTile(ctx, tile, {
          x: this.boardX + col * this.cellSize,
          y: this.boardY + row * this.cellSize + yOffsetPx,
          size: this.cellSize,
          dpr: this.dpr,
          timeSec: this.elapsedSec,
          reducedMotion: this.config.display.reducedMotion,
          selected: isSelected,
          chainColor,
          toolTargetHighlight: isToolHover,
          focused: isFocused,
        });
      }
    }

    // Staggered pop flashes
    for (const g of this.popGhosts) {
      if (g.delay > 0) continue;
      const t = Math.min(1, g.elapsed / g.duration);
      const center = this.coordCenter({ row: g.row, col: g.col });
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 4 * (1 - t);
      ctx.beginPath();
      ctx.arc(center.x, center.y, this.cellSize * (0.25 + t * 0.42), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // 3. Glowing animated chain trail
    if (this.activeChain.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const pts = this.activeChain.map(c => this.coordCenter(c));

      const drawPath = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
      };

      // Outer bloom
      drawPath();
      ctx.strokeStyle = chainColor;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = this.activeChain.length >= this.config.grid.chainLongThreshold ? 16 : 12;
      ctx.stroke();

      // Inner bright core
      drawPath();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Node dots
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = chainColor;
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Particles
    for (const p of this.particles) {
      const a = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Seasonal weather & Mine torch atmosphere
    this.renderAtmosphere(ctx);

    // 6. Floating yield & hazard labels
    for (const l of this.labels) {
      const a = Math.min(1, (1 - l.life / l.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(25, 14, 7, 0.9)';
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, l.x, l.y);
      ctx.restore();
    }

    // 7. Live floating chain preview badge above finger/chain
    if (this.activeChain.length >= 2) {
      const preview = this.callbacks.getPreview(this.activeChain);
      if (preview.tileKind) {
        const meta = TILE_META[preview.tileKind];
        const parts: string[] = [];
        for (const rk of Object.keys(preview.yield) as ResourceId[]) {
          const val = preview.yield[rk];
          if (val && val > 0) parts.push(`+${val} ${RESOURCE_LABELS[rk]}`);
        }
        const evoStr =
          preview.valid && preview.evolvedKind
            ? ` (+${preview.evolvedCount} ${TILE_META[preview.evolvedKind].shortLabel})`
            : '';
        const text = preview.valid
          ? `×${preview.length} ${meta.name} → ${parts.join(', ') || `${preview.xp} XP`}${evoStr}`
          : `×${preview.length} ${meta.name} (need ${this.config.grid.minChainLength})`;

        ctx.save();
        ctx.font = 'bold 13px system-ui, sans-serif';
        const tw = ctx.measureText(text).width + 22;
        const th = 28;
        const anchor =
          this.activePointerId !== null
            ? { x: this.pointerX, y: this.pointerY - 46 }
            : (() => {
                const c = this.coordCenter(this.activeChain[this.activeChain.length - 1]);
                return { x: c.x, y: c.y - 38 };
              })();
        const bx = Math.max(8, Math.min(this.cssWidth - tw - 8, anchor.x - tw * 0.5));
        const by = Math.max(8, anchor.y - th * 0.5);

        ctx.beginPath();
        ctx.roundRect(bx, by, tw, th, 10);
        ctx.fillStyle = preview.valid ? 'rgba(36, 22, 12, 0.94)' : 'rgba(60, 42, 32, 0.85)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = preview.valid ? chainColor : '#b89f82';
        ctx.stroke();

        ctx.fillStyle = preview.valid ? '#fff6d6' : '#e6d7c3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + tw * 0.5, by + th * 0.5 + 0.5);
        ctx.restore();
      }
    }

    // 8. Deadlock reshuffle banner
    if (this.reshuffleBannerTime > 0) {
      const a = Math.min(1, this.reshuffleBannerTime * 1.4);
      ctx.save();
      ctx.globalAlpha = a;
      const bw = Math.min(this.boardSize - 24, 260);
      const bh = 42;
      const bx = this.boardX + (this.boardSize - bw) * 0.5;
      const by = this.boardY + (this.boardSize - bh) * 0.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 12);
      ctx.fillStyle = '#f4e8c8';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#5c3a21';
      ctx.stroke();
      ctx.fillStyle = '#3d2410';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('No Moves — Reshuffling!', bx + bw * 0.5, by + bh * 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderAtmosphere(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.boardX, this.boardY, this.boardSize, this.boardSize);
    ctx.clip();

    if (this.mode === 'mine') {
      // Flickering torchlight vignette
      const flicker = this.config.display.reducedMotion ? 0 : Math.sin(this.elapsedSec * 7.5) * 0.03;
      const vig = ctx.createRadialGradient(
        this.boardX + this.boardSize * 0.5,
        this.boardY + this.boardSize * 0.5,
        this.boardSize * 0.28,
        this.boardX + this.boardSize * 0.5,
        this.boardY + this.boardSize * 0.5,
        this.boardSize * 0.78,
      );
      vig.addColorStop(0, `rgba(255, 174, 72, ${0.06 + flicker})`);
      vig.addColorStop(1, 'rgba(10, 6, 4, 0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(this.boardX, this.boardY, this.boardSize, this.boardSize);

      if (!this.config.display.reducedMotion) {
        ctx.fillStyle = 'rgba(255, 194, 92, 0.5)';
        for (const m of this.weather) {
          ctx.beginPath();
          ctx.arc(this.boardX + m.x * this.boardSize, this.boardY + m.y * this.boardSize, m.size * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.season === 'winter') {
      ctx.fillStyle = 'rgba(180, 226, 255, 0.1)';
      ctx.fillRect(this.boardX, this.boardY, this.boardSize, this.boardSize);
      if (!this.config.display.reducedMotion) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        for (const m of this.weather) {
          const sx = this.boardX + (m.x + Math.sin(this.elapsedSec * 1.4 + m.phase) * 0.02) * this.boardSize;
          const sy = this.boardY + m.y * this.boardSize;
          ctx.beginPath();
          ctx.arc(sx, sy, m.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.season === 'autumn') {
      ctx.fillStyle = 'rgba(235, 140, 45, 0.08)';
      ctx.fillRect(this.boardX, this.boardY, this.boardSize, this.boardSize);
      if (!this.config.display.reducedMotion) {
        for (const m of this.weather) {
          const lx = this.boardX + (m.x + Math.sin(this.elapsedSec * 1.8 + m.phase) * 0.03) * this.boardSize;
          const ly = this.boardY + m.y * this.boardSize;
          ctx.fillStyle = m.phase > 3 ? 'rgba(227, 100, 36, 0.65)' : 'rgba(242, 184, 58, 0.65)';
          ctx.beginPath();
          ctx.ellipse(lx, ly, m.size * 1.3, m.size * 0.7, this.elapsedSec + m.phase, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.season === 'summer') {
      ctx.fillStyle = 'rgba(255, 224, 110, 0.07)';
      ctx.fillRect(this.boardX, this.boardY, this.boardSize, this.boardSize);
    } else if (!this.config.display.reducedMotion) {
      // Spring gentle raindrops
      ctx.strokeStyle = 'rgba(210, 240, 255, 0.34)';
      ctx.lineWidth = 1.2;
      for (const m of this.weather) {
        const rx = this.boardX + m.x * this.boardSize;
        const ry = this.boardY + m.y * this.boardSize;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 11);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.finishPointer);
    this.canvas.removeEventListener('pointercancel', this.finishPointer);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('keydown', this.handleKeyDown);
    this.resizeObserver?.disconnect();
  }
}
