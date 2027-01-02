import { readFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * The picture a shared link shows, built to /link-preview.jpg with no hash in its name:
 * the pages give its whole address, which has to hold from one build to the next.
 */
const linkPreview = (): Plugin => ({
  name: 'link-preview',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'link-preview.jpg',
      source: readFileSync(
        path.resolve(import.meta.dirname, 'src/assets/link-preview.jpg'),
      ),
    })
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), linkPreview()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // Pipeline outputs (the coast mask tiles) are served as static files. They are built,
  // not committed: `npm run water -w pipeline`.
  publicDir: '../../build',
  // The other page is the index of sources, /sources, whose data is built by
  // `npm run sources -w pipeline`. The theme playground, /playground.html, is left out
  // of the build: `vite dev` serves any html file in this folder, so it is dev-only.
  build: {
    target: 'es2023',
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        sources: path.resolve(import.meta.dirname, 'sources.html'),
      },
    },
  },
  // Module workers in the engine.
  worker: { format: 'es' },
  server: { port: 5180 },
})
