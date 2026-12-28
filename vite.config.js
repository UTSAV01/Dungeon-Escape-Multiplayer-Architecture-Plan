import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  server: {
    // Expose dev server on your local Wi-Fi so Android phones can connect directly
    host: true,
    proxy: {
      // Forward Socket.IO traffic (HTTP polling + WebSocket) to the Node server
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
      // Forward runtime API endpoints (e.g. /api/ice-servers for WebRTC TURN)
      '/api': {
        target: 'http://localhost:3001',
      },
    },
  },
})
