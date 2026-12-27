import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
  // La clave de Gemini nunca pasa por acá: se usa solo en herramientas/.
});
