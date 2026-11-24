// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteUrl } from './src/lib/site-url.mjs';

// The public origin comes from the SITE_URL build variable (set in Task 10); until then
// the placeholder from src/lib/site-url.mjs is used. Never deploy the placeholder.
const site = siteUrl(process.env.SITE_URL);

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [
    sitemap({
      // The root is only a redirect to /en/; it must not be listed.
      filter: (page) => page !== `${site}/`,
      i18n: {
        defaultLocale: 'en',
        locales: { en: 'en', ar: 'ar' },
      },
    }),
  ],
  i18n: {
    locales: ['en', 'ar'],
    defaultLocale: 'en',
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: true,
    },
  },
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
      sourcemap: false,
    },
  },
});
