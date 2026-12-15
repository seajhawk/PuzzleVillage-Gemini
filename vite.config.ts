import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const now = new Date();
const pad2 = (n: number) => String(n).padStart(2, '0');
const buildVersion = `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}.${pad2(now.getHours())}${pad2(now.getMinutes())}`;

export default defineConfig({
  plugins: [react()],
  base: env?.VITE_BASE || '/',
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion),
  },
  server: {
    port: 3004,
  },
  preview: {
    port: 3004,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ['tests/**/*.test.{ts,mjs}'],
    environment: 'node',
  },
});
