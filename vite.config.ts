import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // so that it also works from a folder of a site, like GitHub Pages
  plugins: [react()],
  test: { environment: 'jsdom', include: ['test/*.test.{ts,tsx}'] },
});
