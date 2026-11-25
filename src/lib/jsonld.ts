import type { Item } from './types';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;

// Characters that could end the <script> element or break it as JavaScript text.
// JSON.parse turns the \uXXXX escapes back into the original characters.
const UNSAFE = /[<>&\u2028\u2029]/gu;

export function videoJsonLd(item: Item, pageUrl: string): string {
  if (!VIDEO_ID.test(item.id)) throw new Error('videoJsonLd: invalid video id');
  if (item.thumb !== `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`) throw new Error(`videoJsonLd: unexpected thumbnail for ${item.id}`);
  if (!/^https:\/\/[^\s"'<>\\]+$/u.test(pageUrl) || new URL(pageUrl).protocol !== 'https:') {
    throw new Error('videoJsonLd: page URL must be absolute https');
  }
  const data = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: item.title,
    description: item.prompt,
    thumbnailUrl: item.thumb,
    uploadDate: item.publishedAt,
    embedUrl: `https://www.youtube-nocookie.com/embed/${item.id}`,
    url: pageUrl,
  };
  return JSON.stringify(data).replace(UNSAFE, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
