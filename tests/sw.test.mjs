import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REQUIRED_FILES, SW_FILE, generateWorker, normalizeBase } from '../scripts/sw-lib.mjs';

function makeFakeDist(base = '/') {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pv-sw-test-'));
  mkdirSync(path.join(dir, 'icons'), { recursive: true });
  mkdirSync(path.join(dir, 'assets'), { recursive: true });
  writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'console.log("pv");');
  writeFileSync(path.join(dir, 'manifest.webmanifest'), '{"name":"Puzzle Village"}');
  for (const f of REQUIRED_FILES) {
    if (f === 'index.html' || f === 'manifest.webmanifest') continue;
    writeFileSync(path.join(dir, f), 'PNG');
  }
  const norm = normalizeBase(base);
  writeFileSync(
    path.join(dir, 'index.html'),
    `<link rel="manifest" href="./manifest.webmanifest"><script src="${norm}assets/index-abc123.js"></script>`,
  );
  return dir;
}

describe('manifest.webmanifest & service worker generator (subpath isolation)', () => {
  it('omits explicit manifest id and uses relative subpath-safe URLs', () => {
    const raw = readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8');
    const manifest = JSON.parse(raw);
    expect(manifest.name).toBe('Puzzle Village');
    expect(manifest.short_name).toBe('Puzzle Village');
    expect('id' in manifest).toBe(false);
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('./icons/')).toBe(true);
    }
  });

  it('normalizes bases and builds deterministic subpath-scoped service workers', async () => {
    expect(normalizeBase('')).toBe('/');
    expect(normalizeBase('pvg')).toBe('/pvg/');
    expect(normalizeBase('/pvg/')).toBe('/pvg/');
    expect(normalizeBase('/PuzzleVillage-Gemini/')).toBe('/PuzzleVillage-Gemini/');

    const distDir = makeFakeDist('/pvg/');
    try {
      const tpl = path.resolve('scripts/sw-template.js');
      const r1 = await generateWorker(distDir, tpl, '/pvg/');
      const r2 = await generateWorker(distDir, tpl, '/pvg/');
      expect(r1.version).toBe(r2.version);
      expect(r1.base).toBe('/pvg/');
      expect(r1.count).toBeGreaterThanOrEqual(7);

      const swSource = readFileSync(path.join(distDir, SW_FILE), 'utf8');
      expect(swSource).toContain("const PV_BASE = '/pvg/';");
      expect(swSource).toContain("const CACHE_PREFIX = 'pv-scope-app:' + encodeURIComponent(PV_BASE) + ':';");
      expect(swSource).toContain('/pvg/index.html');
      expect(swSource).toContain('/pvg/assets/index-abc123.js');
      expect(swSource).not.toContain('ga-scope-app');
    } finally {
      rmSync(distDir, { recursive: true, force: true });
    }
  });
});
