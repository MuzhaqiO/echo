// Vite builds the game; Vitest (configured here too) runs tests/unit.
// base './' makes the build work at any path: GitHub Pages (/<repo>/), itch.io and Capacitor.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { host: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
