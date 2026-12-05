/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE: '/' pro vlastní doménu, '/nazev-repozitare/' pro github.io/<repo>
export default defineConfig(() => ({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  build: { sourcemap: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
