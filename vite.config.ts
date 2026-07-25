import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Project pages serve from https://<user>.github.io/cruce/
  base: command === 'build' ? '/cruce/' : '/',
  server: { port: 5180 },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));
