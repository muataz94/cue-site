// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { assertDeploySite, siteUrl } from './src/lib/site-url.mjs';

// SITE_URL is a local/test override. Cloudflare Workers Builds may deploy only the
// committed production origin.
const site = assertDeploySite(siteUrl(process.env.SITE_URL), process.env);

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [
    sitemap({
      // The root is only a redirect to /en/; it must not be listed.
      filter: (page) => page !== `${site}/` && !page.includes('/404'),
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
