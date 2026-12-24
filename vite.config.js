import fs from 'node:fs'
import process from 'node:process'
import path from 'node:path'

import { sentryVitePlugin } from '@sentry/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/**
 * Deletes every *.map file from dist after the build (and after the Sentry
 * upload, which runs earlier, in writeBundle), so source maps are never
 * served publicly, even when an upload failed.
 */
function removeSourceMaps() {
  let outDir = 'dist'
  return {
    name: 'nivibox-remove-source-maps',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir) },
    closeBundle() {
      if (!fs.existsSync(outDir)) return
      for (const entry of fs.readdirSync(outDir, { recursive: true })) {
        if (String(entry).endsWith('.map')) fs.rmSync(path.join(outDir, String(entry)), { force: true })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // All variables (not only VITE_*) for the build itself. Only VITE_* ever
  // reach the browser bundle, so SENTRY_AUTH_TOKEN stays out of it.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }

  // Source maps are built and uploaded only when all Sentry build credentials
  // are present (Assignment 7). Without them the build has no source maps.
  const upload = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT)

  return {
    plugins: [
      react(),
      upload && sentryVitePlugin({
        org: env.SENTRY_ORG,
        project: env.SENTRY_PROJECT,
        authToken: env.SENTRY_AUTH_TOKEN,
        url: env.SENTRY_URL || undefined,
        release: { name: env.VITE_SENTRY_RELEASE || 'nivibox@development' },
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
        telemetry: false,
      }),
      upload && removeSourceMaps(),
    ].filter(Boolean),
    // "hidden": maps are generated for the upload but the JS files do not
    // reference them.
    build: { sourcemap: upload ? 'hidden' : false },
    // The backend only accepts requests (CORS + session cookie) from its
    // CLIENT_ORIGIN, http://localhost:5173 by default. Without strictPort, Vite
    // silently moves to 5174, 5175, ... when 5173 is busy, and every API call
    // then fails in the browser as a CORS error. Fail loudly instead.
    server: { port: 5173, strictPort: true },
    preview: { port: 5173, strictPort: true },
    // Vitest (Assignment 9): component tests in a simulated browser. API
    // modules are mocked in every test, so no request leaves the process.
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      clearMocks: true,
      restoreMocks: true,
      include: ['src/**/*.test.{js,jsx}'],
      // Fixed values instead of whatever a local .env file holds.
      env: { VITE_SENTRY_DSN: '', VITE_API_URL: 'http://localhost:5000/api' },
    },
  }
})
