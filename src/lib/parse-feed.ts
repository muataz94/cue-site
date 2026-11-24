import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { cleanText } from './clean-text';
import { parseDescription } from './parse-description';
import type { Item } from './types';

const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const forbiddenDeclarations = /<!DOCTYPE|<!ENTITY/i;

type XmlRecord = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  processEntities: true,
  htmlEntities: false,
});

function asRecord(value: unknown): XmlRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as XmlRecord)
    : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asEntries(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined ? [] : [value];
}

function readViews(statistics: XmlRecord | null): number {
  const value = Number(statistics?.['@views']);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function parseEntry(value: unknown): Item | null {
  const entry = asRecord(value);
  if (entry === null) return null;

  const id = asString(entry['yt:videoId']);
  if (!videoIdPattern.test(id)) return null;

  const mediaGroup = asRecord(entry['media:group']);
  const community = asRecord(mediaGroup?.['media:community']);
  const statistics = asRecord(community?.['media:statistics']);
  const parsedDescription = parseDescription(asString(mediaGroup?.['media:description']));

  return {
    id,
    title: cleanText(asString(entry.title)),
    prompt: parsedDescription.prompt ?? '',
    model: parsedDescription.model,
    category: parsedDescription.category,
    views: readViews(statistics),
    publishedAt: asString(entry.published),
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    hidden: parsedDescription.prompt === null,
  };
}

export function parseFeed(xml: string): Item[] {
  if (xml.length === 0 || forbiddenDeclarations.test(xml)) return [];
  if (XMLValidator.validate(xml) !== true) return [];

  try {
    const document = asRecord(parser.parse(xml));
    const feed = asRecord(document?.feed);
    if (feed === null) return [];

    return asEntries(feed.entry)
      .map(parseEntry)
      .filter((item): item is Item => item !== null);
  } catch {
    return [];
  }
}
