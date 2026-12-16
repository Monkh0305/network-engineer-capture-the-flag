import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, Plugin} from 'vite';

function expressApiPlugin(): Plugin {
  return {
    name: 'express-api-plugin',
    async configureServer(server) {
      // Load the API only when Vite starts its development server. Importing
      // it while Vite loads this config also initializes the database, which
      // must not happen during a static production build (for example Netlify).
      const [{ default: express }, { apiErrorHandler, apiRouter }] = await Promise.all([
        import('express'),
        import('./server/api.ts'),
      ]);
      const app = express();
      app.use(express.json());
      app.use(apiRouter);
      app.use(apiErrorHandler);
      server.middlewares.use(app);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), expressApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {
        // Browser profiles and preview artifacts write cache/session files continuously.
        // They live in the workspace during automated visual checks but are not app source.
        ignored: ['**/.chrome-*/**', '**/.codex-preview/**'],
      },
    },
  };
});
