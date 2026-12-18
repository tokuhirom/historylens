import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { resolve } from 'path'
import preact from '@preact/preset-vite';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        dashboard: resolve(import.meta.dirname, 'src/dashboard.tsx'),
        background: resolve(import.meta.dirname, 'src/background.ts'),
        options: resolve(import.meta.dirname, 'src/options.tsx')
      },
      output: {
        entryFileNames: '[name].js'
      }
    }
  },
  plugins: [
    preact(),
    viteStaticCopy({
      // manifest.json and icons are copied from public/ by Vite itself.
      // Since vite-plugin-static-copy v4 the source directory structure is kept,
      // so strip it to put the HTML pages at the root where the manifest expects them.
      targets: [
        { src: 'src/dashboard.html', dest: '.', rename: { stripBase: true } },
        { src: 'src/options.html', dest: '.', rename: { stripBase: true } }
      ]
    })
  ]
})