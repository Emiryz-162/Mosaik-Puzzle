import { defineConfig } from 'vite';

const injectMainEntry = () => ({
  name: 'inject-main-entry',
  transformIndexHtml: {
    order: 'pre',
    handler(html: string) {
      const entryTag = '<script type="module" src="/src/main.ts"></script>';
      if (html.includes(entryTag)) {
        return html;
      }
      return html.replace('</body>', `  ${entryTag}\n  </body>`);
    },
  },
});

export default defineConfig({
  plugins: [injectMainEntry()],
  base: './',
  server: {
    port: 3000,
  },
});
