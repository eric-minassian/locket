import { defineApp } from '@ericminassian/platform/config';

// Everything this app needs from the platform. `plat` evaluates this file and
// provisions what it declares; the SDK checks names in code against it (see
// `Register` below).
const app = defineApp({
  name: 'locket',
  description: 'A private notebook, end-to-end encrypted: only you can read it',
  web: {
    server: 'src/server.ts',
    static: 'web/dist',
    build: 'vite build --config web/vite.config.ts',
    dev: { command: 'vite --config web/vite.config.ts' },
    spa: true,
  },
  auth: true,
  // Notes' titles and bodies and photos' names are sealed in the browser with a key only the user
  // holds (`Sealed` in src/domain.ts); the server, the database and the bucket hold ciphertext.
  e2ee: true,
  db: true,
  // Photos, sealed in the browser before upload.
  storage: ['photos'],
  // Page views, vitals and errors; replays of an e2ee app mask all text.
  analytics: {},
});

export default app;

declare module '@ericminassian/platform/config' {
  interface Register {
    app: typeof app;
  }
}
