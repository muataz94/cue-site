import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { cleanText, type TextCleanStats } from './clean-text';
import { parseDescriptionWithStats } from './parse-description';
import type { Item } from './types';

const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const timestampPattern =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,9})?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
const viewsPattern = /^\d{1,15}$/;
const forbiddenDeclarations = /<!DOCTYPE|<!ENTITY/i;
const xmlEntityPattern = /&(amp|lt|gt|quot|apos|#\d+|#[xX][\dA-Fa-f]+);/g;

type XmlRecord = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  processEntities: false,
  htmlEntities: false,
});

const namedXmlEntities: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function isValidXmlCodePoint(value: number): boolean {
  return (
    value === 0x9 ||
    value === 0xa ||
    value === 0xd ||
    (value >= 0x20 && value <= 0xd7ff) ||
    (value >= 0xe000 && value <= 0xfffd) ||
    (value >= 0x10000 && value <= 0x10ffff)
  );
}

function decodeXmlEntitiesOnce(value: string): string {
  return value.replace(xmlEntityPattern, (reference, entity: string) => {
    const named = namedXmlEntities[entity];
    if (named !== undefined) return named;

    const hexadecimal = entity[1]?.toLowerCase() === 'x';
    const codePoint = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
    return isValidXmlCodePoint(codePoint) ? String.fromCodePoint(codePoint) : reference;
  });
}

function asRecord(value: unknown): XmlRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as XmlRecord)
    : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asXmlText(value: unknown): string {
  return decodeXmlEntitiesOnce(asString(value));
}

function asEntries(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined ? [] : [value];
}

function readViews(statistics: XmlRecord | null): number {
  const raw = asXmlText(statistics?.['@views']);
  return viewsPattern.test(raw) ? Number(raw) : 0;
}

function isTimestamp(value: string): boolean {
  return timestampPattern.test(value) && Number.isFinite(Date.parse(value));
}

function parseEntry(value: unknown, stats: TextCleanStats): Item | null {
  const entry = asRecord(value);
  if (entry === null) return null;

  const id = asXmlText(entry['yt:videoId']);
  if (!videoIdPattern.test(id)) return null;

  const publishedAt = asXmlText(entry.published);
  if (!isTimestamp(publishedAt)) return null;

  const mediaGroup = asRecord(entry['media:group']);
  const community = asRecord(mediaGroup?.['media:community']);
  const statistics = asRecord(community?.['media:statistics']);
  const parsedDescription = parseDescriptionWithStats(
    asXmlText(mediaGroup?.['media:description']),
    stats,
  );

  return {
    id,
    title: cleanText(asXmlText(entry.title), stats),
    prompt: parsedDescription.prompt ?? '',
    model: parsedDescription.model,
    category: parsedDescription.category,
    views: readViews(statistics),
    publishedAt,
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    hidden: parsedDescription.prompt === null,
  };
}

function parseFeedInternal(xml: string, stats: TextCleanStats): Item[] {
  if (xml.length === 0 || forbiddenDeclarations.test(xml)) return [];
  if (XMLValidator.validate(xml) !== true) return [];

  try {
    const document = asRecord(parser.parse(xml));
    const feed = asRecord(document?.feed);
    if (feed === null) return [];

    return asEntries(feed.entry)
      .map((entry) => parseEntry(entry, stats))
      .filter((item): item is Item => item !== null);
  } catch {
    return [];
  }
}

export function parseFeed(xml: string): Item[] {
  return parseFeedInternal(xml, { invisibleCharsRemoved: 0 });
}

export function parseFeedWithStats(xml: string): {
  items: Item[];
  invisibleCharsRemoved: number;
} {
  const stats: TextCleanStats = { invisibleCharsRemoved: 0 };
  const items = parseFeedInternal(xml, stats);
  return { items, invisibleCharsRemoved: stats.invisibleCharsRemoved };
}
