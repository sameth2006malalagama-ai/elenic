import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    host: true
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Split Three.js into its own cacheable vendor chunk so the app shell stays tiny & loads fast on mobile
        manualChunks: {
          three: ['three']
        }
      }
    }
  }
});
