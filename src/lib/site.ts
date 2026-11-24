import type { TranslationKey } from '../i18n';

export const CHANNEL_URL = 'https://www.youtube.com/@cue-clips';

export const SOCIAL_LINKS: readonly {
  id: 'youtube' | 'instagram' | 'tiktok' | 'facebook';
  url: string;
  labelKey: TranslationKey;
}[] = [
  {
    id: 'youtube',
    url: CHANNEL_URL,
    labelKey: 'social.youtube',
  },
  {
    id: 'instagram',
    url: 'https://www.instagram.com/cueclipss/',
    labelKey: 'social.instagram',
  },
  {
    id: 'tiktok',
    url: 'https://www.tiktok.com/@cueclipss',
    labelKey: 'social.tiktok',
  },
  {
    id: 'facebook',
    url: 'https://www.facebook.com/Cueclipss/',
    labelKey: 'social.facebook',
  },
];
