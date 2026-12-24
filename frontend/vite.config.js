import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const frontendRoot = fileURLToPath(new URL('.', import.meta.url));
const hospitalPorts = { 'city-care': 5174, 'koshi-valley': 5175 };

export default defineConfig(({ command, mode }) => {
  const port = hospitalPorts[mode];
  const hospitalDev = command === 'serve' && Boolean(port);
  const env = hospitalDev ? loadEnv(mode, frontendRoot, 'VITE_') : {};

  return {
    plugins: [tailwindcss()],
    ...(hospitalDev && {
      cacheDir: `node_modules/.vite-${mode}`,
      define: {
        'import.meta.env.VITE_HOSPITAL_DEMO_DATA': JSON.stringify(env.VITE_HOSPITAL_DEMO_DATA ?? 'true'),
      },
    }),
    server: {
      ...(hospitalDev && { port, strictPort: true }),
      proxy: {
        '/api': 'http://localhost:3000',
      },
    },
  };
});
