import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  build: { target: 'es2023', outDir: 'build/page', emptyOutDir: true },
  worker: { format: 'es' },
  plugins: [
    {
      // The engine keeps its city material to itself; the test page draws with it.
      name: 'let-out-material',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith(path.join('rome', 'ModelLayer.ts')))
          return `${code}\nexport { material }\n`
      },
    },
  ],
})
