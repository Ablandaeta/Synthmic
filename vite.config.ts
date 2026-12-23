/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  // Rutas relativas: el sitio vive en una subcarpeta (ablandaeta.github.io/Synthmic/).
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Se cargan bajo demanda; sin esto Vite los descubre tarde y recarga la página en desarrollo.
  optimizeDeps: {
    include: ['three', 'three/examples/jsm/exporters/GLTFExporter.js'],
  },

  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/Test/Setup.ts',
  },
})
