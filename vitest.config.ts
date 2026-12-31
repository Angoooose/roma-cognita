import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The explorer's own alias (apps/explorer/vite.config.ts), for the tests of its stores.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'apps/explorer/src') } },
})
