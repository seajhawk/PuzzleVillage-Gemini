import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// Standard PNG CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(buf, width, height, x, y, r, g, b, a = 1) {
  if (x < 0 || y < 0 || x >= width || y >= height || a <= 0) return;
  const idx = (y * width + x) * 4;
  const dstA = buf[idx + 3] / 255;
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * a + buf[idx] * dstA * (1 - a)) / outA);
  buf[idx + 1] = Math.round((g * a + buf[idx + 1] * dstA * (1 - a)) / outA);
  buf[idx + 2] = Math.round((b * a + buf[idx + 2] * dstA * (1 - a)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function drawIcon(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.78 : 0.92;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Normalized [-1, 1] space
      const nx = ((px + 0.5) / size - 0.5) * 2;
      const ny = ((py + 0.5) / size - 0.5) * 2;

      // Rich walnut background (fills full square for maskable, rounded card for standard)
      const rad = maskable ? 0 : 0.32;
      let insideCard = true;
      if (!maskable) {
        const ax = Math.max(0, Math.abs(nx) - (0.94 - rad));
        const ay = Math.max(0, Math.abs(ny) - (0.94 - rad));
        insideCard = Math.hypot(ax, ay) <= rad;
      }
      if (!insideCard) continue;

      // Warm timber outer frame & golden inner trim
      const edgeDist = Math.max(Math.abs(nx), Math.abs(ny));
      if (!maskable && edgeDist > 0.86) {
        blendPixel(buf, size, size, px, py, 92, 58, 33, 1);
        continue;
      }
      if (!maskable && edgeDist > 0.81) {
        blendPixel(buf, size, size, px, py, 212, 160, 23, 1);
        continue;
      }

      // Scaled artwork space
      const x = nx / scale;
      const y = ny / scale;

      // Sky gradient
      const skyT = Math.max(0, Math.min(1, (y + 1) * 0.65));
      const skyR = Math.round(68 + skyT * 105);
      const skyG = Math.round(135 + skyT * 88);
      const skyB = Math.round(205 + skyT * 42);
      blendPixel(buf, size, size, px, py, skyR, skyG, skyB, 1);

      // Warm golden sun behind castle
      const sunD = Math.hypot(x - 0.42, y + 0.45);
      if (sunD < 0.25) {
        blendPixel(buf, size, size, px, py, 255, 224, 110, 1);
      } else if (sunD < 0.36) {
        blendPixel(buf, size, size, px, py, 255, 224, 110, (0.36 - sunD) / 0.11 * 0.4);
      }

      // Lush emerald village hill
      const hillY = 0.26 + Math.sin(x * 1.9) * 0.08 + x * x * 0.14;
      if (y > hillY) {
        const gT = Math.max(0, Math.min(1, (y - hillY) / 0.8));
        blendPixel(buf, size, size, px, py, Math.round(98 - gT * 32), Math.round(176 - gT * 52), Math.round(74 - gT * 24), 1);
        // Golden wheat field stripe on left
        if (x < -0.15 && y > hillY + 0.16 && y < hillY + 0.38) {
          blendPixel(buf, size, size, px, py, 235, 190, 58, 0.9);
        }
      }

      // Procedural Royal Castle silhouette in the center!
      const inLeftTower = x >= -0.52 && x <= -0.26 && y >= -0.26 && y <= 0.42;
      const inRightTower = x >= 0.26 && x <= 0.52 && y >= -0.26 && y <= 0.42;
      const inKeep = x >= -0.28 && x <= 0.28 && y >= -0.36 && y <= 0.42;
      const inWall = x >= -0.45 && x <= 0.45 && y >= 0.0 && y <= 0.42;

      if (inKeep || inLeftTower || inRightTower || inWall) {
        const shade = (inKeep ? 216 : 186) - Math.round(Math.max(0, x) * 26);
        blendPixel(buf, size, size, px, py, shade, shade - 6, shade - 14, 1);
      }

      // Battlements along top of keep
      if (y >= -0.44 && y <= -0.35 && x >= -0.28 && x <= 0.28) {
        const crenel = Math.floor((x + 0.28) / 0.112) % 2 === 0;
        if (crenel) blendPixel(buf, size, size, px, py, 218, 212, 202, 1);
      }

      // Conical royal blue roofs on flanking towers & central spire
      const inTri = (cx, baseY, halfW, h) => y <= baseY && y >= baseY - h && Math.abs(x - cx) <= halfW * ((y - (baseY - h)) / h);
      if (inTri(-0.39, -0.26, 0.18, 0.34) || inTri(0.39, -0.26, 0.18, 0.34) || inTri(0, -0.42, 0.22, 0.36)) {
        blendPixel(buf, size, size, px, py, 44, 88, 158, 1);
      }

      // Red pennant flag at spire peak
      if (x >= 0 && x <= 0.22 && y >= -0.84 && y <= -0.71) {
        const taper = 1 - x / 0.22;
        if (Math.abs(y + 0.775) <= 0.065 * taper) {
          blendPixel(buf, size, size, px, py, 218, 52, 52, 1);
        }
      }

      // Arched timber gate
      const inGateRect = x >= -0.13 && x <= 0.13 && y >= 0.16 && y <= 0.42;
      const inGateArch = Math.hypot(x, y - 0.16) <= 0.13 && y <= 0.16;
      if (inGateRect || inGateArch) {
        blendPixel(buf, size, size, px, py, 92, 54, 24, 1);
      }

      // Warm golden lit windows
      const inWin1 = Math.abs(x + 0.39) <= 0.05 && Math.abs(y + 0.06) <= 0.08;
      const inWin2 = Math.abs(x - 0.39) <= 0.05 && Math.abs(y + 0.06) <= 0.08;
      const inWin3 = Math.abs(x) <= 0.055 && Math.abs(y + 0.18) <= 0.08;
      if (inWin1 || inWin2 || inWin3) {
        blendPixel(buf, size, size, px, py, 255, 224, 96, 1);
      }
    }
  }

  return encodePng(size, size, buf);
}

const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
];

for (const [name, size, maskable] of targets) {
  const png = drawIcon(size, maskable);
  writeFileSync(path.join(outDir, name), png);
  console.log(`Generated public/icons/${name} (${png.length} bytes)`);
}
