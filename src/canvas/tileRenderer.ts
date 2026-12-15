import type { Tile, TileKind } from '../engine/types';

export interface TileVisualColors {
  bgTop: string;
  bgBottom: string;
  border: string;
  particle: string;
}

export const TILE_COLORS: Record<TileKind, TileVisualColors> = {
  grass: { bgTop: '#7fd15a', bgBottom: '#4b9e38', border: '#2e6b22', particle: '#7de052' },
  wheat: { bgTop: '#f5d76e', bgBottom: '#d49d27', border: '#8c6111', particle: '#f6d155' },
  chicken: { bgTop: '#fff3d6', bgBottom: '#e7c998', border: '#9c7848', particle: '#fff6e0' },
  pig: { bgTop: '#ffccd8', bgBottom: '#e592a8', border: '#9e4c64', particle: '#ffb3c7' },
  cow: { bgTop: '#f2ece1', bgBottom: '#c9bea9', border: '#5c4b39', particle: '#ffffff' },
  bush: { bgTop: '#4da85f', bgBottom: '#2d6e3f', border: '#1d4a29', particle: '#48b863' },
  tree: { bgTop: '#5ca953', bgBottom: '#356d33', border: '#244720', particle: '#6ec45a' },
  ancient_tree: { bgTop: '#4e8a47', bgBottom: '#2b532f', border: '#d4a017', particle: '#f5cf5b' },
  rat: { bgTop: '#8f7d6e', bgBottom: '#594b40', border: '#3a2c24', particle: '#a89383' },
  wolf: { bgTop: '#6e8196', bgBottom: '#3e4c5e', border: '#222b38', particle: '#91a9c4' },
  bandit: { bgTop: '#854646', bgBottom: '#4d2424', border: '#2b1010', particle: '#c95353' },

  dirt: { bgTop: '#9c714d', bgBottom: '#6d4a2e', border: '#472d1a', particle: '#a87c56' },
  stone: { bgTop: '#949aa3', bgBottom: '#636a73', border: '#3e434a', particle: '#aeb5bf' },
  coal: { bgTop: '#575b63', bgBottom: '#2e3138', border: '#1a1c21', particle: '#45484f' },
  iron: { bgTop: '#7f93a8', bgBottom: '#4d6073', border: '#2d3a47', particle: '#9db5cf' },
  silver: { bgTop: '#dce6f2', bgBottom: '#9db1c7', border: '#5e728a', particle: '#eef6ff' },
  gold_ore: { bgTop: '#73654a', bgBottom: '#4a3d27', border: '#d4a017', particle: '#ffd54a' },
  gem: { bgTop: '#3e3059', bgBottom: '#221736', border: '#61f2c9', particle: '#57ffd5' },
  chest: { bgTop: '#a86f34', bgBottom: '#6b3e14', border: '#f0bd42', particle: '#ffcf4d' },
  boulder: { bgTop: '#6e6a65', bgBottom: '#423f3b', border: '#262421', particle: '#8c867f' },
  gas: { bgTop: '#486e3b', bgBottom: '#253d1e', border: '#75e846', particle: '#80ff4d' },
};

