import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// Content-Security-Policy for production builds. GitHub Pages cannot set response
// headers, so it is delivered via a <meta> tag. Applied only at build time because
// the dev server needs inline scripts for React Refresh.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "connect-src 'self' https://site.api.espn.com https://api.openligadb.de",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

const cspPlugin = () => ({
  name: 'inject-csp-meta',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
      injectTo: 'head-prepend',
    },
  ],
})

// https://vitejs.dev/config/
export default defineConfig({
  base: '/sport-results/',
  plugins: [react(), cspPlugin()],
  server: {
    port: 5173,
    open: true
  },
  build: {
    // Enable code splitting and tree shaking
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor';
          }
          if (id.includes('node_modules/@hello-pangea/dnd')) {
            return 'ui';
          }
        },
      },
    },
    // Optimize chunk size
    chunkSizeWarningLimit: 1000,
    // Enable source maps for debugging
    sourcemap: true,
    // Minify for production
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@/components': resolve(import.meta.dirname, './src/components'),
      '@/hooks': resolve(import.meta.dirname, './src/hooks'),
      '@/services': resolve(import.meta.dirname, './src/services'),
      '@/utils': resolve(import.meta.dirname, './src/utils'),
      '@/types': resolve(import.meta.dirname, './src/types'),
    },
  },
  // Optimize dependencies
  optimizeDeps: {
    include: ['react', 'react-dom', '@hello-pangea/dnd'],
    exclude: ['@vitejs/plugin-react'],
  },
})