import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5180, open: true },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