const spriteCache = new Map<string, HTMLCanvasElement>();

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderBaseTileArtwork(ctx: CanvasRenderingContext2D, kind: TileKind, size: number): void {
  const pad = size * 0.05;
  const w = size - pad * 2;
  const r = size * 0.17;
  const c = TILE_COLORS[kind];

  // Tile card gradient background
  const grad = ctx.createLinearGradient(0, pad, 0, size - pad);
  grad.addColorStop(0, c.bgTop);
  grad.addColorStop(1, c.bgBottom);

  drawRoundedRect(ctx, pad, pad, w, w, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner top highlight bevel
  ctx.save();
  drawRoundedRect(ctx, pad + 1.5, pad + 1.5, w - 3, w * 0.45, r * 0.85);
  const sheen = ctx.createLinearGradient(0, pad, 0, pad + w * 0.45);
  sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.restore();

  // Outer border
  drawRoundedRect(ctx, pad, pad, w, w, r);
  ctx.lineWidth = Math.max(1.5, size * 0.038);
  ctx.strokeStyle = c.border;
  ctx.stroke();

  const cx = size * 0.5;
  const cy = size * 0.52;
  const s = size * 0.36;

  ctx.save();
  ctx.translate(cx, cy);

  switch (kind) {
    case 'grass': {
      ctx.lineCap = 'round';
      const blades = [
        [-0.55, 0.55, -0.7, -0.35],
        [-0.25, 0.6, -0.3, -0.6],
        [0.0, 0.62, 0.05, -0.72],
        [0.28, 0.6, 0.38, -0.52],
        [0.55, 0.55, 0.72, -0.25],
      ];
      ctx.strokeStyle = '#1f5e16';
      ctx.lineWidth = s * 0.24;
      for (const [x1, y1, x2, y2] of blades) {
        ctx.beginPath();
        ctx.moveTo(x1 * s, y1 * s);
        ctx.quadraticCurveTo((x1 + x2) * 0.42 * s, 0, x2 * s, y2 * s);
        ctx.stroke();
      }
      ctx.strokeStyle = '#b4f272';
      ctx.lineWidth = s * 0.12;
      for (const [x1, y1, x2, y2] of blades) {
        ctx.beginPath();
        ctx.moveTo(x1 * s, y1 * s);
        ctx.quadraticCurveTo((x1 + x2) * 0.42 * s, 0, x2 * s, y2 * s);
        ctx.stroke();
      }
      // Tiny white clover blossom
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(-0.35 * s, 0.22 * s, s * 0.14, 0, Math.PI * 2);
      ctx.arc(0.42 * s, 0.15 * s, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'wheat': {
      // Three golden wheat stalks tied with a rustic ribbon
      const stalks = [-0.45, 0, 0.45];
      for (const ox of stalks) {
        ctx.strokeStyle = '#8c5a0d';
        ctx.lineWidth = s * 0.13;
        ctx.beginPath();
        ctx.moveTo(ox * s * 0.45, 0.75 * s);
        ctx.quadraticCurveTo(ox * s * 0.8, 0, ox * s * 1.05, -0.68 * s);
        ctx.stroke();

        // Grain kernels
        for (let k = -3; k <= 1; k++) {
          const ky = k * 0.2 * s - 0.12 * s;
          const kx = ox * s * (0.85 - k * 0.06);
          ctx.fillStyle = '#fff0a3';
          ctx.strokeStyle = '#99640b';
          ctx.lineWidth = s * 0.05;
          ctx.beginPath();
          ctx.ellipse(kx - 0.1 * s, ky, s * 0.12, s * 0.07, -0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(kx + 0.1 * s, ky, s * 0.12, s * 0.07, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      // Red harvest tie band
      ctx.fillStyle = '#b8352a';
      ctx.fillRect(-0.38 * s, 0.3 * s, 0.76 * s, 0.16 * s);
      break;
    }

    case 'chicken': {
      // Plump hen silhouette
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#8a6f4e';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.ellipse(0.05 * s, 0.22 * s, 0.62 * s, 0.48 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.arc(-0.28 * s, -0.25 * s, 0.34 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Red comb
      ctx.fillStyle = '#d9362b';
      ctx.beginPath();
      ctx.arc(-0.38 * s, -0.56 * s, 0.13 * s, 0, Math.PI * 2);
      ctx.arc(-0.22 * s, -0.6 * s, 0.14 * s, 0, Math.PI * 2);
      ctx.arc(-0.08 * s, -0.52 * s, 0.11 * s, 0, Math.PI * 2);
      ctx.fill();
      // Beak
      ctx.fillStyle = '#f59f1d';
      ctx.beginPath();
      ctx.moveTo(-0.56 * s, -0.28 * s);
      ctx.lineTo(-0.85 * s, -0.18 * s);
      ctx.lineTo(-0.54 * s, -0.1 * s);
      ctx.closePath();
      ctx.fill();
      // Wing accent
      ctx.strokeStyle = '#d4bc96';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.arc(0.18 * s, 0.25 * s, 0.3 * s, 0.2, Math.PI - 0.3);
      ctx.stroke();
      // Eye
      ctx.fillStyle = '#24180e';
      ctx.beginPath();
      ctx.arc(-0.34 * s, -0.28 * s, 0.075 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'pig': {
      // Ears
      ctx.fillStyle = '#f28aa6';
      ctx.strokeStyle = '#993d57';
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.ellipse(-0.52 * s, -0.45 * s, 0.24 * s, 0.3 * s, -0.5, 0, Math.PI * 2);
      ctx.ellipse(0.52 * s, -0.45 * s, 0.24 * s, 0.3 * s, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round face
      ctx.fillStyle = '#ffb3c7';
      ctx.beginPath();
      ctx.arc(0, 0.05 * s, 0.68 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Snout
      ctx.fillStyle = '#f27c9c';
      ctx.beginPath();
      ctx.ellipse(0, 0.22 * s, 0.36 * s, 0.24 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Nostrils & eyes
      ctx.fillStyle = '#6e2239';
      ctx.beginPath();
      ctx.ellipse(-0.12 * s, 0.22 * s, 0.06 * s, 0.09 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(0.12 * s, 0.22 * s, 0.06 * s, 0.09 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24180e';
      ctx.beginPath();
      ctx.arc(-0.28 * s, -0.15 * s, 0.08 * s, 0, Math.PI * 2);
      ctx.arc(0.28 * s, -0.15 * s, 0.08 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cow': {
      // Horns
      ctx.fillStyle = '#e8d39b';
      ctx.strokeStyle = '#6e5735';
      ctx.lineWidth = s * 0.07;
      ctx.beginPath();
      ctx.ellipse(-0.52 * s, -0.54 * s, 0.14 * s, 0.26 * s, -0.6, 0, Math.PI * 2);
      ctx.ellipse(0.52 * s, -0.54 * s, 0.14 * s, 0.26 * s, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // White head with cow spot
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#3b3026';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.ellipse(0, -0.02 * s, 0.64 * s, 0.58 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Black spot
      ctx.fillStyle = '#2e2925';
      ctx.beginPath();
      ctx.ellipse(0.28 * s, -0.22 * s, 0.26 * s, 0.22 * s, 0.4, 0, Math.PI * 2);
      ctx.fill();
      // Rosy muzzle
      ctx.fillStyle = '#f2b8b5';
      ctx.beginPath();
      ctx.ellipse(0, 0.34 * s, 0.52 * s, 0.3 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Nostrils & eyes
      ctx.fillStyle = '#5c3432';
      ctx.beginPath();
      ctx.arc(-0.18 * s, 0.34 * s, 0.07 * s, 0, Math.PI * 2);
      ctx.arc(0.18 * s, 0.34 * s, 0.07 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f1914';
      ctx.beginPath();
      ctx.arc(-0.26 * s, -0.1 * s, 0.08 * s, 0, Math.PI * 2);
      ctx.arc(0.26 * s, -0.1 * s, 0.08 * s, 0, Math.PI * 2);
      ctx.fill();
      // Golden cowbell
      ctx.fillStyle = '#f5c233';
      ctx.beginPath();
      ctx.arc(0, 0.68 * s, 0.15 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bush': {
      ctx.fillStyle = '#256936';
      ctx.strokeStyle = '#154221';
      ctx.lineWidth = s * 0.09;
      const puffs = [
        [-0.38, 0.2, 0.4],
        [0.38, 0.2, 0.4],
        [0, -0.15, 0.48],
        [-0.2, -0.05, 0.36],
        [0.24, -0.02, 0.36],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#5bd174';
      ctx.beginPath();
      ctx.arc(-0.1 * s, -0.22 * s, 0.28 * s, 0, Math.PI * 2);
      ctx.fill();
      // Bright red berries
      ctx.fillStyle = '#e83838';
      for (const [bx, by] of [
        [-0.35, 0.12],
        [0.05, -0.18],
        [0.36, 0.08],
        [-0.08, 0.32],
      ]) {
        ctx.beginPath();
        ctx.arc(bx * s, by * s, 0.1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'tree': {
      // Trunk
      ctx.fillStyle = '#7a4b25';
      ctx.strokeStyle = '#472a12';
      ctx.lineWidth = s * 0.08;
      ctx.fillRect(-0.18 * s, 0.15 * s, 0.36 * s, 0.62 * s);
      ctx.strokeRect(-0.18 * s, 0.15 * s, 0.36 * s, 0.62 * s);
      // Canopy
      ctx.fillStyle = '#368a39';
      ctx.strokeStyle = '#1e5220';
      for (const [px, py, pr] of [
        [-0.38, -0.05, 0.38],
        [0.38, -0.05, 0.38],
        [0, -0.35, 0.46],
      ]) {
        ctx.beginPath();
        ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#73cc58';
      ctx.beginPath();
      ctx.arc(-0.12 * s, -0.4 * s, 0.26 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ancient_tree': {
      // Sturdy twisted trunk
      ctx.fillStyle = '#693c1e';
      ctx.strokeStyle = '#381e0c';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.34 * s, 0.78 * s);
      ctx.quadraticCurveTo(-0.18 * s, 0.3 * s, -0.22 * s, -0.05 * s);
      ctx.lineTo(0.22 * s, -0.05 * s);
      ctx.quadraticCurveTo(0.18 * s, 0.3 * s, 0.34 * s, 0.78 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Golden-tipped elder foliage
      ctx.fillStyle = '#2c6e3b';
      ctx.strokeStyle = '#f0bf3a';
      ctx.lineWidth = s * 0.08;
      for (const [px, py, pr] of [
        [-0.45, -0.1, 0.42],
        [0.45, -0.1, 0.42],
        [0, -0.42, 0.52],
      ]) {
        ctx.beginPath();
        ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Golden blossoms
      ctx.fillStyle = '#ffe373';
      for (const [gx, gy] of [
        [0, -0.52],
        [-0.36, -0.18],
        [0.36, -0.14],
        [0.05, -0.15],
      ]) {
        ctx.beginPath();
        ctx.arc(gx * s, gy * s, 0.11 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'rat': {
      // Ears
      ctx.fillStyle = '#d4969e';
      ctx.strokeStyle = '#473a32';
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.arc(-0.46 * s, -0.35 * s, 0.25 * s, 0, Math.PI * 2);
      ctx.arc(0.46 * s, -0.35 * s, 0.25 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointed head
      ctx.fillStyle = '#75665c';
      ctx.beginPath();
      ctx.moveTo(0, 0.65 * s);
      ctx.quadraticCurveTo(-0.72 * s, 0.05 * s, -0.42 * s, -0.35 * s);
      ctx.quadraticCurveTo(0, -0.55 * s, 0.42 * s, -0.35 * s);
      ctx.quadraticCurveTo(0.72 * s, 0.05 * s, 0, 0.65 * s);
      ctx.fill();
      ctx.stroke();
      // Glowing red eyes & pink nose
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(-0.2 * s, -0.05 * s, 0.09 * s, 0, Math.PI * 2);
      ctx.arc(0.2 * s, -0.05 * s, 0.09 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f28da2';
      ctx.beginPath();
      ctx.arc(0, 0.54 * s, 0.12 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'wolf': {
      // Pointed wolf ears
      ctx.fillStyle = '#4e5d70';
      ctx.strokeStyle = '#1b222c';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.56 * s, -0.15 * s);
      ctx.lineTo(-0.48 * s, -0.78 * s);
      ctx.lineTo(-0.12 * s, -0.4 * s);
      ctx.moveTo(0.56 * s, -0.15 * s);
      ctx.lineTo(0.48 * s, -0.78 * s);
      ctx.lineTo(0.12 * s, -0.4 * s);
      ctx.fill();
      ctx.stroke();
      // Angular wolf head
      ctx.beginPath();
      ctx.moveTo(0, 0.72 * s);
      ctx.lineTo(-0.62 * s, 0.02 * s);
      ctx.lineTo(-0.45 * s, -0.44 * s);
      ctx.lineTo(0.45 * s, -0.44 * s);
      ctx.lineTo(0.62 * s, 0.02 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Fierce amber eyes
      ctx.fillStyle = '#ffbf2b';
      ctx.beginPath();
      ctx.ellipse(-0.24 * s, -0.1 * s, 0.12 * s, 0.07 * s, 0.25, 0, Math.PI * 2);
      ctx.ellipse(0.24 * s, -0.1 * s, 0.12 * s, 0.07 * s, -0.25, 0, Math.PI * 2);
      ctx.fill();
      // Fangs
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-0.22 * s, 0.35 * s);
      ctx.lineTo(-0.14 * s, 0.56 * s);
      ctx.lineTo(-0.06 * s, 0.35 * s);
      ctx.moveTo(0.06 * s, 0.35 * s);
      ctx.lineTo(0.14 * s, 0.56 * s);
      ctx.lineTo(0.22 * s, 0.35 * s);
      ctx.fill();
      break;
    }

    case 'bandit': {
      // Hooded cloak
      ctx.fillStyle = '#332626';
      ctx.strokeStyle = '#140c0c';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.arc(0, 0.05 * s, 0.68 * s, Math.PI, 0);
      ctx.lineTo(0.72 * s, 0.68 * s);
      ctx.lineTo(-0.72 * s, 0.68 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crimson mask
      ctx.fillStyle = '#b82828';
      ctx.fillRect(-0.5 * s, 0.02 * s, 1.0 * s, 0.42 * s);
      // Narrow glinting eyes
      ctx.fillStyle = '#ffe38a';
      ctx.fillRect(-0.34 * s, -0.18 * s, 0.22 * s, 0.11 * s);
      ctx.fillRect(0.12 * s, -0.18 * s, 0.22 * s, 0.11 * s);
      break;
    }

    case 'dirt': {
      ctx.fillStyle = '#b88a62';
      for (const [dx, dy, rx, ry] of [
        [-0.36, -0.24, 0.24, 0.16],
        [0.32, 0.2, 0.28, 0.18],
        [-0.22, 0.36, 0.2, 0.14],
        [0.26, -0.34, 0.18, 0.13],
      ]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, rx * s, ry * s, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#52341d';
      for (const [px, py] of [
        [-0.08, 0.04],
        [0.44, -0.06],
        [-0.44, 0.12],
      ]) {
        ctx.beginPath();
        ctx.arc(px * s, py * s, 0.09 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'stone': {
      ctx.fillStyle = '#adb4bf';
      ctx.strokeStyle = '#474d54';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.56 * s, -0.3 * s);
      ctx.lineTo(-0.15 * s, -0.62 * s);
      ctx.lineTo(0.48 * s, -0.44 * s);
      ctx.lineTo(0.68 * s, 0.14 * s);
      ctx.lineTo(0.28 * s, 0.62 * s);
      ctx.lineTo(-0.48 * s, 0.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Facet highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(-0.48 * s, -0.26 * s);
      ctx.lineTo(-0.14 * s, -0.54 * s);
      ctx.lineTo(0.36 * s, -0.38 * s);
      ctx.lineTo(-0.02 * s, -0.04 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'coal': {
      ctx.fillStyle = '#222429';
      ctx.strokeStyle = '#0d0e12';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.55 * s, 0.45 * s);
      ctx.lineTo(-0.62 * s, -0.15 * s);
      ctx.lineTo(-0.1 * s, -0.65 * s);
      ctx.lineTo(0.55 * s, -0.3 * s);
      ctx.lineTo(0.62 * s, 0.35 * s);
      ctx.lineTo(0.05 * s, 0.65 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glossy facets
      ctx.fillStyle = '#606675';
      ctx.beginPath();
      ctx.moveTo(-0.1 * s, -0.55 * s);
      ctx.lineTo(0.38 * s, -0.24 * s);
      ctx.lineTo(0.02 * s, -0.02 * s);
      ctx.lineTo(-0.44 * s, -0.14 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'iron': {
      // Metallic ingot/nuggets
      ctx.fillStyle = '#c4d4e3';
      ctx.strokeStyle = '#334659';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.64 * s, 0.34 * s);
      ctx.lineTo(-0.34 * s, -0.44 * s);
      ctx.lineTo(0.38 * s, -0.44 * s);
      ctx.lineTo(0.66 * s, 0.34 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#738ca6';
      ctx.beginPath();
      ctx.moveTo(-0.6 * s, 0.34 * s);
      ctx.lineTo(-0.1 * s, 0.02 * s);
      ctx.lineTo(0.62 * s, 0.34 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'silver': {
      ctx.fillStyle = '#f2f8ff';
      ctx.strokeStyle = '#536c87';
      ctx.lineWidth = s * 0.09;
      // Twin shining silver bars/crystals
      ctx.beginPath();
      ctx.moveTo(-0.66 * s, 0.38 * s);
      ctx.lineTo(-0.4 * s, -0.46 * s);
      ctx.lineTo(0.1 * s, -0.46 * s);
      ctx.lineTo(0.28 * s, 0.38 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.15 * s, 0.56 * s);
      ctx.lineTo(0.08 * s, -0.22 * s);
      ctx.lineTo(0.56 * s, -0.22 * s);
      ctx.lineTo(0.72 * s, 0.56 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'gold_ore': {
      // Dark rock host + gleaming gold veins
      ctx.fillStyle = '#473e33';
      ctx.strokeStyle = '#241e17';
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0.06 * s, 0.65 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffcf33';
      ctx.strokeStyle = '#996600';
      ctx.lineWidth = s * 0.06;
      for (const [gx, gy, gr] of [
        [-0.25, -0.18, 0.25],
        [0.28, -0.04, 0.22],
        [-0.08, 0.3, 0.24],
        [0.12, -0.35, 0.14],
      ]) {
        ctx.beginPath();
        ctx.arc(gx * s, gy * s, gr * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'gem': {
      // Brilliant cut royal emerald-cyan gemstone
      ctx.fillStyle = '#2be6b4';
      ctx.strokeStyle = '#0e6953';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(0, -0.74 * s);
      ctx.lineTo(0.62 * s, -0.18 * s);
      ctx.lineTo(0, 0.74 * s);
      ctx.lineTo(-0.62 * s, -0.18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Inner top facet
      ctx.fillStyle = '#a8ffe7';
      ctx.beginPath();
      ctx.moveTo(0, -0.62 * s);
      ctx.lineTo(0.32 * s, -0.18 * s);
      ctx.lineTo(0, 0.05 * s);
      ctx.lineTo(-0.32 * s, -0.18 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'chest': {
      // Oak chest body
      ctx.fillStyle = '#8f4f1c';
      ctx.strokeStyle = '#3d1e07';
      ctx.lineWidth = s * 0.09;
      drawRoundedRect(ctx, -0.66 * s, -0.48 * s, 1.32 * s, 1.04 * s, 0.16 * s);
      ctx.fill();
      ctx.stroke();
      // Brass straps
      ctx.fillStyle = '#f2be35';
      ctx.fillRect(-0.66 * s, -0.06 * s, 1.32 * s, 0.16 * s);
      ctx.fillRect(-0.44 * s, -0.48 * s, 0.14 * s, 1.04 * s);
      ctx.fillRect(0.3 * s, -0.48 * s, 0.14 * s, 1.04 * s);
      // Keyhole clasp
      ctx.fillStyle = '#ffe57f';
      ctx.strokeStyle = '#704b08';
      ctx.lineWidth = s * 0.06;
      drawRoundedRect(ctx, -0.16 * s, -0.14 * s, 0.32 * s, 0.38 * s, 0.08 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b1b09';
      ctx.beginPath();
      ctx.arc(0, 0.02 * s, 0.06 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'boulder': {
      ctx.fillStyle = '#57534e';
      ctx.strokeStyle = '#1f1d1b';
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.moveTo(-0.72 * s, 0.42 * s);
      ctx.lineTo(-0.66 * s, -0.34 * s);
      ctx.lineTo(-0.1 * s, -0.72 * s);
      ctx.lineTo(0.56 * s, -0.48 * s);
      ctx.lineTo(0.74 * s, 0.24 * s);
      ctx.lineTo(0.24 * s, 0.68 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Jagged crack
      ctx.strokeStyle = '#242220';
      ctx.lineWidth = s * 0.08;
      ctx.beginPath();
      ctx.moveTo(-0.22 * s, -0.38 * s);
      ctx.lineTo(0.06 * s, -0.04 * s);
      ctx.lineTo(-0.12 * s, 0.3 * s);
      ctx.stroke();
      break;
    }

    case 'gas': {
      ctx.fillStyle = 'rgba(118, 232, 67, 0.72)';
      ctx.strokeStyle = '#33751a';
      ctx.lineWidth = s * 0.07;
      for (const [gx, gy, gr] of [
        [-0.32, 0.12, 0.38],
        [0.32, 0.16, 0.36],
        [0, -0.18, 0.44],
      ]) {
        ctx.beginPath();
        ctx.arc(gx * s, gy * s, gr * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Skull-like warning bubbles
      ctx.fillStyle = '#dbff9e';
      ctx.beginPath();
      ctx.arc(-0.16 * s, -0.14 * s, 0.11 * s, 0, Math.PI * 2);
      ctx.arc(0.2 * s, 0.08 * s, 0.09 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function getCachedSprite(kind: TileKind, pixelSize: number): HTMLCanvasElement {
  const qSize = Math.max(32, Math.round(pixelSize / 4) * 4);
  const key = `${kind}@${qSize}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const off = document.createElement('canvas');
  off.width = qSize;
  off.height = qSize;
  const ctx = off.getContext('2d');
  if (ctx) {
    renderBaseTileArtwork(ctx, kind, qSize);
  }
  spriteCache.set(key, off);
  return off;
}

export interface DrawTileOptions {
  x: number;
  y: number;
  size: number;
  dpr: number;
  timeSec: number;
  reducedMotion: boolean;
  selected: boolean;
  chainColor?: string;
  toolTargetHighlight?: boolean;
  focused?: boolean;
  scale?: number;
  alpha?: number;
}

export function drawTile(ctx: CanvasRenderingContext2D, tile: Tile, opts: DrawTileOptions): void {
  const { x, y, size, dpr, timeSec, reducedMotion, selected, chainColor, toolTargetHighlight, focused } = opts;
  const scale = opts.scale ?? (selected ? 1.07 : 1.0);
  const alpha = opts.alpha ?? 1;

  const sprite = getCachedSprite(tile.kind, Math.ceil(size * dpr));

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + size * 0.5, y + size * 0.5);

  // Subtle idle motion (sway / bob / shimmer) when reducedMotion is off
  let idleScaleX = scale;
  let idleScaleY = scale;
  let idleRot = 0;
  if (!reducedMotion && !tile.frozen) {
    const phase = timeSec * 2.4 + (tile.id % 17) * 0.7;
    if (tile.kind === 'wheat' || tile.kind === 'grass' || tile.kind === 'ancient_tree') {
      idleRot = Math.sin(phase) * 0.028;
    } else if (tile.kind === 'gas') {
      idleScaleX *= 1 + Math.sin(phase * 1.4) * 0.035;
      idleScaleY *= 1 + Math.cos(phase * 1.4) * 0.035;
    } else if (tile.kind === 'chicken' || tile.kind === 'pig' || tile.kind === 'cow') {
      idleScaleY *= 1 + Math.sin(phase * 1.1) * 0.022;
    }
  }

  ctx.rotate(idleRot);
  ctx.scale(idleScaleX, idleScaleY);

  // Draw cached crisp sprite
  ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);

  // Animated shimmer glint for Gem / Gold Ore / Silver / Ancient Tree
  if (!reducedMotion && (tile.kind === 'gem' || tile.kind === 'gold_ore' || tile.kind === 'silver' || tile.kind === 'ancient_tree')) {
    const sparkle = (Math.sin(timeSec * 3.8 + tile.id * 1.3) + 1) * 0.5;
    if (sparkle > 0.72) {
      const a = (sparkle - 0.72) / 0.28;
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#ffffff';
      const sx = -size * 0.16;
      const sy = -size * 0.18;
      const sr = size * 0.12 * a;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.3, sy - sr * 0.3);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.3, sy + sr * 0.3);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.3, sy + sr * 0.3);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.3, sy - sr * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Winter Frozen ice overlay
  if (tile.frozen) {
    const pad = size * 0.05;
    const w = size - pad * 2;
    drawRoundedRect(ctx, -size * 0.5 + pad, -size * 0.5 + pad, w, w, size * 0.17);
    ctx.fillStyle = 'rgba(170, 232, 255, 0.45)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.055);
    ctx.strokeStyle = '#ccf4ff';
    ctx.stroke();

    // Diagonal frost glare
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = size * 0.04;
    ctx.beginPath();
    ctx.moveTo(-size * 0.24, -size * 0.28);
    ctx.lineTo(-size * 0.04, -size * 0.08);
    ctx.moveTo(size * 0.06, -size * 0.24);
    ctx.lineTo(size * 0.24, -size * 0.06);
    ctx.stroke();
  }

  // Active chain selection glow ring
  if (selected) {
    const pad = size * 0.04;
    const w = size - pad * 2;
    drawRoundedRect(ctx, -size * 0.5 + pad, -size * 0.5 + pad, w, w, size * 0.18);
    ctx.lineWidth = Math.max(2.5, size * 0.065);
    ctx.strokeStyle = chainColor ?? '#ffe57f';
    ctx.stroke();
  }

  // Tool targeting highlight
  if (toolTargetHighlight) {
    const pulse = reducedMotion ? 0.8 : 0.55 + Math.sin(timeSec * 6) * 0.35;
    const pad = size * 0.06;
    const w = size - pad * 2;
    drawRoundedRect(ctx, -size * 0.5 + pad, -size * 0.5 + pad, w, w, size * 0.16);
    ctx.strokeStyle = `rgba(255, 224, 92, ${pulse})`;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Keyboard focus ring
  if (focused) {
    const pad = size * 0.03;
    const w = size - pad * 2;
    drawRoundedRect(ctx, -size * 0.5 + pad, -size * 0.5 + pad, w, w, size * 0.18);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // HP pips for Hazards (Rat/Wolf/Bandit/Boulder)
  if (tile.maxHp && tile.maxHp > 0 && tile.hp !== undefined) {
    const pipR = Math.max(2.5, size * 0.06);
    const totalW = tile.maxHp * pipR * 2.5;
    const startX = -totalW * 0.5 + pipR * 1.25;
    const py = -size * 0.34;
    for (let i = 0; i < tile.maxHp; i++) {
      ctx.beginPath();
      ctx.arc(startX + i * pipR * 2.5, py, pipR, 0, Math.PI * 2);
      ctx.fillStyle = i < tile.hp ? '#ff4747' : 'rgba(20,10,10,0.6)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Lock pips for Treasure Chests
  if (tile.kind === 'chest' && tile.maxLockHits && tile.lockHits !== undefined) {
    const pipR = Math.max(2.5, size * 0.058);
    const totalW = tile.maxLockHits * pipR * 2.5;
    const startX = -totalW * 0.5 + pipR * 1.25;
    const py = -size * 0.34;
    for (let i = 0; i < tile.maxLockHits; i++) {
      ctx.beginPath();
      ctx.arc(startX + i * pipR * 2.5, py, pipR, 0, Math.PI * 2);
      ctx.fillStyle = i < tile.lockHits ? '#ffd54a' : 'rgba(30,20,5,0.55)';
      ctx.fill();
      ctx.strokeStyle = '#3d2407';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Hazard countdown pill (bottom-right)
  if (tile.countdown !== undefined && tile.countdown > 0) {
    const br = Math.max(7, size * 0.14);
    const bx = size * 0.3;
    const by = size * 0.3;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = tile.countdown <= 1 ? '#d92b2b' : '#2b1e16';
    ctx.fill();
    ctx.strokeStyle = '#f5dfb3';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(br * 1.25)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(tile.countdown), bx, by + 0.5);
  }

  ctx.restore();
}
