// Vitest setup (Assignment 9): jest-dom matchers such as toBeInTheDocument(),
// and a fresh DOM and storage for every test so cases never share state.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Sentry never runs in tests, even if a local .env file holds a real DSN:
// no event, breadcrumb or user id can leave the test process.
vi.mock('../monitoring/sentry', async (importOriginal) => ({
  ...(await importOriginal()),
  initSentry: vi.fn(),
  reportApiFailure: vi.fn(),
  setMonitoringUser: vi.fn(),
}))

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.sessionStorage.clear()
})
