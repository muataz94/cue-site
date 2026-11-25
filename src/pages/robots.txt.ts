import type { APIRoute } from 'astro';
import { absoluteUrl, requireSite } from '../lib/seo';

// A static endpoint instead of public/robots.txt: the Sitemap line must be an absolute
// URL on the configured site, which a static file cannot know. Built as dist/robots.txt.
export const GET: APIRoute = ({ site }) => {
  const sitemap = absoluteUrl(requireSite(site), '/sitemap-index.xml');
  return new Response(`User-agent: *\nAllow: /\nSitemap: ${sitemap}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
