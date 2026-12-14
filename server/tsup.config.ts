import { defineConfig } from 'tsup';

// Bundles the API into dist/index.js. @vr/shared is TypeScript source, so it is bundled in;
// everything else stays an external dependency resolved from node_modules at runtime.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@vr/shared'],
});
