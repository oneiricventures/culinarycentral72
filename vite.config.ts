 
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
 
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: "/", // 👈 This tells Vite you're deploying from domain root
  server: {
    host: "::",
    port: 8080,
    headers: {
      // Basic security headers for development
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        skylight: path.resolve(__dirname, "skylight/index.html"),
        // Front desk gets its own real page so the installed app opens directly (no 404 redirect)
        frontdesk: path.resolve(__dirname, "skylight/frontdesk/index.html"),
      },
      output: {
        // Ensure consistent chunk naming for better caching
        chunkFileNames: 'assets/[name].[hash].js',
        entryFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash].[ext]',
      },
    },
  },
}));
 
