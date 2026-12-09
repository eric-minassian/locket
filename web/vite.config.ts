import { fileURLToPath } from 'node:url';
import { themeScript } from '@eric-minassian/design/theme';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `plat dev` serves everything on its local router (default :3000) and proxies
// frontend requests here; opening this dev server directly also works because
// API and platform routes are proxied back to the router.
const router = process.env.PLATFORM_DEV_ROUTER ?? 'http://localhost:3000';
// `plat dev` picks a free port for this server and waits for exactly that one,
// so several apps can run side by side.
const port = Number(process.env.PLATFORM_DEV_WEB_PORT ?? 5173);

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [
    react(),
    tailwindcss(),
    // Sets the theme class before the first paint, so a dark-mode visit never flashes white.
    {
      name: 'locket-theme-script',
      transformIndexHtml: () => [{ tag: 'script', children: themeScript, injectTo: 'head-prepend' }],
    },
  ],
  // Hidden source maps: the deploy keeps them private and maps browser errors' stacks with them.
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: 'hidden', target: 'es2022' },
  server: {
    port,
    strictPort: true,
    proxy: { '/api': router, '/__platform': router, '/__plat_dev': router },
  },
});
