import type { Category } from './types';
import { cleanText } from './clean-text';

const promptLine = /^[ \t]*PROMPT:(.*)$/is;
const modelLine = /^[ \t]*MODEL:(.*)$/is;
const hashtagsOnlyLine = /^\p{White_Space}*(?:#[^\s#]+\p{White_Space}*)+$/u;
const hashtag = /#([\p{L}\p{N}_-]+)/gu;

const categoryByHashtag: Readonly<Record<string, Category>> = {
  ugc: 'ugc',
  product: 'product',
  productshot: 'product',
  portrait: 'portrait',
  asmr: 'asmr',
  wildlife: 'wildlife',
};

function cleanDescription(description: string): string {
  return cleanText(description.replace(/\r\n?/g, '\n'));
}

function findCategory(description: string): Category {
  for (const match of description.matchAll(hashtag)) {
    const category = categoryByHashtag[match[1].toLowerCase()];
    if (category !== undefined) return category;
  }
  return 'other';
}

export function parseDescription(description: string): {
  prompt: string | null;
  model: string | null;
  category: Category;
} {
  const cleaned = cleanDescription(description);
  const lines = cleaned.split('\n');

  let prompt: string | null = null;
  let model: string | null = null;
  let collectingPrompt = false;
  const promptParts: string[] = [];

  for (const line of lines) {
    const modelMatch = modelLine.exec(line);
    if (modelMatch === null) continue;

    const value = modelMatch[1].trim();
    model = value.length > 0 ? value : null;
    break;
  }

  for (const line of lines) {
    if (!collectingPrompt) {
      const promptMatch = promptLine.exec(line);
      if (promptMatch !== null) {
        collectingPrompt = true;
        promptParts.push(promptMatch[1]);
      }
      continue;
    }

    if (modelLine.test(line) || hashtagsOnlyLine.test(line)) break;
    promptParts.push(line);
  }

  if (collectingPrompt) {
    const value = promptParts.join('\n').trim();
    prompt = value.length > 0 ? value : null;
  }

  return {
    prompt,
    model,
    category: findCategory(cleaned),
  };
}
