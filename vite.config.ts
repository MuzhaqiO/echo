// Vite builds the game; Vitest (configured here too) runs tests/unit.
// base './' makes the build work at any path: GitHub Pages (/<repo>/), itch.io and Capacitor.
import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

/** The commit a build is made from (shown in Settings): GitHub's on CI, else the local one. */
function buildId(): string {
  const sha = process.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { host: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
