import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The backend only accepts requests (CORS + session cookie) from its
  // CLIENT_ORIGIN, http://localhost:5173 by default. Without strictPort, Vite
  // silently moves to 5174, 5175, ... when 5173 is busy, and every API call
  // then fails in the browser as a CORS error. Fail loudly instead.
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
})
