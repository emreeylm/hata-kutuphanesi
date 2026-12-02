// Yerel deneme: /api/defect-library çağrıları canlı siteye değil, bellekteki snapshot'a gider (bkz. mock-api.js).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { handleApi } from './mock-api.js'

const mockApi = {
  name: 'mock-api',
  configureServer(server) {
    server.middlewares.use('/api/defect-library', handleApi)
  },
}

export default defineConfig({ plugins: [react(), mockApi] })
