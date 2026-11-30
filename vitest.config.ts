/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'html'],
      // Count every source file, including ones no test imports, so the numbers are honest.
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      exclude: [
        'node_modules/',
        'src/test/',
        'src/types/',
        'src/main.jsx',
        '**/*.test.*',
        '**/__tests__/**',
        '**/*.d.ts',
        '**/*.config.*',
        'dist/',
        'coverage/',
      ],
      // Ratchet: set just below the current numbers so coverage can't silently drop.
      // Raise these as tests are added.
      thresholds: {
        statements: 65,
        branches: 55,
        functions: 61,
        lines: 68,
      },
    },
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: ['node_modules', 'dist', '.idea', '.git', '.cache'],
    testTimeout: 10000,
    hookTimeout: 10000,
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@/components': resolve(import.meta.dirname, './src/components'),
      '@/hooks': resolve(import.meta.dirname, './src/hooks'),
      '@/services': resolve(import.meta.dirname, './src/services'),
      '@/utils': resolve(import.meta.dirname, './src/utils'),
      '@/types': resolve(import.meta.dirname, './src/types'),
      '@/test': resolve(import.meta.dirname, './src/test'),
    },
  },
});